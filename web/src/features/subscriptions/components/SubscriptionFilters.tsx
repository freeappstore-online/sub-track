import { SearchInput, Tabs } from '@freeappstore/sdk/ui';
import { CATEGORY_LABELS, CATEGORY_LIST } from '@/shared/data/popular-services';
import type { SubscriptionCategory } from '@/shared/types/models';

export type StatusFilter = 'all' | 'active' | 'trial' | 'paused' | 'cancelled';
export type SortField = 'renewal-asc' | 'price-desc' | 'price-asc' | 'name-asc';

export interface SubscriptionFiltersProps {
  query: string;
  onQueryChange: (q: string) => void;
  statusFilter: StatusFilter;
  onStatusChange: (status: StatusFilter) => void;
  categoryFilter: SubscriptionCategory | 'all';
  onCategoryChange: (cat: SubscriptionCategory | 'all') => void;
  sortBy: SortField;
  onSortChange: (sort: SortField) => void;
}

const STATUS_TABS: Array<{ key: StatusFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'trial', label: 'Trials' },
  { key: 'paused', label: 'Paused' },
  { key: 'cancelled', label: 'Cancelled' },
];

export function SubscriptionFilters({
  query,
  onQueryChange,
  statusFilter,
  onStatusChange,
  categoryFilter,
  onCategoryChange,
  sortBy,
  onSortChange,
}: SubscriptionFiltersProps) {
  return (
    <div className="space-y-3">
      <SearchInput
        value={query}
        onChange={onQueryChange}
        placeholder="Search by service, card label, or notes…"
      />

      <div className="overflow-x-auto pb-1">
        <Tabs
          tabs={STATUS_TABS}
          active={statusFilter}
          onChange={(k) => onStatusChange(k as StatusFilter)}
        />
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => onCategoryChange(e.target.value as SubscriptionCategory | 'all')}
          className="min-h-[44px] rounded-xl border border-line bg-panel px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
        >
          <option value="all">All categories</option>
          {CATEGORY_LIST.map((cat) => (
            <option key={cat} value={cat}>
              {CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort subscriptions"
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as SortField)}
          className="min-h-[44px] rounded-xl border border-line bg-panel px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
        >
          <option value="renewal-asc">Sort: Next renewal soonest</option>
          <option value="price-desc">Sort: Highest monthly cost</option>
          <option value="price-asc">Sort: Lowest monthly cost</option>
          <option value="name-asc">Sort: Name (A–Z)</option>
        </select>
      </div>
    </div>
  );
}
