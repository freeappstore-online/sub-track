import { Badge, ConfirmDialog, Modal } from '@freeappstore/sdk/ui';
import {
  CalendarPlus,
  Copy,
  Edit3,
  ExternalLink,
  PauseCircle,
  PlayCircle,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSubTrackStore } from '@/app/store';
import { buildSubscriptionIcs } from '@/features/reminders/lib/ics-export';
import { CategoryBadge } from '@/shared/components/CategoryBadge';
import { CurrencyAmount } from '@/shared/components/CurrencyAmount';
import { useAppToast } from '@/shared/hooks/useAppToast';
import { formatNotificationPrice } from '@/shared/lib/currency';
import { diffDaysISO, formatFriendlyDate, todayLocalISO } from '@/shared/lib/dates';
import type { Subscription } from '@/shared/types/models';

export interface SubscriptionDetailModalProps {
  subscription: Subscription | null;
  open: boolean;
  onClose: () => void;
  onEdit: (sub: Subscription) => void;
  onDuplicateDraft: (draft: Subscription) => void;
}

export function SubscriptionDetailModal({
  subscription,
  open,
  onClose,
  onEdit,
  onDuplicateDraft,
}: SubscriptionDetailModalProps) {
  const settings = useSubTrackStore((s) => s.settings);
  const reminderConfig = useSubTrackStore((s) => s.reminderConfig);
  const priceHistory = useSubTrackStore((s) => s.priceHistory);
  const upsertSubscription = useSubTrackStore((s) => s.upsertSubscription);
  const duplicateSubscription = useSubTrackStore((s) => s.duplicateSubscription);
  const convertTrialToPaid = useSubTrackStore((s) => s.convertTrialToPaid);
  const deleteSubscription = useSubTrackStore((s) => s.deleteSubscription);
  const toast = useAppToast();

  const [confirmDelete, setConfirmDelete] = useState(false);

  const history = useMemo(() => {
    if (!subscription) return [];
    return priceHistory
      .filter((h) => h.subscriptionId === subscription.id)
      .sort((a, b) => b.changedAt.localeCompare(a.changedAt));
  }, [priceHistory, subscription]);

  if (!subscription) return null;

  const today = todayLocalISO();
  const targetDate =
    subscription.isTrial && subscription.trialEndDate
      ? subscription.trialEndDate
      : subscription.nextRenewalDate;
  const daysUntil = diffDaysISO(today, targetDate);

  const handleTogglePause = async () => {
    const nextStatus = subscription.status === 'paused' ? 'active' : 'paused';
    await upsertSubscription({ ...subscription, status: nextStatus });
    toast.show(nextStatus === 'paused' ? 'Subscription paused' : 'Subscription resumed', {
      variant: 'success',
    });
  };

  const handleConvertTrial = async () => {
    await convertTrialToPaid(subscription.id);
    toast.show('Converted trial to paid billing', { variant: 'success' });
  };

  const handleDownloadIcs = () => {
    const ics = buildSubscriptionIcs(
      subscription,
      reminderConfig.defaultDaysBefore,
      reminderConfig.trialDaysBefore,
      settings.defaultCurrency,
      settings.fxRatesCache,
      settings.showUserShareOnly,
    );
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${subscription.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-reminder.ics`;
    a.click();
    URL.revokeObjectURL(url);
    toast.show('Calendar reminder downloaded', { variant: 'success' });
  };

  const handleDuplicate = () => {
    const cloned = duplicateSubscription(subscription.id);
    if (!cloned) return;
    onClose();
    onDuplicateDraft(cloned);
  };

  const handleDeleteConfirm = async () => {
    await deleteSubscription(subscription.id);
    setConfirmDelete(false);
    onClose();
    toast.show('Subscription deleted', { variant: 'success' });
  };

  return (
    <>
      <Modal open={open} onClose={onClose} title={subscription.name} maxWidth={520}>
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-line bg-paper-deep p-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <CategoryBadge category={subscription.category} />
                {subscription.isTrial && <Badge variant="warning">Free Trial</Badge>}
                <Badge
                  variant={
                    subscription.status === 'active'
                      ? 'success'
                      : subscription.status === 'paused'
                        ? 'warning'
                        : 'danger'
                  }
                >
                  {subscription.status}
                </Badge>
              </div>
              <p className="text-xs text-muted">
                {subscription.isTrial && subscription.trialEndDate
                  ? `Trial ends ${formatFriendlyDate(subscription.trialEndDate)}`
                  : `Next renewal ${formatFriendlyDate(subscription.nextRenewalDate)}`}{' '}
                ({daysUntil === 0 ? 'today' : daysUntil > 0 ? `in ${daysUntil}d` : `${Math.abs(daysUntil)}d ago`})
              </p>
            </div>

            <CurrencyAmount
              defaultPrice={subscription.defaultPrice}
              defaultCurrency={subscription.defaultCurrency}
              regularPrice={subscription.regularPrice}
              regularCurrency={subscription.regularCurrency}
              billingCycle={subscription.billingCycle}
              customInterval={subscription.customInterval}
              splitBetween={subscription.splitBetween}
              showUserShareOnly={settings.showUserShareOnly}
              size="lg"
            />
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-line bg-panel p-3">
              <dt className="text-xs text-muted">Start Date</dt>
              <dd className="mt-0.5 font-semibold text-ink">{formatFriendlyDate(subscription.startDate)}</dd>
            </div>
            <div className="rounded-xl border border-line bg-panel p-3">
              <dt className="text-xs text-muted">Payment Method</dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {subscription.paymentMethod || 'Not specified'}
              </dd>
            </div>
            <div className="rounded-xl border border-line bg-panel p-3">
              <dt className="text-xs text-muted">Split / Shared</dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {subscription.splitBetween > 1
                  ? `Split ${subscription.splitBetween} ways${
                      subscription.sharedWith?.length
                        ? ` (${subscription.sharedWith.join(', ')})`
                        : ''
                    }`
                  : 'Personal (100%)'}
              </dd>
            </div>
            <div className="rounded-xl border border-line bg-panel p-3">
              <dt className="text-xs text-muted">Reminder Lead</dt>
              <dd className="mt-0.5 font-semibold text-ink">
                {subscription.reminderEnabled
                  ? `${
                      subscription.reminderDaysBefore ??
                      (subscription.isTrial
                        ? reminderConfig.trialDaysBefore
                        : reminderConfig.defaultDaysBefore)
                    } days before`
                  : 'Off'}
              </dd>
            </div>
          </dl>

          {subscription.notes && (
            <div className="rounded-xl border border-line bg-panel p-3 text-sm text-ink">
              <div className="text-xs font-semibold text-muted mb-1">Notes</div>
              <p className="whitespace-pre-wrap">{subscription.notes}</p>
            </div>
          )}

          {subscription.cancelUrl && (
            <a
              href={subscription.cancelUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[44px] items-center justify-between rounded-xl border border-line bg-panel px-3 py-2 text-sm font-semibold text-accent hover:bg-accent-soft"
            >
              <span>Open Cancellation Page</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          )}

          {history.length > 0 && (
            <div className="rounded-xl border border-line bg-panel p-3">
              <h3 className="text-xs font-bold uppercase tracking-wide text-muted mb-2">
                Price History
              </h3>
              <ul className="space-y-1.5 text-xs">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2 text-ink">
                    <span>{formatFriendlyDate(h.changedAt.slice(0, 10))}</span>
                    <span className="tabular-nums">
                      {formatNotificationPrice(
                        h.previousDefaultPrice,
                        h.defaultCurrency,
                        h.previousRegularPrice,
                        h.regularCurrency,
                      )}{' '}
                      →{' '}
                      {formatNotificationPrice(
                        h.newDefaultPrice,
                        h.defaultCurrency,
                        h.newRegularPrice,
                        h.regularCurrency,
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(subscription);
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover cursor-pointer"
            >
              <Edit3 className="w-4 h-4" aria-hidden="true" />
              Edit
            </button>

            {subscription.isTrial && (
              <button
                type="button"
                onClick={handleConvertTrial}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
              >
                Convert to Paid
              </button>
            )}

            <button
              type="button"
              onClick={handleDuplicate}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
            >
              <Copy className="w-4 h-4" aria-hidden="true" />
              Duplicate
            </button>

            <button
              type="button"
              onClick={handleTogglePause}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
            >
              {subscription.status === 'paused' ? (
                <>
                  <PlayCircle className="w-4 h-4" aria-hidden="true" />
                  Resume
                </>
              ) : (
                <>
                  <PauseCircle className="w-4 h-4" aria-hidden="true" />
                  Pause
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadIcs}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-line bg-panel px-3 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
            >
              <CalendarPlus className="w-4 h-4" aria-hidden="true" />
              Add to Calendar
            </button>

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-danger bg-danger-soft px-3 py-2 text-sm font-semibold text-danger cursor-pointer ml-auto"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              Delete
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDelete}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setConfirmDelete(false)}
        title="Delete subscription?"
        message={`Remove ${subscription.name} and its price history from this device?`}
        confirmLabel="Delete"
        variant="danger"
      />
    </>
  );
}
