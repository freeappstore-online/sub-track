import { useAuth } from '@freeappstore/sdk/hooks';
import {
  Badge,
  Card,
  ConfirmDialog,
  PageHeader,
  Spinner,
  TextSizeToggle,
  ThemeToggle,
} from '@freeappstore/sdk/ui';
import { Cloud, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { fas } from '@/app/fas';
import { useSubTrackStore } from '@/app/store';
import { ImportExportPanel } from '@/features/import-export/ImportExportPanel';
import { PushSetupBanner } from '@/features/reminders/components/PushSetupBanner';
import { CURRENCY_LIST } from '@/shared/data/currencies';
import { useAppToast } from '@/shared/hooks/useAppToast';
import type { Currency } from '@/shared/types/models';

export function SettingsScreen() {
  const { user } = useAuth(fas);
  const settings = useSubTrackStore((s) => s.settings);
  const reminderConfig = useSubTrackStore((s) => s.reminderConfig);
  const syncing = useSubTrackStore((s) => s.syncing);
  const updateSettings = useSubTrackStore((s) => s.updateSettings);
  const updateReminderConfig = useSubTrackStore((s) => s.updateReminderConfig);
  const refreshFxRates = useSubTrackStore((s) => s.refreshFxRates);
  const syncNow = useSubTrackStore((s) => s.syncNow);
  const clearAllData = useSubTrackStore((s) => s.clearAllData);
  const toast = useAppToast();

  const [refreshingFx, setRefreshingFx] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleRefreshFx = async () => {
    setRefreshingFx(true);
    try {
      await refreshFxRates();
      toast.show('FX rates updated', { variant: 'success' });
    } catch {
      toast.show('Offline or rate service unavailable — using cached rates', {
        variant: 'info',
      });
    } finally {
      setRefreshingFx(false);
    }
  };

  const handleSyncNow = async () => {
    try {
      await syncNow();
      toast.show('Cloud backup synced', { variant: 'success' });
    } catch (err) {
      toast.show(err instanceof Error ? err.message : 'Sync failed', { variant: 'error' });
    }
  };

  const handleClear = async () => {
    await clearAllData();
    setConfirmClear(false);
    toast.show('All local SubTrack data cleared', { variant: 'success' });
  };

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-4 space-y-4">
      <PageHeader
        title="Settings"
        description="Currency, reminder lead times, appearance, and private backups."
      />

      <Card className="rounded-[1.25rem] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-ink-strong">Currency &amp; Calculations</h2>
          <Badge variant="default">
            Rates: {settings.fxRatesCache.source === 'live' ? 'Live' : 'Offline'} ({settings.fxRatesCache.updatedAt})
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="set-currency" className="block text-xs font-semibold text-ink mb-1">
              Default Currency
            </label>
            <select
              id="set-currency"
              value={settings.defaultCurrency}
              onChange={(e) => void updateSettings({ defaultCurrency: e.target.value as Currency })}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none"
            >
              {CURRENCY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} — {c.name} ({c.symbol.trim()})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="button"
              disabled={refreshingFx}
              onClick={handleRefreshFx}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 py-2 text-sm font-semibold text-ink hover:bg-paper-deep cursor-pointer"
            >
              {refreshingFx ? (
                <Spinner size={16} />
              ) : (
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Refresh FX Rates</span>
            </button>
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
          <div>
            <div className="text-sm font-semibold text-ink">Show your split share only</div>
            <div className="text-xs text-muted">
              Show only your portion of shared bills in totals and cards.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.showUserShareOnly}
            onChange={(e) => void updateSettings({ showUserShareOnly: e.target.checked })}
            className="h-5 w-5 accent-accent"
          />
        </label>

        <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
          <div>
            <div className="text-sm font-semibold text-ink">Include active trials in projections</div>
            <div className="text-xs text-muted">
              Count upcoming post-trial charges in monthly &amp; yearly totals.
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.includeActiveTrialsInForecast}
            onChange={(e) =>
              void updateSettings({ includeActiveTrialsInForecast: e.target.checked })
            }
            className="h-5 w-5 accent-accent"
          />
        </label>
      </Card>

      <Card className="rounded-[1.25rem] space-y-4">
        <h2 className="text-base font-bold text-ink-strong">Reminder Defaults</h2>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="rem-default-days" className="block text-xs font-semibold text-ink mb-1">
              Renewal lead days
            </label>
            <input
              id="rem-default-days"
              type="number"
              min="0"
              max="30"
              value={reminderConfig.defaultDaysBefore}
              onChange={(e) =>
                void updateReminderConfig({
                  defaultDaysBefore: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                })
              }
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rem-trial-days" className="block text-xs font-semibold text-ink mb-1">
              Trial-ending lead days
            </label>
            <input
              id="rem-trial-days"
              type="number"
              min="0"
              max="30"
              value={reminderConfig.trialDaysBefore}
              onChange={(e) =>
                void updateReminderConfig({
                  trialDaysBefore: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                })
              }
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink tabular-nums"
            />
          </div>

          <div>
            <label htmlFor="rem-time" className="block text-xs font-semibold text-ink mb-1">
              Preferred alert time
            </label>
            <input
              id="rem-time"
              type="time"
              value={reminderConfig.dailyCheckTime}
              onChange={(e) => void updateReminderConfig({ dailyCheckTime: e.target.value })}
              className="w-full min-h-[44px] rounded-xl border border-line bg-paper px-3 py-2 text-sm text-ink"
            />
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
          <div>
            <div className="text-sm font-semibold text-ink">Price-change alerts</div>
            <div className="text-xs text-muted">
              Show notifications when a subscription&apos;s price changes.
            </div>
          </div>
          <input
            type="checkbox"
            checked={reminderConfig.priceChangeAlertsEnabled}
            onChange={(e) =>
              void updateReminderConfig({ priceChangeAlertsEnabled: e.target.checked })
            }
            className="h-5 w-5 accent-accent"
          />
        </label>

        <label className="flex items-center justify-between gap-3 cursor-pointer min-h-[44px]">
          <div>
            <div className="text-sm font-semibold text-ink">Daily check-in slot</div>
            <div className="text-xs text-muted">
              Sends a daily check-in reminder at {reminderConfig.dailyCheckTime} (counts toward your 20 daily notifications).
            </div>
          </div>
          <input
            type="checkbox"
            checked={reminderConfig.dailyCheckEnabled}
            onChange={(e) => void updateReminderConfig({ dailyCheckEnabled: e.target.checked })}
            className="h-5 w-5 accent-accent"
          />
        </label>
      </Card>

      <PushSetupBanner />

      <Card className="rounded-[1.25rem] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2 className="text-base font-bold text-ink-strong">Cloud Backup</h2>
          </div>
          <Badge variant={user ? 'accent' : 'default'}>
            {user ? `Signed in: ${user.login}` : 'On this device only'}
          </Badge>
        </div>

        <p className="text-xs text-muted">
          Your subscriptions always stay saved on this device first. Sign in from your Profile if you also want to back them up and sync across your devices.
        </p>

        {user && (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={syncing}
              onClick={handleSyncNow}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-bold text-white hover:bg-accent-hover disabled:opacity-60 cursor-pointer"
            >
              {syncing ? <Spinner size={16} color="#ffffff" /> : <Cloud className="w-4 h-4" aria-hidden="true" />}
              <span>{syncing ? 'Syncing…' : 'Sync Now'}</span>
            </button>
            {settings.lastSyncedAt && (
              <span className="text-xs text-muted">
                Last synced: {new Date(settings.lastSyncedAt).toLocaleString()}
              </span>
            )}
          </div>
        )}
      </Card>

      <ImportExportPanel />

      <Card className="rounded-[1.25rem] space-y-3">
        <h2 className="text-base font-bold text-ink-strong">Display &amp; Accessibility</h2>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted">Theme</span>
            <ThemeToggle />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted">Text size</span>
            <TextSizeToggle />
          </div>
        </div>
      </Card>

      <Card className="rounded-[1.25rem] border-danger/50">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-danger">Erase Local Data</h2>
            <p className="text-xs text-muted">
              Remove all subscriptions, history, and settings stored in this browser.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-danger bg-danger-soft px-4 py-2 text-sm font-semibold text-danger cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            Clear All
          </button>
        </div>
      </Card>

      <ConfirmDialog
        open={confirmClear}
        onConfirm={handleClear}
        onCancel={() => setConfirmClear(false)}
        title="Erase all local data?"
        message="This permanently removes your saved subscriptions, price history, and settings from this device."
        confirmLabel="Erase All"
        variant="danger"
      />
    </div>
  );
}
