import { Badge, Card, EmptyState, ListRow, PageHeader } from '@freeappstore/sdk/ui';
import { Plus, SearchX } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSubTrackStore } from '@/app/store';
import {
  type SortField,
  type StatusFilter,
  SubscriptionFilters,
} from '@/features/subscriptions/components/SubscriptionFilters';
import { SubscriptionDetailModal } from '@/features/subscriptions/SubscriptionDetailModal';
import {
  type SubscriptionFormInitial,
  SubscriptionFormModal,
} from '@/features/subscriptions/SubscriptionFormModal';
import { CategoryIcon } from '@/shared/components/CategoryBadge';
import { CurrencyAmount } from '@/shared/components/CurrencyAmount';
import { CATEGORY_LABELS } from '@/shared/data/popular-services';
import { getEffectiveShareAmount, normaliseToMonthly } from '@/shared/lib/currency';
import { formatFriendlyDate } from '@/shared/lib/dates';
import type { Subscription, SubscriptionCategory } from '@/shared/types/models';

export function SubscriptionsScreen() {
  const subscriptions = useSubTrackStore((s) => s.subscriptions);
  const settings = useSubTrackStore((s) => s.settings);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<SubscriptionCategory | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortField>('renewal-asc');

  const [formOpen, setFormOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | SubscriptionFormInitial | null>(null);
  const [detailSubId, setDetailSubId] = useState<string | null>(null);
  const detailSub = useMemo(
    () => subscriptions.find((s) => s.id === detailSubId) ?? null,
    [subscriptions, detailSubId],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = subscriptions.filter((sub) => {
      if (statusFilter === 'trial' && !(sub.status === 'active' && sub.isTrial)) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'trial' &&
        sub.status !== statusFilter
      ) {
        return false;
      }
      if (categoryFilter !== 'all' && sub.category !== categoryFilter) return false;
      if (q) {
        const hay = `${sub.name} ${sub.paymentMethod} ${sub.notes ?? ''} ${CATEGORY_LABELS[sub.category]}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const monthlyVal = (sub: Subscription) =>
      normaliseToMonthly(
        getEffectiveShareAmount(sub.defaultPrice, sub.splitBetween, settings.showUserShareOnly),
        sub.billingCycle,
        sub.customInterval,
      );

    return list.sort((a, b) => {
      switch (sortBy) {
        case 'price-desc':
          return monthlyVal(b) - monthlyVal(a);
        case 'price-asc':
          return monthlyVal(a) - monthlyVal(b);
        case 'name-asc':
          return a.name.localeCompare(b.name);
        case 'renewal-asc':
        default: {
          const dateA = a.isTrial && a.trialEndDate ? a.trialEndDate : a.nextRenewalDate;
          const dateB = b.isTrial && b.trialEndDate ? b.trialEndDate : b.nextRenewalDate;
          return dateA.localeCompare(dateB) || a.name.localeCompare(b.name);
        }
      }
    });
  }, [subscriptions, statusFilter, categoryFilter, query, sortBy, settings.showUserShareOnly]);

  const openAdd = () => {
    setEditingSub(null);
    setFormOpen(true);
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-4 space-y-4">
      <PageHeader
        title="Subscriptions"
        description={`${subscriptions.length} tracked on this device.`}
        actions={
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        }
      />

      <SubscriptionFilters
        query={query}
        onQueryChange={setQuery}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        categoryFilter={categoryFilter}
        onCategoryChange={setCategoryFilter}
        sortBy={sortBy}
        onSortChange={setSortBy}
      />

      {filtered.length === 0 ? (
        <Card className="rounded-[1.25rem]">
          <EmptyState
            icon={<SearchX className="w-9 h-9 text-muted" aria-hidden="true" />}
            title={subscriptions.length === 0 ? 'No subscriptions yet' : 'No matches found'}
            message={
              subscriptions.length === 0
                ? 'Tap Add to record your first recurring service.'
                : 'Try clearing your search or switching status/category filters.'
            }
            action={
              subscriptions.length === 0 ? (
                <button
                  type="button"
                  onClick={openAdd}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  Add Subscription
                </button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <Card padding="0.25rem" className="rounded-[1.25rem] divide-y divide-line overflow-hidden">
          {filtered.map((sub) => {
            const targetDate = sub.isTrial && sub.trialEndDate ? sub.trialEndDate : sub.nextRenewalDate;
            const subtitleParts = [
              CATEGORY_LABELS[sub.category],
              sub.isTrial ? `Trial ends ${formatFriendlyDate(targetDate)}` : `Renews ${formatFriendlyDate(targetDate)}`,
              sub.paymentMethod || '',
              sub.splitBetween > 1 ? `Split ${sub.splitBetween}x` : '',
            ].filter(Boolean);

            return (
              <ListRow
                key={sub.id}
                onClick={() => setDetailSubId(sub.id)}
                icon={
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <CategoryIcon category={sub.category} className="w-5 h-5" />
                  </div>
                }
                title={sub.name}
                subtitle={subtitleParts.join(' · ')}
                trailing={
                  <div className="flex items-center gap-2">
                    {sub.status !== 'active' && (
                      <Badge variant={sub.status === 'paused' ? 'warning' : 'danger'}>
                        {sub.status}
                      </Badge>
                    )}
                    {sub.isTrial && sub.status === 'active' && (
                      <Badge variant="warning">Trial</Badge>
                    )}
                    <CurrencyAmount
                      defaultPrice={sub.defaultPrice}
                      defaultCurrency={sub.defaultCurrency}
                      regularPrice={sub.regularPrice}
                      regularCurrency={sub.regularCurrency}
                      billingCycle={sub.billingCycle}
                      customInterval={sub.customInterval}
                      splitBetween={sub.splitBetween}
                      showUserShareOnly={settings.showUserShareOnly}
                      size="sm"
                    />
                  </div>
                }
              />
            );
          })}
        </Card>
      )}

      <SubscriptionFormModal
        open={formOpen}
        initialSubscription={editingSub}
        onClose={() => {
          setFormOpen(false);
          setEditingSub(null);
        }}
      />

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
    </div>
  );
}
