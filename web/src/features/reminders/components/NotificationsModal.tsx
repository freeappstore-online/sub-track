import { Badge, EmptyState, Modal } from '@freeappstore/sdk/ui';
import { BellOff, Check, TrendingUp, AlertTriangle, Calendar } from 'lucide-react';
import { useSubTrackStore } from '@/app/store';
import { useDashboardMetrics } from '@/features/dashboard/hooks/useDashboardMetrics';

export interface NotificationsModalProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationsModal({ open, onClose }: NotificationsModalProps) {
  const { notifications } = useDashboardMetrics();
  const dismissNotification = useSubTrackStore((s) => s.dismissNotification);

  return (
    <Modal open={open} onClose={onClose} title="Alerts & Reminders" maxWidth={500}>
      {notifications.length === 0 ? (
        <EmptyState
          icon={<BellOff className="w-8 h-8 text-muted" aria-hidden="true" />}
          title="All caught up"
          message="No renewals, ending trials, or price changes need your attention right now."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-line bg-paper p-3"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {n.kind === 'price-change' ? (
                    <TrendingUp className="w-4 h-4 text-warning" aria-hidden="true" />
                  ) : n.kind === 'trial-ending' ? (
                    <AlertTriangle className="w-4 h-4 text-danger" aria-hidden="true" />
                  ) : (
                    <Calendar className="w-4 h-4 text-accent" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-sm text-ink-strong">{n.title}</span>
                    <Badge
                      variant={
                        n.severity === 'danger'
                          ? 'danger'
                          : n.severity === 'warning'
                            ? 'warning'
                            : 'accent'
                      }
                    >
                      {n.kind === 'price-change'
                        ? 'Price change'
                        : n.kind === 'trial-ending'
                          ? 'Trial'
                          : 'Renewal'}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted">{n.message}</p>
                </div>
              </div>

              <button
                type="button"
                aria-label={`Dismiss ${n.title}`}
                onClick={() => dismissNotification(n.id)}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-line bg-panel text-muted hover:text-ink cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
