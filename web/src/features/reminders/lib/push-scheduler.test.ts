import { describe, expect, it } from 'vitest';
import {
  buildAppNotifications,
  FAS_DAILY_PUSH_LIMIT,
  FAS_MAX_PUSH_REMINDERS,
  planFasPushSchedules,
} from './push-scheduler';
import { createDefaultReminderConfig } from '@/app/db';
import { createDefaultFxCache } from '@/shared/data/currencies';
import type { PriceHistoryEntry, Subscription } from '@/shared/types/models';

const fx = createDefaultFxCache();

function makeSub(idx: number, nextRenewalDate: string, overrides?: Partial<Subscription>): Subscription {
  return {
    id: `sub-${idx}`,
    name: `Service ${idx}`,
    category: 'software',
    regularPrice: 15,
    regularCurrency: 'USD',
    defaultPrice: 23.08,
    defaultCurrency: 'AUD',
    billingCycle: 'monthly',
    startDate: '2026-01-01',
    nextRenewalDate,
    isNextRenewalManual: false,
    isTrial: false,
    trialEndDate: null,
    paymentMethod: 'Visa',
    splitBetween: 1,
    reminderEnabled: true,
    reminderDaysBefore: null,
    status: 'active',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('push-scheduler', () => {
  it('never exceeds 20 fas.push slots or 20 daily notifications across distinct dates', () => {
    const config = { ...createDefaultReminderConfig(), dailyCheckEnabled: true };
    const subs = Array.from({ length: 30 }, (_, i) =>
      makeSub(i, `2026-12-${String((i % 25) + 1).padStart(2, '0')}`),
    );
    const plan = planFasPushSchedules(subs, config, ['stale-key'], new Date(2026, 10, 29, 8, 0));
    expect(plan.desired.length).toBeLessThanOrEqual(FAS_MAX_PUSH_REMINDERS);
    expect(plan.maxDailyPushesPlanned).toBeLessThanOrEqual(FAS_DAILY_PUSH_LIMIT);
    expect(plan.toCancel).toContain('stale-key');
  });

  it('coalesces 25 subscriptions on the same trigger date into 1 event notification (<= 20/day)', () => {
    const config = { ...createDefaultReminderConfig(), dailyCheckEnabled: true };
    const subs = Array.from({ length: 25 }, (_, i) => makeSub(i, '2026-12-10'));
    const plan = planFasPushSchedules(subs, config, [], new Date(2026, 10, 29, 8, 0));
    // 1 daily-check + 1 coalesced day-2026-12-05 reminder
    expect(plan.desired).toHaveLength(2);
    expect(plan.maxDailyPushesPlanned).toBe(2);
    expect(plan.maxDailyPushesPlanned).toBeLessThanOrEqual(FAS_DAILY_PUSH_LIMIT);
    const daySchedule = plan.desired.find((d) => d.reminderId.startsWith('day-'));
    expect(daySchedule?.record.subscriptionIds).toHaveLength(25);
  });

  it('formats notifications with default currency and original currency in braces', () => {
    const config = createDefaultReminderConfig();
    const sub = makeSub(1, '2026-12-03', { isTrial: true, trialEndDate: '2026-12-03' });
    const history: PriceHistoryEntry[] = [
      {
        id: 'ph1',
        subscriptionId: 'sub-1',
        previousRegularPrice: 10,
        newRegularPrice: 15,
        regularCurrency: 'USD',
        previousDefaultPrice: 15.38,
        newDefaultPrice: 23.08,
        defaultCurrency: 'AUD',
        billingCycle: 'monthly',
        changedAt: '2026-11-28T10:00:00Z',
        reason: 'manual-edit',
      },
    ];
    const notifs = buildAppNotifications([sub], history, config, 'AUD', fx, true, '2026-11-29');
    expect(notifs.some((n) => n.kind === 'trial-ending' && n.message.includes('(15.00 USD)'))).toBe(true);
    expect(notifs.some((n) => n.kind === 'price-change' && n.message.includes('(15.00 USD)'))).toBe(true);
  });
});
