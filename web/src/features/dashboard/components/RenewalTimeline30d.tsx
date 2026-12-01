import { Badge, Card } from '@freeappstore/sdk/ui';
import { CalendarClock } from 'lucide-react';
import type { UpcomingRenewalItem } from '@/features/subscriptions/utils/renewal-calc';
import { CategoryIcon } from '@/shared/components/CategoryBadge';
import { CurrencyAmount } from '@/shared/components/CurrencyAmount';
import { formatFriendlyDate } from '@/shared/lib/dates';
import type { Subscription } from '@/shared/types/models';

export interface RenewalTimeline30dProps {
  items: UpcomingRenewalItem[];
  showUserShareOnly: boolean;
  onSelectSubscription: (sub: Subscription) => void;
}

export function RenewalTimeline30d({
  items,
  showUserShareOnly,
  onSelectSubscription,
}: RenewalTimeline30dProps) {
  return (
    <Card className="rounded-[1.25rem]">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink-strong">Next 30 Days</h2>
        </div>
        <Badge variant="default">{items.length} due</Badge>
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-muted">No renewals or trial endings scheduled in the next 30 days.</p>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const sub = item.subscription;
            const dueLabel =
              item.daysUntil === 0
                ? 'Today'
                : item.daysUntil === 1
                  ? 'Tomorrow'
                  : `In ${item.daysUntil} days`;
            return (
              <button
                key={`${sub.id}:${item.date}`}
                type="button"
                onClick={() => onSelectSubscription(sub)}
                className="flex w-full min-h-[56px] items-center justify-between gap-3 rounded-xl border border-line bg-paper px-3 py-2.5 text-left hover:bg-paper-deep transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                    <CategoryIcon category={sub.category} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-semibold text-sm text-ink-strong">
                        {sub.name}
                      </span>
                      {item.isTrialEnd && <Badge variant="warning">Trial ends</Badge>}
                    </div>
                    <div className="text-xs text-muted">
                      {formatFriendlyDate(item.date)} · {dueLabel}
                      {sub.splitBetween > 1 ? ` · Split ${sub.splitBetween}x` : ''}
                    </div>
                  </div>
                </div>

                <CurrencyAmount
                  defaultPrice={sub.defaultPrice}
                  defaultCurrency={sub.defaultCurrency}
                  regularPrice={sub.regularPrice}
                  regularCurrency={sub.regularCurrency}
                  billingCycle={sub.billingCycle}
                  customInterval={sub.customInterval}
                  splitBetween={sub.splitBetween}
                  showUserShareOnly={showUserShareOnly}
                  size="sm"
                />
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
}
