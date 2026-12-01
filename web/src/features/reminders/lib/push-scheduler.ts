import { calculateNextRenewalDate } from '@/features/subscriptions/utils/renewal-calc';
import { convertCurrency, formatNotificationPrice, getEffectiveShareAmount } from '@/shared/lib/currency';
import { addDaysISO, diffDaysISO, isValidISODate, todayLocalISO } from '@/shared/lib/dates';
import type {
  AppNotification,
  Currency,
  FxRatesCache,
  ISODate,
  PriceHistoryEntry,
  ReminderConfig,
  ScheduledReminderRecord,
  Subscription,
} from '@/shared/types/models';

export const FAS_MAX_PUSH_REMINDERS = 20;
export const FAS_DAILY_PUSH_LIMIT = 20;

export interface PlannedPushSchedule {
  reminderId: string;
  fireAt: Date;
  when: { at: Date } | { daily: string };
  record: ScheduledReminderRecord;
}

export interface PushSyncPlan {
  desired: PlannedPushSchedule[];
  toSchedule: PlannedPushSchedule[];
  toCancel: string[];
  droppedCount: number;
  maxDailyPushesPlanned: number;
}

/**
 * Builds all in-app notifications (renewals within lead days, trials ending 3-5 days before,
 * and recent price changes). All monetary strings include BOTH default currency and original
 * currency in braces: e.g. "A$23.08 (15.00 USD)".
 */
export function buildAppNotifications(
  subscriptions: Subscription[],
  priceHistory: PriceHistoryEntry[],
  reminderConfig: ReminderConfig,
  defaultCurrency: Currency,
  fxCache: FxRatesCache,
  showUserShareOnly: boolean,
  referenceDate: ISODate = todayLocalISO(),
): AppNotification[] {
  const notifications: AppNotification[] = [];

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;

    const effectiveOrig = getEffectiveShareAmount(sub.regularPrice, sub.splitBetween, showUserShareOnly);
    const effectiveDefault = convertCurrency(
      effectiveOrig,
      sub.regularCurrency,
      defaultCurrency,
      fxCache,
    );
    const priceLabel = formatNotificationPrice(
      effectiveDefault,
      defaultCurrency,
      effectiveOrig,
      sub.regularCurrency,
    );

    if (sub.isTrial && sub.trialEndDate && isValidISODate(sub.trialEndDate)) {
      const daysUntil = diffDaysISO(referenceDate, sub.trialEndDate);
      const lead = sub.reminderDaysBefore ?? reminderConfig.trialDaysBefore;
      if (daysUntil >= 0 && daysUntil <= Math.max(lead, 5)) {
        notifications.push({
          id: `notif:trial:${sub.id}:${sub.trialEndDate}`,
          subscriptionId: sub.id,
          kind: 'trial-ending',
          title:
            daysUntil === 0
              ? `${sub.name} free trial ends today`
              : `${sub.name} free trial ends in ${daysUntil} day${daysUntil === 1 ? '' : 's'}`,
          message: `After trial (${sub.trialEndDate}), billing starts at ${priceLabel}.`,
          dueDate: sub.trialEndDate,
          daysUntil,
          severity: daysUntil <= 2 ? 'danger' : 'warning',
          createdAt: `${referenceDate}T09:00:00`,
        });
      }
      continue;
    }

    if (sub.reminderEnabled && isValidISODate(sub.nextRenewalDate)) {
      const targetDate =
        sub.nextRenewalDate < referenceDate && !sub.isNextRenewalManual
          ? calculateNextRenewalDate({
              startDate: sub.startDate,
              billingCycle: sub.billingCycle,
              customInterval: sub.customInterval,
              isTrial: sub.isTrial,
              trialEndDate: sub.trialEndDate,
              referenceDate,
            })
          : sub.nextRenewalDate;

      const daysUntil = diffDaysISO(referenceDate, targetDate);
      const lead = sub.reminderDaysBefore ?? reminderConfig.defaultDaysBefore;
      if (daysUntil >= 0 && daysUntil <= lead) {
        notifications.push({
          id: `notif:renewal:${sub.id}:${targetDate}`,
          subscriptionId: sub.id,
          kind: 'renewal-due',
          title:
            daysUntil === 0
              ? `${sub.name} renews today`
              : `${sub.name} renews in ${daysUntil} day${daysUntil === 1 ? '' : 's'}`,
          message: `Upcoming charge on ${targetDate}: ${priceLabel}.`,
          dueDate: targetDate,
          daysUntil,
          severity: daysUntil <= 1 ? 'warning' : 'info',
          createdAt: `${referenceDate}T09:00:00`,
        });
      }
    }
  }

  // Recent price changes (last 14 days)
  if (reminderConfig.priceChangeAlertsEnabled) {
    for (const entry of priceHistory) {
      if (entry.newRegularPrice === entry.previousRegularPrice) continue;
      const sub = subscriptions.find((s) => s.id === entry.subscriptionId);
      if (!sub || sub.status === 'cancelled') continue;
      const entryDate = entry.changedAt.slice(0, 10);
      if (!isValidISODate(entryDate)) continue;
      const ageDays = diffDaysISO(entryDate, referenceDate);
      if (ageDays < 0 || ageDays > 14) continue;

      const prevDefault = convertCurrency(
        entry.previousRegularPrice,
        entry.regularCurrency,
        defaultCurrency,
        fxCache,
      );
      const nextDefault = convertCurrency(
        entry.newRegularPrice,
        entry.regularCurrency,
        defaultCurrency,
        fxCache,
      );
      const direction = entry.newRegularPrice > entry.previousRegularPrice ? 'increased' : 'decreased';

      notifications.push({
        id: `notif:price:${entry.id}`,
        subscriptionId: sub.id,
        kind: 'price-change',
        title: `${sub.name} price ${direction}`,
        message: `Updated from ${formatNotificationPrice(
          prevDefault,
          defaultCurrency,
          entry.previousRegularPrice,
          entry.regularCurrency,
        )} to ${formatNotificationPrice(
          nextDefault,
          defaultCurrency,
          entry.newRegularPrice,
          entry.regularCurrency,
        )}.`,
        dueDate: entryDate,
        daysUntil: 0,
        severity: direction === 'increased' ? 'warning' : 'info',
        createdAt: entry.changedAt,
      });
    }
  }

  return notifications.sort((a, b) => a.daysUntil - b.daysUntil || a.title.localeCompare(b.title));
}

/**
 * Pure scheduler guaranteeing strict adherence to:
 * 1) 20 push notifications per user per day for a single app (`FAS_DAILY_PUSH_LIMIT`).
 * 2) 20 active scheduled reminders per user per app (`FAS_MAX_PUSH_REMINDERS`).
 * Multiple subscriptions sharing the same reminder date coalesce into a single `day-YYYY-MM-DD`
 * trigger (at most 1 event push + 1 optional `daily-check` = 2 pushes/day).
 */
export function planFasPushSchedules(
  subscriptions: Subscription[],
  config: ReminderConfig,
  existingRemoteKeys: string[],
  now: Date = new Date(),
): PushSyncPlan {
  const todayISO = todayLocalISO(now);
  const desired: PlannedPushSchedule[] = [];

  const maxOneShots = config.dailyCheckEnabled
    ? FAS_MAX_PUSH_REMINDERS - 1
    : FAS_MAX_PUSH_REMINDERS;

  if (config.dailyCheckEnabled) {
    desired.push({
      reminderId: 'daily-check',
      fireAt: now,
      when: { daily: config.dailyCheckTime || '09:00' },
      record: {
        key: 'daily-check',
        fireAt: config.dailyCheckTime || '09:00',
        subscriptionIds: [],
        kind: 'daily',
      },
    });
  }

  // Group future trigger dates by YYYY-MM-DD so same-day alerts share 1 slot
  const byDate = new Map<
    ISODate,
    { kind: 'renewal' | 'trial'; subscriptionIds: string[] }
  >();

  for (const sub of subscriptions) {
    if (sub.status !== 'active' || !sub.reminderEnabled) continue;

    let eventDate: ISODate | null = null;
    let leadDays = config.defaultDaysBefore;
    let kind: 'renewal' | 'trial' = 'renewal';

    if (sub.isTrial && sub.trialEndDate && isValidISODate(sub.trialEndDate)) {
      eventDate = sub.trialEndDate;
      leadDays = sub.reminderDaysBefore ?? config.trialDaysBefore;
      kind = 'trial';
    } else if (isValidISODate(sub.nextRenewalDate)) {
      eventDate =
        sub.nextRenewalDate < todayISO && !sub.isNextRenewalManual
          ? calculateNextRenewalDate({
              startDate: sub.startDate,
              billingCycle: sub.billingCycle,
              customInterval: sub.customInterval,
              isTrial: sub.isTrial,
              trialEndDate: sub.trialEndDate,
              referenceDate: todayISO,
            })
          : sub.nextRenewalDate;
      leadDays = sub.reminderDaysBefore ?? config.defaultDaysBefore;
      kind = 'renewal';
    }

    if (!eventDate) continue;

    let triggerISO = addDaysISO(eventDate, -Math.max(0, leadDays));
    if (triggerISO < todayISO && eventDate >= todayISO) {
      // Event is already inside the lead window -> schedule for today/tomorrow morning
      triggerISO = todayISO;
    }
    if (triggerISO < todayISO) continue;

    const existing = byDate.get(triggerISO) ?? { kind, subscriptionIds: [] };
    if (kind === 'trial') existing.kind = 'trial';
    existing.subscriptionIds.push(sub.id);
    byDate.set(triggerISO, existing);
  }

  const sortedDates = Array.from(byDate.entries()).sort(([a], [b]) => a.localeCompare(b));
  const dailyPushBudgetBase = config.dailyCheckEnabled ? 1 : 0;
  const dailyCounts = new Map<ISODate, number>();
  const selectedDates: typeof sortedDates = [];
  let droppedCount = 0;

  for (const entry of sortedDates) {
    const [dateISO] = entry;
    const usedToday = dailyCounts.get(dateISO) ?? dailyPushBudgetBase;
    if (selectedDates.length >= maxOneShots || usedToday >= FAS_DAILY_PUSH_LIMIT) {
      droppedCount += 1;
      continue;
    }
    dailyCounts.set(dateISO, usedToday + 1);
    selectedDates.push(entry);
  }

  for (const [dateISO, bucket] of selectedDates) {
    const [y, m, d] = dateISO.split('-').map(Number);
    const [hh, mm] = (config.dailyCheckTime || '09:00').split(':').map(Number);
    const fireAt = new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 9, Number.isFinite(mm) ? mm : 0, 0);
    // If today's morning slot already passed, push 15 minutes ahead so it remains valid
    if (fireAt.getTime() <= now.getTime() + 60_000) {
      fireAt.setTime(now.getTime() + 15 * 60_000);
    }

    const reminderId = `day-${dateISO}`;
    desired.push({
      reminderId,
      fireAt,
      when: { at: fireAt },
      record: {
        key: reminderId,
        fireAt: fireAt.toISOString(),
        subscriptionIds: bucket.subscriptionIds,
        kind: bucket.kind,
      },
    });
  }

  const maxDailyPushesPlanned = Math.max(
    dailyPushBudgetBase,
    ...Array.from(dailyCounts.values()),
  );

  const desiredKeys = new Set(desired.map((d) => d.reminderId));
  const existingSet = new Set(existingRemoteKeys);

  const toCancel = existingRemoteKeys.filter((k) => !desiredKeys.has(k));
  const toSchedule = desired.filter((d) => !existingSet.has(d.reminderId) || d.reminderId === 'daily-check');

  return {
    desired,
    toSchedule,
    toCancel,
    droppedCount,
    maxDailyPushesPlanned,
  };
}
