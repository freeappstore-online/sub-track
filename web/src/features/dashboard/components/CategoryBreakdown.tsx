import { Card, ProgressBar } from '@freeappstore/sdk/ui';
import { CATEGORY_LABELS } from '@/shared/data/popular-services';
import { formatCurrency, type DashboardMetrics } from '@/shared/lib/currency';
import type { Currency } from '@/shared/types/models';

export interface CategoryBreakdownProps {
  metrics: DashboardMetrics;
  defaultCurrency: Currency;
}

export function CategoryBreakdown({ metrics, defaultCurrency }: CategoryBreakdownProps) {
  return (
    <Card className="rounded-[1.25rem]">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 className="text-base font-bold text-ink-strong">Spend by Category</h2>
        <span className="text-xs text-muted">Monthly equivalent</span>
      </div>

      {metrics.byCategory.length === 0 ? (
        <p className="text-sm text-muted">No active subscriptions yet.</p>
      ) : (
        <div className="space-y-3">
          {metrics.byCategory.map((item) => (
            <div key={item.category} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-ink">
                  {CATEGORY_LABELS[item.category]}{' '}
                  <span className="text-xs font-normal text-muted">({item.count})</span>
                </span>
                <span className="font-bold text-ink-strong tabular-nums">
                  {formatCurrency(item.monthlyDefault, defaultCurrency)}
                  <span className="ml-1.5 text-xs font-normal text-muted">
                    ({Math.round(item.sharePercent)}%)
                  </span>
                </span>
              </div>
              <ProgressBar
                value={item.sharePercent}
                max={100}
                height={8}
                label={`${CATEGORY_LABELS[item.category]} share`}
              />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
