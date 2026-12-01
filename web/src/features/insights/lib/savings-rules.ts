import { CATEGORY_LABELS } from '@/shared/data/popular-services';
import {
  convertCurrency,
  formatCurrency,
  formatNotificationPrice,
  getEffectiveShareAmount,
  normaliseToYearly,
  roundCurrencyAmount,
} from '@/shared/lib/currency';
import type {
  Currency,
  FxRatesCache,
  PriceHistoryEntry,
  Subscription,
} from '@/shared/types/models';

export type InsightKind = 'annual-switch' | 'overlap' | 'price-rise' | 'trial-no-cancel';

export interface SavingsInsight {
  id: string;
  kind: InsightKind;
  title: string;
  description: string;
  estimatedYearlySavingsDefault: number;
  defaultCurrency: Currency;
  subscriptionIds: string[];
  severity: 'info' | 'warning' | 'danger';
}

const DEFAULT_ANNUAL_DISCOUNT_RATE = 0.16; // Conservative ~2 months free benchmark

export function computeSavingsInsights(
  subscriptions: Subscription[],
  priceHistory: PriceHistoryEntry[],
  defaultCurrency: Currency,
  fxCache: FxRatesCache,
  showUserShareOnly: boolean,
): SavingsInsight[] {
  const insights: SavingsInsight[] = [];
  const activeSubs = subscriptions.filter((s) => s.status === 'active');

  // 1. Price-rise detection from stored PriceHistoryEntry records
  const latestHistoryBySub = new Map<string, PriceHistoryEntry>();
  for (const entry of priceHistory) {
    const existing = latestHistoryBySub.get(entry.subscriptionId);
    if (!existing || entry.changedAt > existing.changedAt) {
      latestHistoryBySub.set(entry.subscriptionId, entry);
    }
  }

  for (const sub of activeSubs) {
    const latest = latestHistoryBySub.get(sub.id);
    if (!latest || latest.newRegularPrice <= latest.previousRegularPrice) continue;
    const prevInDefault = convertCurrency(
      getEffectiveShareAmount(latest.previousRegularPrice, sub.splitBetween, showUserShareOnly),
      latest.regularCurrency,
      defaultCurrency,
      fxCache,
    );
    const nextInDefault = convertCurrency(
      getEffectiveShareAmount(latest.newRegularPrice, sub.splitBetween, showUserShareOnly),
      latest.regularCurrency,
      defaultCurrency,
      fxCache,
    );
    const yearlyDelta = roundCurrencyAmount(
      normaliseToYearly(nextInDefault - prevInDefault, sub.billingCycle, sub.customInterval),
      defaultCurrency,
    );
    const pct =
      latest.previousRegularPrice > 0
        ? Math.round(
            ((latest.newRegularPrice - latest.previousRegularPrice) / latest.previousRegularPrice) *
              100,
          )
        : 100;

    insights.push({
      id: `rise:${sub.id}`,
      kind: 'price-rise',
      title: `${sub.name} rose by ${pct}%`,
      description: `Changed from ${formatNotificationPrice(
        prevInDefault,
        defaultCurrency,
        latest.previousRegularPrice,
        latest.regularCurrency,
      )} to ${formatNotificationPrice(
        nextInDefault,
        defaultCurrency,
        latest.newRegularPrice,
        latest.regularCurrency,
      )} (+${formatCurrency(yearlyDelta, defaultCurrency)}/yr).`,
      estimatedYearlySavingsDefault: Math.max(0, yearlyDelta),
      defaultCurrency,
      subscriptionIds: [sub.id],
      severity: pct >= 15 ? 'danger' : 'warning',
    });
  }

  // 2. Annual vs Monthly switch estimates (non-trial monthly/weekly/fortnightly subs)
  for (const sub of activeSubs) {
    if (sub.isTrial) continue;
    if (
      sub.billingCycle !== 'monthly' &&
      sub.billingCycle !== 'weekly' &&
      sub.billingCycle !== 'fortnightly'
    ) {
      continue;
    }
    const shareOrig = getEffectiveShareAmount(sub.regularPrice, sub.splitBetween, showUserShareOnly);
    const shareDefault = convertCurrency(shareOrig, sub.regularCurrency, defaultCurrency, fxCache);
    const yearlyCost = normaliseToYearly(shareDefault, sub.billingCycle, sub.customInterval);
    const estSavings = roundCurrencyAmount(yearlyCost * DEFAULT_ANNUAL_DISCOUNT_RATE, defaultCurrency);
    if (estSavings < 10) continue;

    insights.push({
      id: `annual:${sub.id}`,
      kind: 'annual-switch',
      title: `Switch ${sub.name} to annual billing`,
      description: `Estimated ~16% annual-plan saving (~${formatCurrency(estSavings, defaultCurrency)}/yr) compared to paying ${sub.billingCycle}.`,
      estimatedYearlySavingsDefault: estSavings,
      defaultCurrency,
      subscriptionIds: [sub.id],
      severity: 'info',
    });
  }

  // 3. Duplicate or overlapping services (by specific overlapGroup first, else category)
  const overlapBuckets = new Map<string, Subscription[]>();
  for (const sub of activeSubs) {
    const key = sub.overlapGroup
      ? `group:${sub.overlapGroup}`
      : sub.category !== 'other' && sub.category !== 'utilities' && sub.category !== 'insurance'
        ? `cat:${sub.category}`
        : null;
    if (!key) continue;
    const list = overlapBuckets.get(key) ?? [];
    list.push(sub);
    overlapBuckets.set(key, list);
  }

  for (const [key, subs] of overlapBuckets.entries()) {
    if (subs.length < 2) continue;
    const yearlyCosts = subs.map((s) => {
      const shareOrig = getEffectiveShareAmount(s.regularPrice, s.splitBetween, showUserShareOnly);
      const shareDef = convertCurrency(shareOrig, s.regularCurrency, defaultCurrency, fxCache);
      return {
        sub: s,
        yearlyDef: normaliseToYearly(shareDef, s.billingCycle, s.customInterval),
      };
    });
    yearlyCosts.sort((a, b) => a.yearlyDef - b.yearlyDef);
    const cheapestYearly = roundCurrencyAmount(yearlyCosts[0].yearlyDef, defaultCurrency);
    const label = key.startsWith('group:')
      ? key.replace('group:', '').replace(/-/g, ' ')
      : CATEGORY_LABELS[subs[0].category];

    insights.push({
      id: `overlap:${key}`,
      kind: 'overlap',
      title: `${subs.length} overlapping ${label} services`,
      description: `You have ${subs.map((s) => s.name).join(', ')}. Dropping or rotating the lowest-use service could save ~${formatCurrency(cheapestYearly, defaultCurrency)}/yr.`,
      estimatedYearlySavingsDefault: cheapestYearly,
      defaultCurrency,
      subscriptionIds: subs.map((s) => s.id),
      severity: 'warning',
    });
  }

  // 4. Trial without cancellation link/notes
  for (const sub of activeSubs) {
    if (!sub.isTrial || (sub.cancelUrl && sub.cancelUrl.trim()) || (sub.notes && sub.notes.trim())) {
      continue;
    }
    const shareOrig = getEffectiveShareAmount(sub.regularPrice, sub.splitBetween, showUserShareOnly);
    const shareDef = convertCurrency(shareOrig, sub.regularCurrency, defaultCurrency, fxCache);
    const yearlyIfKept = roundCurrencyAmount(
      normaliseToYearly(shareDef, sub.billingCycle, sub.customInterval),
      defaultCurrency,
    );
    insights.push({
      id: `trial-link:${sub.id}`,
      kind: 'trial-no-cancel',
      title: `Save a cancel link for ${sub.name} trial`,
      description: `Trial converts to ${formatNotificationPrice(
        shareDef,
        defaultCurrency,
        shareOrig,
        sub.regularCurrency,
      )}. Adding a cancellation link now prevents last-minute hunting.`,
      estimatedYearlySavingsDefault: yearlyIfKept,
      defaultCurrency,
      subscriptionIds: [sub.id],
      severity: 'warning',
    });
  }

  return insights.sort((a, b) => b.estimatedYearlySavingsDefault - a.estimatedYearlySavingsDefault);
}
