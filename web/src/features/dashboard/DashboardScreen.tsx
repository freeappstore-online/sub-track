import { useAuth } from '@freeappstore/sdk/hooks';
import { Badge, Card, EmptyState, PageHeader } from '@freeappstore/sdk/ui';
import { Bell, Plus, Sparkles, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { fas } from '@/app/fas';
import { useSubTrackStore } from '@/app/store';
import { CategoryBreakdown } from '@/features/dashboard/components/CategoryBreakdown';
import { RenewalTimeline30d } from '@/features/dashboard/components/RenewalTimeline30d';
import { SpendSummaryCards } from '@/features/dashboard/components/SpendSummaryCards';
import { TrialsEndingSoon } from '@/features/dashboard/components/TrialsEndingSoon';
import { useDashboardMetrics } from '@/features/dashboard/hooks/useDashboardMetrics';
import { SubscriptionDetailModal } from '@/features/subscriptions/SubscriptionDetailModal';
import {
  type SubscriptionFormInitial,
  SubscriptionFormModal,
} from '@/features/subscriptions/SubscriptionFormModal';
import { formatCurrency } from '@/shared/lib/currency';
import type { Subscription } from '@/shared/types/models';

export interface DashboardScreenProps {
  onOpenNotifications: () => void;
}

export function DashboardScreen({ onOpenNotifications }: DashboardScreenProps) {
  const { user } = useAuth(fas);
  const subscriptions = useSubTrackStore((s) => s.subscriptions);
  const settings = useSubTrackStore((s) => s.settings);
  const updateSettings = useSubTrackStore((s) => s.updateSettings);
  const { metrics, upcoming30d, trialsEndingSoon, notifications } = useDashboardMetrics();

  const [formOpen, setFormOpen] = useState(false);
  const [editingSub, setEditingSub] = useState<Subscription | SubscriptionFormInitial | null>(null);
  const [detailSubId, setDetailSubId] = useState<string | null>(null);
  const detailSub = useMemo(
    () => subscriptions.find((s) => s.id === detailSubId) ?? null,
    [subscriptions, detailSubId],
  );

  const openAdd = () => {
    setEditingSub(null);
    setFormOpen(true);
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-4 space-y-4">
      <PageHeader
        title="Dashboard"
        description="Recurring spend overview, all stored privately on your device."
        actions={
          <div className="flex items-center gap-2">
            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onOpenNotifications}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-warning bg-warning-soft px-3 py-2 text-sm font-semibold text-warning cursor-pointer"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                <span>{notifications.length}</span>
              </button>
            )}
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>
        }
      />

      {subscriptions.length === 0 ? (
        <Card className="rounded-[1.25rem]">
          <EmptyState
            icon={<Wallet className="w-10 h-10 text-accent" aria-hidden="true" />}
            title="No subscriptions tracked yet"
            message="Add your streaming, software, phone, or fitness plans to see your monthly cost and catch renewals early."
            action={
              <button
                type="button"
                onClick={openAdd}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-bold text-white hover:bg-accent-hover cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add First Subscription
              </button>
            }
          />
        </Card>
      ) : (
        <>
          <SpendSummaryCards
            metrics={metrics}
            defaultCurrency={settings.defaultCurrency}
            fxCache={settings.fxRatesCache}
            showUserShareOnly={settings.showUserShareOnly}
            onToggleShareMode={() =>
              void updateSettings({ showUserShareOnly: !settings.showUserShareOnly })
            }
          />

          <TrialsEndingSoon
            trials={trialsEndingSoon}
            showUserShareOnly={settings.showUserShareOnly}
            onSelectSubscription={(sub) => setDetailSubId(sub.id)}
          />

          {metrics.byOriginalCurrency.length > 1 && (
            <Card className="rounded-[1.25rem]">
              <h2 className="text-sm font-bold text-ink-strong mb-2">
                Monthly Spend by Billing Currency
              </h2>
              <div className="flex flex-wrap gap-2">
                {metrics.byOriginalCurrency.map((row) => (
                  <div
                    key={row.currency}
                    className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-1.5 text-xs"
                  >
                    <Badge variant="default">{row.currency}</Badge>
                    <span className="font-bold text-ink-strong tabular-nums">
                      {formatCurrency(row.monthlyOriginal, row.currency)}
                    </span>
                    {row.currency !== settings.defaultCurrency && (
                      <span className="text-muted tabular-nums">
                        ({formatCurrency(row.monthlyDefault, settings.defaultCurrency)})
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <RenewalTimeline30d
              items={upcoming30d}
              showUserShareOnly={settings.showUserShareOnly}
              onSelectSubscription={(sub) => setDetailSubId(sub.id)}
            />
            <CategoryBreakdown metrics={metrics} defaultCurrency={settings.defaultCurrency} />
          </div>
        </>
      )}

      {!user && (
        <Card className="rounded-[1.25rem] border-accent/25 bg-accent-soft/30">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-ink-strong">
                Get More Insights Once Logged In
              </h2>
              <p className="text-xs text-muted leading-relaxed">
                Sign in using the Profile icon at the top to unlock extra savings insights, keep your subscriptions backed up across devices, and get renewal reminders.
              </p>
            </div>
          </div>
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
