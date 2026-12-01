import { Badge, Card, EmptyState, PageHeader, Tabs } from '@freeappstore/sdk/ui';
import { Lightbulb, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSubTrackStore } from '@/app/store';
import { InsightCard } from '@/features/insights/components/InsightCard';
import { computeSavingsInsights, type InsightKind } from '@/features/insights/lib/savings-rules';
import { SubscriptionDetailModal } from '@/features/subscriptions/SubscriptionDetailModal';
import {
  type SubscriptionFormInitial,
  SubscriptionFormModal,
} from '@/features/subscriptions/SubscriptionFormModal';
import { formatCurrency } from '@/shared/lib/currency';
import type { Subscription } from '@/shared/types/models';

type InsightFilter = 'all' | InsightKind;

const INSIGHT_TABS: Array<{ key: InsightFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'price-rise', label: 'Price Rises' },
  { key: 'overlap', label: 'Overlaps' },
  { key: 'annual-switch', label: 'Annual Switch' },
];

export function InsightsScreen() {
  const subscriptions = useSubTrackStore((s) => s.subscriptions);
  const priceHistory = useSubTrackStore((s) => s.priceHistory);
  const settings = useSubTrackStore((s) => s.settings);

  const [filter, setFilter] = useState<InsightFilter>('all');
  const [detailSubId, setDetailSubId] = useState<string | null>(null);
  const detailSub = useMemo(
    () => subscriptions.find((s) => s.id === detailSubId) ?? null,
    [subscriptions, detailSubId],
  );
  const [editingSub, setEditingSub] = useState<Subscription | SubscriptionFormInitial | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  const insights = useMemo(
    () =>
      computeSavingsInsights(
        subscriptions,
        priceHistory,
        settings.defaultCurrency,
        settings.fxRatesCache,
        settings.showUserShareOnly,
      ),
    [subscriptions, priceHistory, settings],
  );

  const visible = useMemo(
    () => (filter === 'all' ? insights : insights.filter((i) => i.kind === filter)),
    [insights, filter],
  );

  const totalPotential = useMemo(
    () =>
      insights
        .filter((i) => i.kind === 'annual-switch' || i.kind === 'overlap')
        .reduce((sum, i) => sum + i.estimatedYearlySavingsDefault, 0),
    [insights],
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-4 space-y-4">
      <PageHeader
        title="Savings Insights"
        description="Calculated privately on your device from your saved subscriptions and price history."
      />

      {insights.length > 0 && (
        <Card className="rounded-[1.25rem] bg-accent-soft/40 border-accent/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-accent-deep">
                Estimated Savings Opportunities
              </div>
              <div className="mt-1 font-display text-2xl font-extrabold text-ink-strong tabular-nums">
                {formatCurrency(totalPotential, settings.defaultCurrency)}
                <span className="text-sm font-medium text-muted"> /yr</span>
              </div>
            </div>
            <Badge variant="accent">{insights.length} findings</Badge>
          </div>
        </Card>
      )}

      <div className="overflow-x-auto pb-1">
        <Tabs
          tabs={INSIGHT_TABS}
          active={filter}
          onChange={(k) => setFilter(k as InsightFilter)}
        />
      </div>

      {visible.length === 0 ? (
        <Card className="rounded-[1.25rem]">
          <EmptyState
            icon={<Lightbulb className="w-9 h-9 text-muted" aria-hidden="true" />}
            title="No insights in this category"
            message={
              subscriptions.length === 0
                ? 'Add subscriptions first to surface annual-plan savings, overlaps, and price increases.'
                : 'Your current subscriptions look tidy here!'
            }
          />
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map((item) => {
            const firstSub = subscriptions.find((s) => s.id === item.subscriptionIds[0]) ?? null;
            return (
              <InsightCard
                key={item.id}
                insight={item}
                onInspect={firstSub ? () => setDetailSubId(firstSub.id) : undefined}
              />
            );
          })}
        </div>
      )}

      <Card className="rounded-[1.25rem] border-dashed">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-paper-deep text-accent">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="space-y-1 text-xs text-muted">
            <div className="font-bold text-sm text-ink-strong">
              Coming Soon
            </div>
            <p>
              Future optional tools will help spot recurring charges from bank statements and highlight better plans — always keeping your spending private on your device.
            </p>
          </div>
        </div>
      </Card>

      <SubscriptionDetailModal
        subscription={detailSub}
        open={Boolean(detailSub)}
        onClose={() => setDetailSubId(null)}
        onEdit={(sub) => {
          setEditingSub(sub);
          setFormOpen(true);
        }}
        onDuplicateDraft={(draft) => {
          setEditingSub({ ...draft, id: undefined });
          setFormOpen(true);
        }}
      />

      <SubscriptionFormModal
        open={formOpen}
        initialSubscription={editingSub}
        onClose={() => {
          setFormOpen(false);
          setEditingSub(null);
        }}
      />
    </div>
  );
}
