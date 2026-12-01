import { CURRENCIES } from '../data/currencies';
import type {
  BillingCycle,
  Currency,
  CustomBillingInterval,
  FxRatesCache,
  Subscription,
  SubscriptionCategory,
} from '../types/models';

export function roundCurrencyAmount(amount: number, currency: Currency): number {
  const decimals = CURRENCIES[currency]?.decimals ?? 2;
  const factor = Math.pow(10, decimals);
  return Math.round((amount + Number.EPSILON) * factor) / factor;
}

/**
 * Convert an amount between any two supported currencies via the AUD-based FX table.
 */
export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  fxCache: FxRatesCache,
): number {
  if (!Number.isFinite(amount)) return 0;
  if (from === to) return roundCurrencyAmount(amount, to);
  const fromRate = fxCache.rates[from] ?? 1;
  const toRate = fxCache.rates[to] ?? 1;
  // Convert `from` -> base (AUD) -> `to`
  const inBase = amount / fromRate;
  return roundCurrencyAmount(inBase * toRate, to);
}

/**
 * Normalise a billing amount to an equivalent monthly cost in the same currency.
 */
export function normaliseToMonthly(
  amount: number,
  cycle: BillingCycle,
  customInterval?: CustomBillingInterval,
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  switch (cycle) {
    case 'weekly':
      return (amount * 52) / 12;
    case 'fortnightly':
      return (amount * 26) / 12;
    case 'monthly':
      return amount;
    case 'quarterly':
      return amount / 3;
    case 'yearly':
      return amount / 12;
    case 'custom': {
      const every = Math.max(1, customInterval?.every ?? 1);
      const unit = customInterval?.unit ?? 'months';
      switch (unit) {
        case 'days':
          return (amount * 365.25) / (every * 12);
        case 'weeks':
          return (amount * 52) / (every * 12);
        case 'months':
          return amount / every;
        case 'years':
          return amount / (every * 12);
      }
    }
  }
}

export function normaliseToYearly(
  amount: number,
  cycle: BillingCycle,
  customInterval?: CustomBillingInterval,
): number {
  return normaliseToMonthly(amount, cycle, customInterval) * 12;
}

export function getEffectiveShareAmount(amount: number, splitBetween: number, showUserShareOnly: boolean): number {
  if (!showUserShareOnly || splitBetween <= 1) return amount;
  return amount / splitBetween;
}

export function formatCurrency(amount: number, currency: Currency): string {
  const meta = CURRENCIES[currency];
  const decimals = meta?.decimals ?? 2;
  const formatted = new Intl.NumberFormat('en-AU', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(roundCurrencyAmount(amount, currency));
  return `${meta?.symbol ?? `${currency} `}${formatted}`;
}

/**
 * Formats dual-currency price text required in notifications and alerts:
 * e.g. "A$23.08 (US$15.00 USD)" or when same currency: "A$18.99 (18.99 AUD)".
 */
export function formatNotificationPrice(
  defaultPrice: number,
  defaultCurrency: Currency,
  regularPrice: number,
  regularCurrency: Currency,
): string {
  const defStr = formatCurrency(defaultPrice, defaultCurrency);
  const origDecimals = CURRENCIES[regularCurrency]?.decimals ?? 2;
  const origRounded = roundCurrencyAmount(regularPrice, regularCurrency).toFixed(origDecimals);
  return `${defStr} (${origRounded} ${regularCurrency})`;
}

export function formatCycleShort(cycle: BillingCycle, customInterval?: CustomBillingInterval): string {
  switch (cycle) {
    case 'weekly':
      return '/wk';
    case 'fortnightly':
      return '/fn';
    case 'monthly':
      return '/mo';
    case 'quarterly':
      return '/qtr';
    case 'yearly':
      return '/yr';
    case 'custom': {
      const every = Math.max(1, customInterval?.every ?? 1);
      const unit = customInterval?.unit ?? 'months';
      const unitShort = { days: 'd', weeks: 'wk', months: 'mo', years: 'yr' }[unit];
      return `/${every}${unitShort}`;
    }
  }
}

/**
 * Recompute `defaultPrice` and `defaultCurrency` on a subscription using current FX cache.
 */
export function withSyncedDefaultPrice(
  sub: Subscription,
  defaultCurrency: Currency,
  fxCache: FxRatesCache,
): Subscription {
  const nextDefaultPrice = convertCurrency(
    sub.regularPrice,
    sub.regularCurrency,
    defaultCurrency,
    fxCache,
  );
  if (sub.defaultCurrency === defaultCurrency && sub.defaultPrice === nextDefaultPrice) {
    return sub;
  }
  return {
    ...sub,
    defaultCurrency,
    defaultPrice: nextDefaultPrice,
  };
}

export interface DashboardMetrics {
  monthlyTotalDefault: number;
  yearlyTotalDefault: number;
  activeCount: number;
  trialCount: number;
  pausedCount: number;
  byCategory: Array<{
    category: SubscriptionCategory;
    monthlyDefault: number;
    sharePercent: number;
    count: number;
  }>;
  byOriginalCurrency: Array<{
    currency: Currency;
    monthlyOriginal: number;
    monthlyDefault: number;
    count: number;
  }>;
}

export function computeDashboardMetrics(
  subscriptions: Subscription[],
  defaultCurrency: Currency,
  fxCache: FxRatesCache,
  showUserShareOnly: boolean,
  includeActiveTrialsInForecast: boolean,
): DashboardMetrics {
  const categoryTotals = new Map<SubscriptionCategory, { monthlyDefault: number; count: number }>();
  const currencyTotals = new Map<Currency, { monthlyOriginal: number; monthlyDefault: number; count: number }>();

  let monthlyTotalDefault = 0;
  let activeCount = 0;
  let trialCount = 0;
  let pausedCount = 0;

  for (const sub of subscriptions) {
    if (sub.status === 'paused') {
      pausedCount += 1;
      continue;
    }
    if (sub.status !== 'active') {
      continue;
    }
    activeCount += 1;
    if (sub.isTrial) {
      trialCount += 1;
      if (!includeActiveTrialsInForecast) {
        continue;
      }
    }

    const shareOrig = getEffectiveShareAmount(sub.regularPrice, sub.splitBetween, showUserShareOnly);
    const convertedDefault = convertCurrency(shareOrig, sub.regularCurrency, defaultCurrency, fxCache);
    const monthlyDef = normaliseToMonthly(convertedDefault, sub.billingCycle, sub.customInterval);
    const monthlyOrig = normaliseToMonthly(shareOrig, sub.billingCycle, sub.customInterval);

    monthlyTotalDefault += monthlyDef;

    const prevCat = categoryTotals.get(sub.category) ?? { monthlyDefault: 0, count: 0 };
    categoryTotals.set(sub.category, {
      monthlyDefault: prevCat.monthlyDefault + monthlyDef,
      count: prevCat.count + 1,
    });

    const prevCur = currencyTotals.get(sub.regularCurrency) ?? {
      monthlyOriginal: 0,
      monthlyDefault: 0,
      count: 0,
    };
    currencyTotals.set(sub.regularCurrency, {
      monthlyOriginal: prevCur.monthlyOriginal + monthlyOrig,
      monthlyDefault: prevCur.monthlyDefault + monthlyDef,
      count: prevCur.count + 1,
    });
  }

  const roundedMonthly = roundCurrencyAmount(monthlyTotalDefault, defaultCurrency);
  const roundedYearly = roundCurrencyAmount(monthlyTotalDefault * 12, defaultCurrency);

  const byCategory = Array.from(categoryTotals.entries())
    .map(([category, info]) => ({
      category,
      monthlyDefault: roundCurrencyAmount(info.monthlyDefault, defaultCurrency),
      sharePercent: monthlyTotalDefault > 0 ? (info.monthlyDefault / monthlyTotalDefault) * 100 : 0,
      count: info.count,
    }))
    .sort((a, b) => b.monthlyDefault - a.monthlyDefault);

  const byOriginalCurrency = Array.from(currencyTotals.entries())
    .map(([currency, info]) => ({
      currency,
      monthlyOriginal: roundCurrencyAmount(info.monthlyOriginal, currency),
      monthlyDefault: roundCurrencyAmount(info.monthlyDefault, defaultCurrency),
      count: info.count,
    }))
    .sort((a, b) => b.monthlyDefault - a.monthlyDefault);

  return {
    monthlyTotalDefault: roundedMonthly,
    yearlyTotalDefault: roundedYearly,
    activeCount,
    trialCount,
    pausedCount,
    byCategory,
    byOriginalCurrency,
  };
}
