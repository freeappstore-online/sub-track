import { create } from 'zustand';
import {
  createDefaultReminderConfig,
  createDefaultSettings,
  createDefaultSyncMeta,
  hydrateFromDb,
  persistDeleteSubscription,
  persistFullSnapshot,
  persistReminderConfigRecord,
  persistSettingsRecord,
  persistSubscriptionRecord,
} from '@/app/db';
import { fas } from '@/app/fas';
import { syncWithFasKv } from '@/features/settings/lib/kv-sync';
import { planFasPushSchedules } from '@/features/reminders/lib/push-scheduler';
import { calculateNextRenewalDate } from '@/features/subscriptions/utils/renewal-calc';
import { fetchLiveAudRates } from '@/shared/data/currencies';
import { convertCurrency, withSyncedDefaultPrice } from '@/shared/lib/currency';
import { todayLocalISO } from '@/shared/lib/dates';
import { generateId } from '@/shared/lib/id';
import type {
  Currency,
  PriceHistoryEntry,
  ReminderConfig,
  Settings,
  Subscription,
  SyncMeta,
} from '@/shared/types/models';

export interface SubTrackState {
  hydrated: boolean;
  hydrating: boolean;
  syncing: boolean;
  subscriptions: Subscription[];
  priceHistory: PriceHistoryEntry[];
  settings: Settings;
  reminderConfig: ReminderConfig;
  syncMeta: SyncMeta;
  dismissedNotificationIds: string[];

  hydrate: () => Promise<void>;
  upsertSubscription: (
    draft: Omit<Subscription, 'id' | 'createdAt' | 'updatedAt' | 'defaultPrice' | 'defaultCurrency'> & {
      id?: string;
    },
    reason?: PriceHistoryEntry['reason'],
  ) => Promise<{ subscription: Subscription; priceChanged: boolean }>;
  duplicateSubscription: (id: string) => Subscription | null;
  deleteSubscription: (id: string) => Promise<void>;
  convertTrialToPaid: (id: string) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => Promise<void>;
  refreshFxRates: () => Promise<void>;
  updateReminderConfig: (patch: Partial<ReminderConfig>) => Promise<void>;
  reconcilePushReminders: () => Promise<{ scheduled: number; dropped: number }>;
  importSubscriptions: (
    subs: Subscription[],
    history: PriceHistoryEntry[],
    mode: 'merge' | 'replace',
    importedSettings?: Settings,
    importedReminders?: ReminderConfig,
  ) => Promise<void>;
  syncNow: () => Promise<void>;
  dismissNotification: (id: string) => void;
  clearAllData: () => Promise<void>;
}

export const useSubTrackStore = create<SubTrackState>((set, get) => ({
  hydrated: false,
  hydrating: false,
  syncing: false,
  subscriptions: [],
  priceHistory: [],
  settings: createDefaultSettings(),
  reminderConfig: createDefaultReminderConfig(),
  syncMeta: createDefaultSyncMeta(),
  dismissedNotificationIds: [],

  hydrate: async () => {
    if (get().hydrated || get().hydrating) return;
    set({ hydrating: true });
    try {
      const data = await hydrateFromDb();
      const syncedSubs = data.subscriptions.map((s) =>
        withSyncedDefaultPrice(s, data.settings.defaultCurrency, data.settings.fxRatesCache),
      );
      set({
        subscriptions: syncedSubs,
        priceHistory: data.priceHistory,
        settings: data.settings,
        reminderConfig: data.reminderConfig,
        syncMeta: data.syncMeta,
        hydrated: true,
        hydrating: false,
      });
    } catch {
      set({ hydrated: true, hydrating: false });
    }
  },

  upsertSubscription: async (draft, reason = 'manual-edit') => {
    const state = get();
    const nowIso = new Date().toISOString();
    const existing = draft.id ? state.subscriptions.find((s) => s.id === draft.id) : undefined;
    const defaultCurrency = state.settings.defaultCurrency;
    const defaultPrice = convertCurrency(
      draft.regularPrice,
      draft.regularCurrency,
      defaultCurrency,
      state.settings.fxRatesCache,
    );

    const subscription: Subscription = {
      ...draft,
      id: existing?.id ?? generateId(),
      defaultPrice,
      defaultCurrency,
      createdAt: existing?.createdAt ?? nowIso,
      updatedAt: nowIso,
    };

    let newHistoryEntry: PriceHistoryEntry | undefined;
    let priceChanged = false;
    if (
      existing &&
      (existing.regularPrice !== subscription.regularPrice ||
        existing.regularCurrency !== subscription.regularCurrency)
    ) {
      priceChanged = true;
      newHistoryEntry = {
        id: generateId(),
        subscriptionId: subscription.id,
        previousRegularPrice: existing.regularPrice,
        newRegularPrice: subscription.regularPrice,
        regularCurrency: subscription.regularCurrency,
        previousDefaultPrice: existing.defaultPrice,
        newDefaultPrice: subscription.defaultPrice,
        defaultCurrency,
        billingCycle: subscription.billingCycle,
        changedAt: nowIso,
        reason,
      };
    }

    const nextSubs = existing
      ? state.subscriptions.map((s) => (s.id === subscription.id ? subscription : s))
      : [subscription, ...state.subscriptions];
    const nextHistory = newHistoryEntry
      ? [newHistoryEntry, ...state.priceHistory]
      : state.priceHistory;

    set({ subscriptions: nextSubs, priceHistory: nextHistory });
    await persistSubscriptionRecord(subscription, newHistoryEntry).catch(() => undefined);

    if (get().reminderConfig.pushEnabled && fas.auth.user) {
      void get().reconcilePushReminders().catch(() => undefined);
    }

    return { subscription, priceChanged };
  },

  duplicateSubscription: (id) => {
    const existing = get().subscriptions.find((s) => s.id === id);
    if (!existing) return null;
    const nowIso = new Date().toISOString();
    return {
      ...existing,
      id: generateId(),
      name: `${existing.name} (Copy)`.slice(0, 80),
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  },

  deleteSubscription: async (id) => {
    const state = get();
    const nextSyncMeta: SyncMeta = {
      ...state.syncMeta,
      deletedIds: {
        ...state.syncMeta.deletedIds,
        [id]: new Date().toISOString(),
      },
    };
    set({
      subscriptions: state.subscriptions.filter((s) => s.id !== id),
      priceHistory: state.priceHistory.filter((h) => h.subscriptionId !== id),
      syncMeta: nextSyncMeta,
    });
    await persistDeleteSubscription(id, nextSyncMeta).catch(() => undefined);
    if (get().reminderConfig.pushEnabled && fas.auth.user) {
      void get().reconcilePushReminders().catch(() => undefined);
    }
  },

  convertTrialToPaid: async (id) => {
    const sub = get().subscriptions.find((s) => s.id === id);
    if (!sub) return;
    const today = todayLocalISO();
    const anchor = sub.trialEndDate ?? sub.startDate;
    const nextRenewalDate = calculateNextRenewalDate({
      startDate: anchor,
      billingCycle: sub.billingCycle,
      customInterval: sub.customInterval,
      isTrial: false,
      trialEndDate: null,
      referenceDate: today,
    });

    await get().upsertSubscription(
      {
        ...sub,
        isTrial: false,
        trialEndDate: null,
        startDate: anchor,
        nextRenewalDate,
        isNextRenewalManual: false,
      },
      'trial-conversion',
    );
  },

  updateSettings: async (patch) => {
    const state = get();
    const nextSettings: Settings = {
      ...state.settings,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    const resyncedSubs = state.subscriptions.map((s) =>
      withSyncedDefaultPrice(s, nextSettings.defaultCurrency, nextSettings.fxRatesCache),
    );
    set({ settings: nextSettings, subscriptions: resyncedSubs });
    await persistSettingsRecord(nextSettings).catch(() => undefined);
    if (patch.defaultCurrency || patch.fxRatesCache) {
      await persistFullSnapshot({
        subscriptions: resyncedSubs,
        priceHistory: state.priceHistory,
        settings: nextSettings,
        reminderConfig: state.reminderConfig,
        syncMeta: state.syncMeta,
      }).catch(() => undefined);
    }
  },

  refreshFxRates: async () => {
    const freshCache = await fetchLiveAudRates();
    await get().updateSettings({ fxRatesCache: freshCache });
  },

  updateReminderConfig: async (patch) => {
    const nextConfig: ReminderConfig = {
      ...get().reminderConfig,
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    set({ reminderConfig: nextConfig });
    await persistReminderConfigRecord(nextConfig).catch(() => undefined);
  },

  reconcilePushReminders: async () => {
    const state = get();
    if (!fas.auth.user || !state.reminderConfig.pushEnabled) {
      return { scheduled: 0, dropped: 0 };
    }
    const existing = await fas.push.list();
    const existingKeys = existing.map((r) => r.reminderId);
    const plan = planFasPushSchedules(state.subscriptions, state.reminderConfig, existingKeys);

    for (const key of plan.toCancel) {
      await fas.push.cancel(key);
    }
    const qh = state.reminderConfig.quietHours.enabled
      ? {
          start: state.reminderConfig.quietHours.start,
          end: state.reminderConfig.quietHours.end,
        }
      : undefined;

    for (const op of plan.toSchedule) {
      await fas.push.schedule(op.reminderId, op.when, qh ? { quietHours: qh } : undefined);
    }

    const updatedConfig: ReminderConfig = {
      ...state.reminderConfig,
      activeSchedules: plan.desired.map((d) => d.record),
      updatedAt: new Date().toISOString(),
    };
    set({ reminderConfig: updatedConfig });
    await persistReminderConfigRecord(updatedConfig).catch(() => undefined);

    return { scheduled: plan.desired.length, dropped: plan.droppedCount };
  },

  importSubscriptions: async (subs, history, mode, importedSettings, importedReminders) => {
    const state = get();
    const nextSettings = importedSettings ?? state.settings;
    const nextReminders = importedReminders ?? state.reminderConfig;

    let nextSubs: Subscription[];
    let nextHistory: PriceHistoryEntry[];
    if (mode === 'replace') {
      nextSubs = subs;
      nextHistory = history;
    } else {
      const existingById = new Map(state.subscriptions.map((s) => [s.id, s]));
      for (const s of subs) existingById.set(s.id, s);
      nextSubs = Array.from(existingById.values());

      const histById = new Map(state.priceHistory.map((h) => [h.id, h]));
      for (const h of history) histById.set(h.id, h);
      nextHistory = Array.from(histById.values());
    }

    const resynced = nextSubs.map((s) =>
      withSyncedDefaultPrice(s, nextSettings.defaultCurrency, nextSettings.fxRatesCache),
    );

    set({
      subscriptions: resynced,
      priceHistory: nextHistory,
      settings: nextSettings,
      reminderConfig: nextReminders,
    });

    await persistFullSnapshot({
      subscriptions: resynced,
      priceHistory: nextHistory,
      settings: nextSettings,
      reminderConfig: nextReminders,
      syncMeta: state.syncMeta,
    }).catch(() => undefined);
  },

  syncNow: async () => {
    const state = get();
    set({ syncing: true });
    try {
      const merged = await syncWithFasKv(fas, {
        subscriptions: state.subscriptions,
        priceHistory: state.priceHistory,
        settings: state.settings,
        reminderConfig: state.reminderConfig,
        syncMeta: state.syncMeta,
      });
      const resyncedSubs = merged.subscriptions.map((s) =>
        withSyncedDefaultPrice(s, merged.settings.defaultCurrency, merged.settings.fxRatesCache),
      );
      const nextState = {
        ...merged,
        subscriptions: resyncedSubs,
      };
      set({ ...nextState, syncing: false });
      await persistFullSnapshot(nextState).catch(() => undefined);
    } catch (err) {
      set({ syncing: false });
      throw err;
    }
  },

  dismissNotification: (id) => {
    set((s) => ({
      dismissedNotificationIds: s.dismissedNotificationIds.includes(id)
        ? s.dismissedNotificationIds
        : [...s.dismissedNotificationIds, id],
    }));
  },

  clearAllData: async () => {
    const fresh = {
      subscriptions: [],
      priceHistory: [],
      settings: createDefaultSettings(),
      reminderConfig: createDefaultReminderConfig(),
      syncMeta: createDefaultSyncMeta(),
    };
    set({ ...fresh, dismissedNotificationIds: [] });
    await persistFullSnapshot(fresh).catch(() => undefined);
  },
}));

export function buildEmptySubscriptionDraft(defaultCurrency: Currency): Omit<
  Subscription,
  'id' | 'createdAt' | 'updatedAt' | 'defaultPrice' | 'defaultCurrency'
> {
  const today = todayLocalISO();
  return {
    name: '',
    category: 'streaming',
    regularPrice: 0,
    regularCurrency: defaultCurrency,
    billingCycle: 'monthly',
    startDate: today,
    nextRenewalDate: calculateNextRenewalDate({
      startDate: today,
      billingCycle: 'monthly',
      isTrial: false,
      trialEndDate: null,
      referenceDate: today,
    }),
    isNextRenewalManual: false,
    isTrial: false,
    trialEndDate: null,
    paymentMethod: '',
    splitBetween: 1,
    reminderEnabled: true,
    reminderDaysBefore: null,
    status: 'active',
  };
}
