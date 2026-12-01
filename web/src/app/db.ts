import { createDefaultFxCache } from '@/shared/data/currencies';
import type {
  PriceHistoryEntry,
  ReminderConfig,
  Settings,
  Subscription,
  SyncMeta,
} from '@/shared/types/models';

const DB_NAME = 'subtrack-db';
const DB_VERSION = 1;

export const STORE_SUBSCRIPTIONS = 'subscriptions';
export const STORE_PRICE_HISTORY = 'priceHistory';
export const STORE_SETTINGS = 'settings';
export const STORE_REMINDERS = 'reminders';
export const STORE_SYNC_META = 'syncMeta';

export function createDefaultSettings(): Settings {
  return {
    schemaVersion: 1,
    defaultCurrency: 'AUD',
    showUserShareOnly: true,
    includeActiveTrialsInForecast: true,
    kvSyncEnabled: false,
    lastSyncedAt: null,
    fxRatesCache: createDefaultFxCache(),
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultReminderConfig(): ReminderConfig {
  return {
    pushEnabled: false,
    defaultDaysBefore: 5,
    trialDaysBefore: 3,
    priceChangeAlertsEnabled: true,
    dailyCheckEnabled: false,
    dailyCheckTime: '09:00',
    quietHours: {
      enabled: true,
      start: '22:00',
      end: '07:00',
    },
    activeSchedules: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createDefaultSyncMeta(): SyncMeta {
  return {
    deletedIds: {},
    lastRevision: 0,
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_SUBSCRIPTIONS)) {
          const subStore = db.createObjectStore(STORE_SUBSCRIPTIONS, { keyPath: 'id' });
          subStore.createIndex('status', 'status', { unique: false });
          subStore.createIndex('category', 'category', { unique: false });
          subStore.createIndex('nextRenewalDate', 'nextRenewalDate', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PRICE_HISTORY)) {
          const histStore = db.createObjectStore(STORE_PRICE_HISTORY, { keyPath: 'id' });
          histStore.createIndex('subscriptionId', 'subscriptionId', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
          db.createObjectStore(STORE_SETTINGS);
        }
        if (!db.objectStoreNames.contains(STORE_REMINDERS)) {
          db.createObjectStore(STORE_REMINDERS);
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_META)) {
          db.createObjectStore(STORE_SYNC_META);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
    });
  }
  return dbPromise;
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction error'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function reqResult<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

export interface HydratedDbState {
  subscriptions: Subscription[];
  priceHistory: PriceHistoryEntry[];
  settings: Settings;
  reminderConfig: ReminderConfig;
  syncMeta: SyncMeta;
}

export async function hydrateFromDb(): Promise<HydratedDbState> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBSCRIPTIONS, STORE_PRICE_HISTORY, STORE_SETTINGS, STORE_REMINDERS, STORE_SYNC_META],
    'readonly',
  );
  const [subscriptions, priceHistory, rawSettings, rawReminders, rawSyncMeta] = await Promise.all([
    reqResult<Subscription[]>(tx.objectStore(STORE_SUBSCRIPTIONS).getAll()),
    reqResult<PriceHistoryEntry[]>(tx.objectStore(STORE_PRICE_HISTORY).getAll()),
    reqResult<Settings | undefined>(tx.objectStore(STORE_SETTINGS).get('global')),
    reqResult<ReminderConfig | undefined>(tx.objectStore(STORE_REMINDERS).get('config')),
    reqResult<SyncMeta | undefined>(tx.objectStore(STORE_SYNC_META).get('meta')),
  ]);

  const settings = { ...createDefaultSettings(), ...(rawSettings ?? {}) };
  const reminderConfig = { ...createDefaultReminderConfig(), ...(rawReminders ?? {}) };
  const syncMeta = { ...createDefaultSyncMeta(), ...(rawSyncMeta ?? {}) };

  return {
    subscriptions: subscriptions ?? [],
    priceHistory: priceHistory ?? [],
    settings,
    reminderConfig,
    syncMeta,
  };
}

export async function persistSubscriptionRecord(
  sub: Subscription,
  newHistoryEntry?: PriceHistoryEntry,
): Promise<void> {
  const db = await openDb();
  const stores = newHistoryEntry
    ? [STORE_SUBSCRIPTIONS, STORE_PRICE_HISTORY]
    : [STORE_SUBSCRIPTIONS];
  const tx = db.transaction(stores, 'readwrite');
  tx.objectStore(STORE_SUBSCRIPTIONS).put(sub);
  if (newHistoryEntry) {
    tx.objectStore(STORE_PRICE_HISTORY).put(newHistoryEntry);
  }
  await txDone(tx);
}

export async function persistDeleteSubscription(id: string, syncMeta: SyncMeta): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_SUBSCRIPTIONS, STORE_PRICE_HISTORY, STORE_SYNC_META], 'readwrite');
  tx.objectStore(STORE_SUBSCRIPTIONS).delete(id);
  tx.objectStore(STORE_SYNC_META).put(syncMeta, 'meta');
  // Also prune orphaned priceHistory entries for deleted subscription
  const histStore = tx.objectStore(STORE_PRICE_HISTORY);
  const allHist = await reqResult<PriceHistoryEntry[]>(histStore.getAll());
  for (const h of allHist) {
    if (h.subscriptionId === id) {
      histStore.delete(h.id);
    }
  }
  await txDone(tx);
}

export async function persistSettingsRecord(settings: Settings): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_SETTINGS], 'readwrite');
  tx.objectStore(STORE_SETTINGS).put(settings, 'global');
  await txDone(tx);
}

export async function persistReminderConfigRecord(config: ReminderConfig): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([STORE_REMINDERS], 'readwrite');
  tx.objectStore(STORE_REMINDERS).put(config, 'config');
  await txDone(tx);
}

export async function persistFullSnapshot(state: HydratedDbState): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(
    [STORE_SUBSCRIPTIONS, STORE_PRICE_HISTORY, STORE_SETTINGS, STORE_REMINDERS, STORE_SYNC_META],
    'readwrite',
  );
  const subStore = tx.objectStore(STORE_SUBSCRIPTIONS);
  const histStore = tx.objectStore(STORE_PRICE_HISTORY);
  subStore.clear();
  histStore.clear();
  for (const sub of state.subscriptions) subStore.put(sub);
  for (const h of state.priceHistory) histStore.put(h);
  tx.objectStore(STORE_SETTINGS).put(state.settings, 'global');
  tx.objectStore(STORE_REMINDERS).put(state.reminderConfig, 'config');
  tx.objectStore(STORE_SYNC_META).put(state.syncMeta, 'meta');
  await txDone(tx);
}
