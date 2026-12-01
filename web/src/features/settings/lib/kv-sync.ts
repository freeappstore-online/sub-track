import type { FreeAppStore } from '@freeappstore/sdk';
import type {
  PriceHistoryEntry,
  ReminderConfig,
  Settings,
  Subscription,
  SyncMeta,
} from '@/shared/types/models';

const MAX_CHUNK_BYTES = 48 * 1024; // Safe headroom under fas.kv 64 KB/value limit
const MAX_TOTAL_KEYS = 95;         // Safe headroom under fas.kv 100-key limit

const KEY_META = 'subtrack:meta';
const KEY_SETTINGS = 'subtrack:settings';
const PREFIX_SUBS = 'subtrack:subs:';
const PREFIX_HIST = 'subtrack:hist:';

interface RemoteMeta {
  schemaVersion: number;
  updatedAt: string;
  subChunkCount: number;
  histChunkCount: number;
  deletedIds: Record<string, string>;
}

interface RemoteSettings {
  settings: Settings;
  reminderConfig: ReminderConfig;
}

export function chunkArrayByBytes<T>(items: T[], maxBytes = MAX_CHUNK_BYTES): T[][] {
  if (items.length === 0) return [];
  const encoder = new TextEncoder();
  const chunks: T[][] = [];
  let current: T[] = [];
  let currentBytes = 2; // "[]"

  for (const item of items) {
    const serialized = JSON.stringify(item);
    const itemBytes = encoder.encode(serialized).length + (current.length > 0 ? 1 : 0);
    if (current.length > 0 && currentBytes + itemBytes > maxBytes) {
      chunks.push(current);
      current = [item];
      currentBytes = 2 + encoder.encode(serialized).length;
    } else {
      current.push(item);
      currentBytes += itemBytes;
    }
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

export function mergeWithTombstones<T extends { id: string; updatedAt?: string; changedAt?: string }>(
  localItems: T[],
  remoteItems: T[],
  deletedIds: Record<string, string>,
): T[] {
  const byId = new Map<string, T>();
  const getTime = (x: T): string => x.updatedAt ?? x.changedAt ?? '';

  for (const item of [...localItems, ...remoteItems]) {
    const deletedAt = deletedIds[item.id];
    const itemTime = getTime(item);
    if (deletedAt && deletedAt >= itemTime) {
      continue;
    }
    const existing = byId.get(item.id);
    if (!existing || itemTime > getTime(existing)) {
      byId.set(item.id, item);
    }
  }

  return Array.from(byId.values());
}

export async function syncWithFasKv(
  fas: FreeAppStore,
  localState: {
    subscriptions: Subscription[];
    priceHistory: PriceHistoryEntry[];
    settings: Settings;
    reminderConfig: ReminderConfig;
    syncMeta: SyncMeta;
  },
): Promise<{
  subscriptions: Subscription[];
  priceHistory: PriceHistoryEntry[];
  settings: Settings;
  reminderConfig: ReminderConfig;
  syncMeta: SyncMeta;
}> {
  if (!fas.auth.user) {
    throw new Error('Sign in via Profile before syncing with cloud KV.');
  }

  const remoteMeta = (await fas.kv.get<RemoteMeta>(KEY_META)) ?? null;
  const remoteSettingsObj = (await fas.kv.get<RemoteSettings>(KEY_SETTINGS)) ?? null;

  let remoteSubs: Subscription[] = [];
  let remoteHist: PriceHistoryEntry[] = [];

  if (remoteMeta) {
    const subKeys = Array.from({ length: remoteMeta.subChunkCount }, (_, i) => `${PREFIX_SUBS}${i}`);
    const histKeys = Array.from({ length: remoteMeta.histChunkCount }, (_, i) => `${PREFIX_HIST}${i}`);
    const allKeys = [...subKeys, ...histKeys];
    if (allKeys.length > 0) {
      const batch = await fas.kv.getMany<unknown[]>(allKeys);
      for (const k of subKeys) {
        const arr = batch.get(k);
        if (Array.isArray(arr)) remoteSubs.push(...(arr as Subscription[]));
      }
      for (const k of histKeys) {
        const arr = batch.get(k);
        if (Array.isArray(arr)) remoteHist.push(...(arr as PriceHistoryEntry[]));
      }
    }
  }

  const mergedDeletedIds: Record<string, string> = {
    ...(remoteMeta?.deletedIds ?? {}),
    ...localState.syncMeta.deletedIds,
  };

  // Prune tombstones older than 90 days
  const cutoff = new Date(Date.now() - 90 * 86_400_000).toISOString();
  for (const [id, ts] of Object.entries(mergedDeletedIds)) {
    if (ts < cutoff) delete mergedDeletedIds[id];
  }

  const mergedSubs = mergeWithTombstones(localState.subscriptions, remoteSubs, mergedDeletedIds);
  const mergedHist = mergeWithTombstones(localState.priceHistory, remoteHist, mergedDeletedIds);

  const mergedSettings: Settings =
    remoteSettingsObj && remoteSettingsObj.settings.updatedAt > localState.settings.updatedAt
      ? {
          ...remoteSettingsObj.settings,
          kvSyncEnabled: true,
          lastSyncedAt: new Date().toISOString(),
        }
      : {
          ...localState.settings,
          kvSyncEnabled: true,
          lastSyncedAt: new Date().toISOString(),
        };

  const mergedReminders: ReminderConfig =
    remoteSettingsObj &&
    remoteSettingsObj.reminderConfig.updatedAt > localState.reminderConfig.updatedAt
      ? remoteSettingsObj.reminderConfig
      : localState.reminderConfig;

  const subChunks = chunkArrayByBytes(mergedSubs);
  const histChunks = chunkArrayByBytes(mergedHist);

  if (2 + subChunks.length + histChunks.length > MAX_TOTAL_KEYS) {
    throw new Error('Dataset exceeds cloud KV 100-key limit. Export a JSON backup instead.');
  }

  // Write chunks
  for (let i = 0; i < subChunks.length; i += 1) {
    await fas.kv.set(`${PREFIX_SUBS}${i}`, subChunks[i]);
  }
  for (let i = 0; i < histChunks.length; i += 1) {
    await fas.kv.set(`${PREFIX_HIST}${i}`, histChunks[i]);
  }

  // Clean up leftover old chunks if dataset shrank
  if (remoteMeta) {
    for (let i = subChunks.length; i < remoteMeta.subChunkCount; i += 1) {
      await fas.kv.delete(`${PREFIX_SUBS}${i}`);
    }
    for (let i = histChunks.length; i < remoteMeta.histChunkCount; i += 1) {
      await fas.kv.delete(`${PREFIX_HIST}${i}`);
    }
  }

  await fas.kv.set(KEY_SETTINGS, {
    settings: mergedSettings,
    reminderConfig: mergedReminders,
  });

  await fas.kv.set(KEY_META, {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    subChunkCount: subChunks.length,
    histChunkCount: histChunks.length,
    deletedIds: mergedDeletedIds,
  } satisfies RemoteMeta);

  return {
    subscriptions: mergedSubs,
    priceHistory: mergedHist,
    settings: mergedSettings,
    reminderConfig: mergedReminders,
    syncMeta: {
      deletedIds: mergedDeletedIds,
      lastRevision: localState.syncMeta.lastRevision + 1,
    },
  };
}
