import { isSupportedCurrency } from '@/shared/data/currencies';
import { CATEGORY_LIST } from '@/shared/data/popular-services';
import { convertCurrency } from '@/shared/lib/currency';
import { isValidISODate, todayLocalISO } from '@/shared/lib/dates';
import { generateId } from '@/shared/lib/id';
import type {
  Currency,
  FxRatesCache,
  PriceHistoryEntry,
  ReminderConfig,
  Settings,
  Subscription,
  SubTrackSnapshot,
} from '@/shared/types/models';
import { containsFullCardNumber, isSafeHttpUrl } from '@/features/subscriptions/utils/validation';

export const CURRENT_SCHEMA_VERSION = 1;

export function exportSnapshotToJson(snapshot: SubTrackSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export interface JsonImportResult {
  snapshot: SubTrackSnapshot | null;
  warnings: string[];
  errors: string[];
}

export function migrateAndValidateJsonSnapshot(
  rawText: string,
  fallbackSettings: Settings,
  fallbackReminders: ReminderConfig,
): JsonImportResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { snapshot: null, warnings: [], errors: ['Invalid JSON file.'] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { snapshot: null, warnings: [], errors: ['JSON root must be an object.'] };
  }

  const obj = parsed as Record<string, unknown>;
  const warnings: string[] = [];
  const errors: string[] = [];

  if (!Array.isArray(obj.subscriptions)) {
    return { snapshot: null, warnings: [], errors: ['Backup JSON is missing a "subscriptions" array.'] };
  }

  const defaultCurrency: Currency =
    obj.settings &&
    typeof obj.settings === 'object' &&
    typeof (obj.settings as Record<string, unknown>).defaultCurrency === 'string' &&
    isSupportedCurrency((obj.settings as Record<string, unknown>).defaultCurrency as string)
      ? ((obj.settings as Record<string, unknown>).defaultCurrency as Currency)
      : fallbackSettings.defaultCurrency;

  const fxCache: FxRatesCache = fallbackSettings.fxRatesCache;
  const today = todayLocalISO();
  const nowIso = new Date().toISOString();

  const subscriptions: Subscription[] = [];
  obj.subscriptions.forEach((rawItem, index) => {
    if (!rawItem || typeof rawItem !== 'object') {
      errors.push(`Subscription #${index + 1}: invalid entry.`);
      return;
    }
    const item = rawItem as Record<string, unknown>;
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name) {
      errors.push(`Subscription #${index + 1}: missing name.`);
      return;
    }

    // Support both regularPrice (v1) and legacy/external "price" key gracefully
    const priceRaw =
      typeof item.regularPrice === 'number'
        ? item.regularPrice
        : typeof item.price === 'number'
          ? item.price
          : Number(item.regularPrice ?? item.price);
    if (!Number.isFinite(priceRaw) || priceRaw < 0) {
      errors.push(`Subscription "${name}": invalid price.`);
      return;
    }

    const rawCurr = String(item.regularCurrency ?? item.currency ?? defaultCurrency).toUpperCase();
    const regularCurrency: Currency = isSupportedCurrency(rawCurr) ? rawCurr : defaultCurrency;
    const defaultPrice =
      typeof item.defaultPrice === 'number' && Number.isFinite(item.defaultPrice)
        ? item.defaultPrice
        : convertCurrency(priceRaw, regularCurrency, defaultCurrency, fxCache);

    let paymentMethod = typeof item.paymentMethod === 'string' ? item.paymentMethod : '';
    if (containsFullCardNumber(paymentMethod)) {
      paymentMethod = '';
      warnings.push(`Subscription "${name}": stripped full card digits from paymentMethod.`);
    }

    const startDate =
      typeof item.startDate === 'string' && isValidISODate(item.startDate) ? item.startDate : today;
    const nextRenewalDate =
      typeof item.nextRenewalDate === 'string' && isValidISODate(item.nextRenewalDate)
        ? item.nextRenewalDate
        : startDate;
    const isTrial = Boolean(item.isTrial);
    const trialEndDate =
      isTrial && typeof item.trialEndDate === 'string' && isValidISODate(item.trialEndDate)
        ? item.trialEndDate
        : null;

    const category =
      typeof item.category === 'string' && CATEGORY_LIST.includes(item.category as never)
        ? (item.category as Subscription['category'])
        : 'other';

    const cancelUrl =
      typeof item.cancelUrl === 'string' && isSafeHttpUrl(item.cancelUrl)
        ? item.cancelUrl
        : undefined;

    subscriptions.push({
      id: typeof item.id === 'string' && item.id ? item.id : generateId(),
      name: name.slice(0, 80),
      serviceSlug: typeof item.serviceSlug === 'string' ? item.serviceSlug : undefined,
      overlapGroup: typeof item.overlapGroup === 'string' ? item.overlapGroup : undefined,
      category,
      regularPrice: priceRaw,
      regularCurrency,
      defaultPrice,
      defaultCurrency,
      billingCycle:
        typeof item.billingCycle === 'string'
          ? (item.billingCycle as Subscription['billingCycle'])
          : 'monthly',
      customInterval:
        item.customInterval && typeof item.customInterval === 'object'
          ? (item.customInterval as Subscription['customInterval'])
          : undefined,
      startDate,
      nextRenewalDate,
      isNextRenewalManual: Boolean(item.isNextRenewalManual),
      isTrial,
      trialEndDate,
      paymentMethod: paymentMethod.slice(0, 40),
      splitBetween:
        typeof item.splitBetween === 'number' && Number.isInteger(item.splitBetween) && item.splitBetween >= 1
          ? Math.min(20, item.splitBetween)
          : 1,
      sharedWith: Array.isArray(item.sharedWith)
        ? item.sharedWith.filter((x): x is string => typeof x === 'string')
        : undefined,
      cancelUrl,
      notes: typeof item.notes === 'string' ? item.notes.slice(0, 500) : undefined,
      reminderEnabled: item.reminderEnabled !== false,
      reminderDaysBefore:
        typeof item.reminderDaysBefore === 'number' && Number.isInteger(item.reminderDaysBefore)
          ? item.reminderDaysBefore
          : null,
      status:
        item.status === 'active' || item.status === 'paused' || item.status === 'cancelled'
          ? item.status
          : 'active',
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : nowIso,
      updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : nowIso,
    });
  });

  const priceHistory: PriceHistoryEntry[] = Array.isArray(obj.priceHistory)
    ? obj.priceHistory.filter(
        (h): h is PriceHistoryEntry =>
          Boolean(h) &&
          typeof h === 'object' &&
          typeof (h as PriceHistoryEntry).id === 'string' &&
          typeof (h as PriceHistoryEntry).subscriptionId === 'string',
      )
    : [];

  const mergedSettings: Settings = {
    ...fallbackSettings,
    ...(obj.settings && typeof obj.settings === 'object' ? (obj.settings as Partial<Settings>) : {}),
    defaultCurrency,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };

  const mergedReminders: ReminderConfig = {
    ...fallbackReminders,
    ...(obj.reminderConfig && typeof obj.reminderConfig === 'object'
      ? (obj.reminderConfig as Partial<ReminderConfig>)
      : {}),
  };

  return {
    snapshot: {
      app: 'subtrack',
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : nowIso,
      subscriptions,
      priceHistory,
      settings: mergedSettings,
      reminderConfig: mergedReminders,
    },
    warnings,
    errors,
  };
}
