import { describe, expect, it } from 'vitest';
import {
  advanceCycleFromAnchor,
  calculateNextRenewalDate,
  getUpcomingRenewals,
} from './renewal-calc';
import {
  convertCurrency,
  formatNotificationPrice,
  normaliseToMonthly,
  normaliseToYearly,
} from '@/shared/lib/currency';
import { createDefaultFxCache } from '@/shared/data/currencies';
import type { Subscription } from '@/shared/types/models';

describe('renewal-calc & date edge cases', () => {
  it('preserves Jan 31 anchor across Feb (non-leap) and Mar', () => {
    const feb = advanceCycleFromAnchor('2025-01-31', 1, 'monthly');
    const mar = advanceCycleFromAnchor('2025-01-31', 2, 'monthly');
    expect(feb).toBe('2025-02-28');
    expect(mar).toBe('2025-03-31');
  });

  it('handles leap-year Feb 29 -> Feb 28 -> Feb 29 yearly stepping', () => {
    expect(advanceCycleFromAnchor('2024-02-29', 1, 'yearly')).toBe('2025-02-28');
    expect(advanceCycleFromAnchor('2024-02-29', 4, 'yearly')).toBe('2028-02-29');
  });

  it('calculates custom billing intervals accurately', () => {
    expect(
      advanceCycleFromAnchor('2026-01-01', 1, 'custom', { every: 10, unit: 'weeks' }),
    ).toBe('2026-03-12');
  });

  it('returns trialEndDate while trial is active and advances once expired', () => {
    expect(
      calculateNextRenewalDate({
        startDate: '2026-11-20',
        billingCycle: 'monthly',
        isTrial: true,
        trialEndDate: '2026-12-01',
        referenceDate: '2026-11-29',
      }),
    ).toBe('2026-12-01');

    expect(
      calculateNextRenewalDate({
        startDate: '2026-10-01',
        billingCycle: 'monthly',
        isTrial: true,
        trialEndDate: '2026-10-15',
        referenceDate: '2026-11-20',
      }),
    ).toBe('2026-12-15');
  });

  it('lists multiple occurrences for weekly subscriptions within 30 days', () => {
    const sub: Subscription = {
      id: 'w1',
      name: 'Weekly Box',
      category: 'other',
      regularPrice: 20,
      regularCurrency: 'AUD',
      defaultPrice: 20,
      defaultCurrency: 'AUD',
      billingCycle: 'weekly',
      startDate: '2026-11-01',
      nextRenewalDate: '2026-12-06',
      isNextRenewalManual: false,
      isTrial: false,
      trialEndDate: null,
      paymentMethod: 'CBA',
      splitBetween: 1,
      reminderEnabled: true,
      reminderDaysBefore: null,
      status: 'active',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
    };
    const upcoming = getUpcomingRenewals([sub], 30, '2026-12-01');
    expect(upcoming.length).toBe(4);
  });
});

describe('currency normalisation & formatting', () => {
  it('normalises all billing cycles to monthly and yearly', () => {
    expect(normaliseToMonthly(10, 'weekly')).toBeCloseTo((10 * 52) / 12, 4);
    expect(normaliseToMonthly(20, 'fortnightly')).toBeCloseTo((20 * 26) / 12, 4);
    expect(normaliseToMonthly(30, 'quarterly')).toBeCloseTo(10, 4);
    expect(normaliseToYearly(15, 'monthly')).toBe(180);
  });

  it('converts USD to AUD and formats notification dual currency with braces', () => {
    const fx = createDefaultFxCache();
    const aud = convertCurrency(15, 'USD', 'AUD', fx);
    expect(aud).toBeCloseTo(23.08, 2);
    expect(formatNotificationPrice(aud, 'AUD', 15, 'USD')).toBe('A$23.08 (15.00 USD)');
  });
});
