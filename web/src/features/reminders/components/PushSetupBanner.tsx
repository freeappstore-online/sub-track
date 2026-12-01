import { useAuth } from '@freeappstore/sdk/hooks';
import { Badge, Card } from '@freeappstore/sdk/ui';
import { Bell, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { fas } from '@/app/fas';
import { useSubTrackStore } from '@/app/store';
import { useAppToast } from '@/shared/hooks/useAppToast';
import {
  FAS_DAILY_PUSH_LIMIT,
  FAS_MAX_PUSH_REMINDERS,
} from '@/features/reminders/lib/push-scheduler';

export function PushSetupBanner() {
  const { user } = useAuth(fas);
  const reminderConfig = useSubTrackStore((s) => s.reminderConfig);
  const updateReminderConfig = useSubTrackStore((s) => s.updateReminderConfig);
  const reconcilePushReminders = useSubTrackStore((s) => s.reconcilePushReminders);
  const toast = useAppToast();
  const [busy, setBusy] = useState(false);

  const support = fas.push.isSupported();
  const permission = fas.push.permission();

  const handleEnablePush = async () => {
    setBusy(true);
    try {
      await fas.push.subscribe();
      await updateReminderConfig({ pushEnabled: true });
      await reconcilePushReminders();
      toast.show('Push reminders enabled', { variant: 'success' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to enable push notifications.';
      toast.show(msg, { variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleDisablePush = async () => {
    setBusy(true);
    try {
      await fas.push.unsubscribe();
      await updateReminderConfig({ pushEnabled: false, activeSchedules: [] });
      toast.show('Push notifications disabled on this device', { variant: 'info' });
    } catch {
      await updateReminderConfig({ pushEnabled: false });
    } finally {
      setBusy(false);
    }
  };

  const handleSyncNow = async () => {
    setBusy(true);
    try {
      const res = await reconcilePushReminders();
      toast.show(
        res.dropped > 0
          ? `Updated ${res.scheduled} upcoming reminders (${res.dropped} later dates queued)`
          : `Updated ${res.scheduled} upcoming reminders`,
        { variant: 'success' },
      );
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Failed to sync push reminders', {
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="rounded-[1.25rem] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-accent" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink-strong">Push Reminders</h2>
        </div>
        <Badge variant={reminderConfig.pushEnabled ? 'success' : 'default'}>
          {reminderConfig.activeSchedules.length}/{FAS_MAX_PUSH_REMINDERS} scheduled
        </Badge>
      </div>

      <p className="text-xs text-muted leading-relaxed">
        Lock-screen notifications stay private by never showing service names or prices. You can receive up to {FAS_DAILY_PUSH_LIMIT} notifications per day — renewals or ending trials on the same day are grouped into a single alert, and full details appear inside SubTrack and calendar exports.
      </p>

      {support.reason === 'requires-home-screen' ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning bg-warning-soft/40 p-3 text-xs text-ink">
          <Smartphone className="w-4 h-4 shrink-0 text-warning mt-0.5" aria-hidden="true" />
          <div>
            <strong>iPhone / iPad step required:</strong> Tap Safari&apos;s <strong>Share</strong> button and choose <strong>Add to Home Screen</strong>, then open SubTrack from your home screen to turn on notifications.
          </div>
        </div>
      ) : !support.supported ? (
        <p className="text-xs text-warning">
          Notifications aren&apos;t supported in this browser. You can still view alerts inside the app or add reminders to your calendar.
        </p>
      ) : !user ? (
        <p className="text-xs text-muted">
          Sign in via the Profile icon at the top to receive reminders across your devices.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {!reminderConfig.pushEnabled || permission !== 'granted' ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleEnablePush}
              className="min-h-[44px] rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
            >
              {busy ? 'Enabling…' : 'Enable Push Reminders'}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleSyncNow}
                className="min-h-[44px] rounded-xl border border-line bg-paper px-4 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
              >
                {busy ? 'Syncing…' : 'Sync Schedule Now'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDisablePush}
                className="min-h-[44px] rounded-xl border border-danger bg-danger-soft px-4 py-2 text-sm font-semibold text-danger cursor-pointer"
              >
                Turn Off
              </button>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
