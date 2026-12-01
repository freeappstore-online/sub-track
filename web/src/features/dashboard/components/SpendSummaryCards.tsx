import { Badge, Card } from '@freeappstore/sdk/ui';
import { formatCurrency, type DashboardMetrics } from '@/shared/lib/currency';
import type { Currency, FxRatesCache } from '@/shared/types/models';

export interface SpendSummaryCardsProps {
  metrics: DashboardMetrics;
  defaultCurrency: Currency;
  fxCache: FxRatesCache;
  showUserShareOnly: boolean;
  onToggleShareMode: () => void;
}

export function SpendSummaryCards({
  metrics,
  defaultCurrency,
  fxCache,
  showUserShareOnly,
  onToggleShareMode,
}: SpendSummaryCardsProps) {
  const multiCurrency = metrics.byOriginalCurrency.length > 1 ||
    (metrics.byOriginalCurrency.length === 1 && metrics.byOriginalCurrency[0].currency !== defaultCurrency);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Card className="rounded-[1.25rem]">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">
            Monthly Estimate
          </span>
          <Badge variant="accent">{metrics.activeCount} active</Badge>
        </div>
        <div className="mt-2 font-display text-3xl font-extrabold text-ink-strong tabular-nums">
          {formatCurrency(metrics.monthlyTotalDefault, defaultCurrency)}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <button
            type="button"
            onClick={onToggleShareMode}
            className="min-h-[32px] rounded-lg border border-line bg-paper px-2 py-1 font-medium text-ink hover:bg-paper-deep cursor-pointer"
          >
            {showUserShareOnly ? 'Showing: Your share' : 'Showing: Full bills'}
          </button>
          {metrics.trialCount > 0 && <span>{metrics.trialCount} on free trial</span>}
        </div>
      </Card>

      <Card className="rounded-[1.25rem]">
        <div className="flex items-start justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted">
            Yearly Projection
          </span>
          <Badge variant="default">{defaultCurrency}</Badge>
        </div>
        <div className="mt-2 font-display text-3xl font-extrabold text-ink-strong tabular-nums">
          {formatCurrency(metrics.yearlyTotalDefault, defaultCurrency)}
        </div>
        <div className="mt-2 text-xs text-muted">
          {multiCurrency ? (
            <span>
              Converted using {fxCache.source === 'live' ? 'live' : 'offline'} exchange rates ({fxCache.updatedAt})
            </span>
          ) : (
            <span>Across all active billing cycles</span>
          )}
        </div>
      </Card>
    </div>
  );
}
