import { describe, expect, it } from 'vitest';
import { computeSavingsInsights } from './savings-rules';
import { createDefaultFxCache } from '@/shared/data/currencies';
import type { PriceHistoryEntry, Subscription } from '@/shared/types/models';

const fx = createDefaultFxCache();

function makeSub(overrides: Partial<Subscription>): Subscription {
  return {
    id: 's1',
    name: 'Netflix',
    category: 'streaming',
    overlapGroup: 'video-streaming',
    regularPrice: 18.99,
    regularCurrency: 'AUD',
    defaultPrice: 18.99,
    defaultCurrency: 'AUD',
    billingCycle: 'monthly',
    startDate: '2026-01-01',
    nextRenewalDate: '2026-12-01',
    isNextRenewalManual: false,
    isTrial: false,
    trialEndDate: null,
    paymentMethod: 'CBA',
    splitBetween: 1,
    reminderEnabled: true,
    reminderDaysBefore: null,
    status: 'active',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('savings-rules', () => {
  it('detects price rises, overlaps, and annual-switch savings', () => {
    const subs = [
      makeSub({ id: 'n1', name: 'Netflix', regularPrice: 22.99, defaultPrice: 22.99 }),
      makeSub({ id: 's2', name: 'Stan', regularPrice: 17.0, defaultPrice: 17.0 }),
    ];
    const history: PriceHistoryEntry[] = [
      {
        id: 'h1',
        subscriptionId: 'n1',
        previousRegularPrice: 18.99,
        newRegularPrice: 22.99,
        regularCurrency: 'AUD',
        previousDefaultPrice: 18.99,
        newDefaultPrice: 22.99,
        defaultCurrency: 'AUD',
        billingCycle: 'monthly',
        changedAt: '2026-11-28T00:00:00Z',
        reason: 'manual-edit',
      },
    ];

    const insights = computeSavingsInsights(subs, history, 'AUD', fx, true);
    expect(insights.some((i) => i.kind === 'price-rise')).toBe(true);
    expect(insights.some((i) => i.kind === 'overlap')).toBe(true);
    expect(insights.some((i) => i.kind === 'annual-switch')).toBe(true);
  });

  it('ignores paused and cancelled subscriptions', () => {
    const subs = [
      makeSub({ id: 'p1', status: 'paused' }),
      makeSub({ id: 'c1', status: 'cancelled' }),
    ];
    const insights = computeSavingsInsights(subs, [], 'AUD', fx, true);
    expect(insights).toHaveLength(0);
  });
});
