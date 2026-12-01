import {
  addDaysISO,
  addMonthsAnchoredISO,
  addYearsAnchoredISO,
  diffDaysISO,
  isValidISODate,
  parseISODate,
  todayLocalISO,
} from '@/shared/lib/dates';
import type {
  BillingCycle,
  CustomBillingInterval,
  ISODate,
  Subscription,
} from '@/shared/types/models';

/**
 * Steps forward `k` cycles from an anchor date while preserving month-end
 * (e.g. Jan 31 -> Feb 28/29 -> Mar 31) and leap-year (Feb 29 -> Feb 28 -> Feb 29) anchors.
 */
export function advanceCycleFromAnchor(
  anchorDate: ISODate,
  cycleCount: number,
  billingCycle: BillingCycle,
  customInterval?: CustomBillingInterval,
): ISODate {
  if (!isValidISODate(anchorDate)) return todayLocalISO();
  if (cycleCount <= 0) return anchorDate;

  const anchorDay = parseISODate(anchorDate).day;

  switch (billingCycle) {
    case 'weekly':
      return addDaysISO(anchorDate, cycleCount * 7);
    case 'fortnightly':
      return addDaysISO(anchorDate, cycleCount * 14);
    case 'monthly':
      return addMonthsAnchoredISO(anchorDate, cycleCount, anchorDay);
    case 'quarterly':
      return addMonthsAnchoredISO(anchorDate, cycleCount * 3, anchorDay);
    case 'yearly':
      return addYearsAnchoredISO(anchorDate, cycleCount, anchorDay);
    case 'custom': {
      const every = Math.max(1, Math.floor(customInterval?.every ?? 1));
      const unit = customInterval?.unit ?? 'months';
      switch (unit) {
        case 'days':
          return addDaysISO(anchorDate, cycleCount * every);
        case 'weeks':
          return addDaysISO(anchorDate, cycleCount * every * 7);
        case 'months':
          return addMonthsAnchoredISO(anchorDate, cycleCount * every, anchorDay);
        case 'years':
          return addYearsAnchoredISO(anchorDate, cycleCount * every, anchorDay);
      }
    }
  }
}

export interface CalculateNextRenewalInput {
  startDate: ISODate;
  billingCycle: BillingCycle;
  customInterval?: CustomBillingInterval;
  isTrial: boolean;
  trialEndDate: ISODate | null;
  referenceDate?: ISODate;
}

/**
 * Computes the next renewal date on or after `referenceDate` (defaults to today).
 * For active trials whose `trialEndDate >= referenceDate`, returns `trialEndDate`
 * because the first paid renewal occurs when the trial ends.
 */
export function calculateNextRenewalDate(input: CalculateNextRenewalInput): ISODate {
  const ref = input.referenceDate ?? todayLocalISO();
  if (!isValidISODate(input.startDate)) return ref;

  if (input.isTrial && input.trialEndDate && isValidISODate(input.trialEndDate)) {
    if (input.trialEndDate >= ref) {
      return input.trialEndDate;
    }
    // Trial ended in the past: advance from trialEndDate as the paid billing anchor
    return advanceUntilOnOrAfter(
      input.trialEndDate,
      input.billingCycle,
      input.customInterval,
      ref,
    );
  }

  // Standard subscription: if startDate is still in the future, first renewal is 1 cycle after startDate
  // unless user just created it today (startDate === ref -> 1 cycle forward).
  const firstCycle = advanceCycleFromAnchor(
    input.startDate,
    1,
    input.billingCycle,
    input.customInterval,
  );
  if (firstCycle >= ref) {
    return firstCycle;
  }

  return advanceUntilOnOrAfter(
    input.startDate,
    input.billingCycle,
    input.customInterval,
    ref,
  );
}

function advanceUntilOnOrAfter(
  anchorDate: ISODate,
  billingCycle: BillingCycle,
  customInterval: CustomBillingInterval | undefined,
  referenceDate: ISODate,
): ISODate {
  let k = 1;
  // Safety cap (~100 years of daily cycles) to guarantee termination
  const MAX_STEPS = 40_000;
  let candidate = advanceCycleFromAnchor(anchorDate, k, billingCycle, customInterval);
  while (candidate < referenceDate && k < MAX_STEPS) {
    k += 1;
    candidate = advanceCycleFromAnchor(anchorDate, k, billingCycle, customInterval);
  }
  return candidate;
}

export interface UpcomingRenewalItem {
  subscription: Subscription;
  date: ISODate;
  daysUntil: number;
  isTrialEnd: boolean;
}

/**
 * Returns all renewal/trial events falling within `[referenceDate, referenceDate + windowDays]`,
 * including multiple occurrences for weekly/fortnightly subscriptions within a 30-day window.
 */
export function getUpcomingRenewals(
  subscriptions: Subscription[],
  windowDays = 30,
  referenceDate: ISODate = todayLocalISO(),
): UpcomingRenewalItem[] {
  const endDate = addDaysISO(referenceDate, windowDays);
  const items: UpcomingRenewalItem[] = [];

  for (const sub of subscriptions) {
    if (sub.status !== 'active') continue;

    if (sub.isTrial && sub.trialEndDate && isValidISODate(sub.trialEndDate)) {
      if (sub.trialEndDate >= referenceDate && sub.trialEndDate <= endDate) {
        items.push({
          subscription: sub,
          date: sub.trialEndDate,
          daysUntil: diffDaysISO(referenceDate, sub.trialEndDate),
          isTrialEnd: true,
        });
      }
      continue;
    }

    if (!isValidISODate(sub.nextRenewalDate)) continue;
    let occurrence = sub.nextRenewalDate;
    if (occurrence < referenceDate && !sub.isNextRenewalManual) {
      occurrence = calculateNextRenewalDate({
        startDate: sub.startDate,
        billingCycle: sub.billingCycle,
        customInterval: sub.customInterval,
        isTrial: sub.isTrial,
        trialEndDate: sub.trialEndDate,
        referenceDate,
      });
    }

    let step = 0;
    const baseAnchor = sub.isNextRenewalManual ? occurrence : sub.startDate;
    const baseCycleIndex =
      sub.isNextRenewalManual
        ? 0
        : findAnchorCycleIndex(sub.startDate, occurrence, sub.billingCycle, sub.customInterval);

    while (occurrence >= referenceDate && occurrence <= endDate && step < 12) {
      items.push({
        subscription: sub,
        date: occurrence,
        daysUntil: diffDaysISO(referenceDate, occurrence),
        isTrialEnd: false,
      });
      step += 1;
      occurrence = advanceCycleFromAnchor(
        baseAnchor,
        baseCycleIndex + step,
        sub.billingCycle,
        sub.customInterval,
      );
    }
  }

  return items.sort((a, b) => a.daysUntil - b.daysUntil || a.subscription.name.localeCompare(b.subscription.name));
}

function findAnchorCycleIndex(
  startDate: ISODate,
  targetDate: ISODate,
  billingCycle: BillingCycle,
  customInterval?: CustomBillingInterval,
): number {
  if (targetDate <= startDate) return 0;
  for (let k = 1; k <= 1200; k += 1) {
    const candidate = advanceCycleFromAnchor(startDate, k, billingCycle, customInterval);
    if (candidate >= targetDate) return k;
  }
  return 1;
}

export function getTrialsEndingSoon(
  subscriptions: Subscription[],
  withinDays = 14,
  referenceDate: ISODate = todayLocalISO(),
): Array<{ subscription: Subscription; daysLeft: number; trialEndDate: ISODate }> {
  const results: Array<{ subscription: Subscription; daysLeft: number; trialEndDate: ISODate }> = [];
  for (const sub of subscriptions) {
    if (sub.status !== 'active' || !sub.isTrial || !sub.trialEndDate) continue;
    if (!isValidISODate(sub.trialEndDate)) continue;
    const daysLeft = diffDaysISO(referenceDate, sub.trialEndDate);
    if (daysLeft >= -1 && daysLeft <= withinDays) {
      results.push({ subscription: sub, daysLeft, trialEndDate: sub.trialEndDate });
    }
  }
  return results.sort((a, b) => a.daysLeft - b.daysLeft);
}
