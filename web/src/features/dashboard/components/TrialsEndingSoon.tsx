import { Badge, Card } from '@freeappstore/sdk/ui';
import { AlertTriangle, ExternalLink } from 'lucide-react';
import { CurrencyAmount } from '@/shared/components/CurrencyAmount';
import { formatFriendlyDate } from '@/shared/lib/dates';
import type { Subscription } from '@/shared/types/models';

export interface TrialsEndingSoonProps {
  trials: Array<{ subscription: Subscription; daysLeft: number; trialEndDate: string }>;
  showUserShareOnly: boolean;
  onSelectSubscription: (sub: Subscription) => void;
}

export function TrialsEndingSoon({
  trials,
  showUserShareOnly,
  onSelectSubscription,
}: TrialsEndingSoonProps) {
  if (trials.length === 0) return null;

  return (
    <Card className="rounded-[1.25rem] border-warning bg-warning-soft/30">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-warning" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink-strong">Trials Ending Soon</h2>
        </div>
        <Badge variant="warning">{trials.length}</Badge>
      </div>

      <div className="space-y-2">
        {trials.map(({ subscription: sub, daysLeft, trialEndDate }) => (
          <div
            key={sub.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel p-3"
          >
            <button
              type="button"
              onClick={() => onSelectSubscription(sub)}
              className="min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="font-semibold text-sm text-ink-strong truncate">{sub.name}</div>
              <div className="text-xs text-muted">
                {daysLeft <= 0
                  ? `Ended ${formatFriendlyDate(trialEndDate)}`
                  : `Ends in ${daysLeft} day${daysLeft === 1 ? '' : 's'} (${formatFriendlyDate(trialEndDate)})`}
              </div>
            </button>

            <div className="flex items-center gap-2">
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
              {sub.cancelUrl && (
                <a
                  href={sub.cancelUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Cancel ${sub.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-line bg-paper text-accent hover:bg-accent-soft"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
