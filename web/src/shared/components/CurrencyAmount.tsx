import { CURRENCIES } from '@/shared/data/currencies';
import { formatCurrency, formatCycleShort, roundCurrencyAmount } from '@/shared/lib/currency';
import type { BillingCycle, Currency, CustomBillingInterval } from '@/shared/types/models';

export interface CurrencyAmountProps {
  defaultPrice: number;
  defaultCurrency: Currency;
  regularPrice: number;
  regularCurrency: Currency;
  billingCycle?: BillingCycle;
  customInterval?: CustomBillingInterval;
  splitBetween?: number;
  showUserShareOnly?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function CurrencyAmount({
  defaultPrice,
  defaultCurrency,
  regularPrice,
  regularCurrency,
  billingCycle,
  customInterval,
  splitBetween = 1,
  showUserShareOnly = true,
  size = 'md',
}: CurrencyAmountProps) {
  const factor = showUserShareOnly && splitBetween > 1 ? 1 / splitBetween : 1;
  const shownDefault = defaultPrice * factor;
  const shownRegular = regularPrice * factor;
  const cycleSuffix = billingCycle ? formatCycleShort(billingCycle, customInterval) : '';
  const hasForeignCurrency = regularCurrency !== defaultCurrency;
  const origDecimals = CURRENCIES[regularCurrency]?.decimals ?? 2;
  const origFormatted = new Intl.NumberFormat('en-AU', {
    minimumFractionDigits: origDecimals,
    maximumFractionDigits: origDecimals,
  }).format(roundCurrencyAmount(shownRegular, regularCurrency));

  const sizeClass =
    size === 'lg'
      ? 'text-xl font-extrabold text-ink-strong'
      : size === 'sm'
        ? 'text-sm font-bold text-ink-strong'
        : 'text-base font-bold text-ink-strong';

  return (
    <div className="inline-flex flex-col items-end text-right tabular-nums">
      <span className={sizeClass}>
        {formatCurrency(shownDefault, defaultCurrency)}
        {cycleSuffix && (
          <span className="text-xs font-medium text-muted ml-0.5">{cycleSuffix}</span>
        )}
      </span>
      {hasForeignCurrency && (
        <span className="text-xs text-muted">
          ({origFormatted} {regularCurrency})
        </span>
      )}
    </div>
  );
}
