import { Badge, Card } from '@freeappstore/sdk/ui';
import { Calendar, Layers, ShieldAlert, TrendingUp } from 'lucide-react';
import type { SavingsInsight } from '@/features/insights/lib/savings-rules';
import { formatCurrency } from '@/shared/lib/currency';

const KIND_LABELS: Record<SavingsInsight['kind'], string> = {
  'annual-switch': 'Annual Billing',
  overlap: 'Overlap',
  'price-rise': 'Price Rise',
  'trial-no-cancel': 'Trial Safety',
};

function KindIcon({ kind }: { kind: SavingsInsight['kind'] }) {
  switch (kind) {
    case 'annual-switch':
      return <Calendar className="w-4 h-4 text-accent" aria-hidden="true" />;
    case 'overlap':
      return <Layers className="w-4 h-4 text-warning" aria-hidden="true" />;
    case 'price-rise':
      return <TrendingUp className="w-4 h-4 text-danger" aria-hidden="true" />;
    case 'trial-no-cancel':
      return <ShieldAlert className="w-4 h-4 text-warning" aria-hidden="true" />;
  }
}

export function InsightCard({
  insight,
  onInspect,
}: {
  insight: SavingsInsight;
  onInspect?: () => void;
}) {
  return (
    <Card className="rounded-[1.25rem]" onClick={onInspect}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-paper-deep">
            <KindIcon kind={insight.kind} />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-bold text-sm text-ink-strong">{insight.title}</h3>
              <Badge
                variant={
                  insight.severity === 'danger'
                    ? 'danger'
                    : insight.severity === 'warning'
                      ? 'warning'
                      : 'accent'
                }
              >
                {KIND_LABELS[insight.kind]}
              </Badge>
            </div>
            <p className="text-xs text-muted leading-relaxed">{insight.description}</p>
          </div>
        </div>

        {insight.estimatedYearlySavingsDefault > 0 && (
          <div className="shrink-0 text-right tabular-nums">
            <div className="text-sm font-extrabold text-success">
              {formatCurrency(insight.estimatedYearlySavingsDefault, insight.defaultCurrency)}
            </div>
            <div className="text-[0.7rem] text-muted">/year impact</div>
          </div>
        )}
      </div>
    </Card>
  );
}
