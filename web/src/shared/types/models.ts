export type Currency =
  | 'AUD'
  | 'USD'
  | 'GBP'
  | 'EUR'
  | 'NZD'
  | 'CAD'
  | 'JPY'
  | 'SGD'
  | 'INR'
  | 'CHF';

export type SubscriptionCategory =
  | 'streaming'
  | 'music'
  | 'software'
  | 'news'
  | 'fitness'
  | 'utilities'
  | 'insurance'
  | 'other';

export type BillingCycle =
  | 'weekly'
  | 'fortnightly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'custom';

export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';

/** Timezone-naive local calendar date formatted as YYYY-MM-DD. */
export type ISODate = string;

export interface CustomBillingInterval {
  every: number;
  unit: 'days' | 'weeks' | 'months' | 'years';
}

export interface Subscription {
  id: string;
  name: string;
  serviceSlug?: string;
  overlapGroup?: string;
  category: SubscriptionCategory;
  /** Original price in the subscription's billing currency (`regularCurrency`). */
  regularPrice: number;
  /** Original billing currency (e.g. "USD", "AUD"). */
  regularCurrency: Currency;
  /** Converted price in the user's configured default currency (`defaultCurrency`). */
  defaultPrice: number;
  /** Snapshot of user's default currency used for `defaultPrice`. */
  defaultCurrency: Currency;
  billingCycle: BillingCycle;
  customInterval?: CustomBillingInterval;
  startDate: ISODate;
  nextRenewalDate: ISODate;
  isNextRenewalManual: boolean;
  isTrial: boolean;
  trialEndDate: ISODate | null;
  /** Label only (e.g. "CBA Visa"), never full card numbers. */
  paymentMethod: string;
  splitBetween: number;
  sharedWith?: string[];
  cancelUrl?: string;
  notes?: string;
  reminderEnabled: boolean;
  /** Days before renewal/trial end; null inherits global default (3–5 days). */
  reminderDaysBefore: number | null;
  status: SubscriptionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PriceHistoryEntry {
  id: string;
  subscriptionId: string;
  previousRegularPrice: number;
  newRegularPrice: number;
  regularCurrency: Currency;
  previousDefaultPrice: number;
  newDefaultPrice: number;
  defaultCurrency: Currency;
  billingCycle: BillingCycle;
  changedAt: string;
  reason: 'manual-edit' | 'trial-conversion' | 'import';
}

export interface FxRatesCache {
  base: Currency;
  rates: Record<Currency, number>;
  updatedAt: ISODate;
  source: 'bundled' | 'live';
}

export interface Settings {
  schemaVersion: number;
  defaultCurrency: Currency;
  showUserShareOnly: boolean;
  includeActiveTrialsInForecast: boolean;
  kvSyncEnabled: boolean;
  lastSyncedAt: string | null;
  fxRatesCache: FxRatesCache;
  updatedAt: string;
}

export interface ScheduledReminderRecord {
  key: string;
  fireAt: string;
  subscriptionIds: string[];
  kind: 'renewal' | 'trial' | 'daily';
}

export interface ReminderConfig {
  pushEnabled: boolean;
  /** Default lead time in days before renewal (default 5; recommended 3-5). */
  defaultDaysBefore: number;
  /** Default lead time in days before free trial ends (default 3). */
  trialDaysBefore: number;
  priceChangeAlertsEnabled: boolean;
  dailyCheckEnabled: boolean;
  dailyCheckTime: string;
  quietHours: {
    enabled: boolean;
    start: string;
    end: string;
  };
  activeSchedules: ScheduledReminderRecord[];
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  subscriptionId: string;
  kind: 'trial-ending' | 'renewal-due' | 'price-change';
  title: string;
  message: string;
  dueDate: ISODate;
  daysUntil: number;
  severity: 'info' | 'warning' | 'danger';
  createdAt: string;
}

export interface SyncMeta {
  deletedIds: Record<string, string>;
  lastRevision: number;
}

export interface SubTrackSnapshot {
  app: 'subtrack';
  schemaVersion: number;
  exportedAt: string;
  subscriptions: Subscription[];
  priceHistory: PriceHistoryEntry[];
  settings: Settings;
  reminderConfig: ReminderConfig;
}
