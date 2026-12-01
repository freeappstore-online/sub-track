import { useMemo } from 'react';
import { useSubTrackStore } from '@/app/store';
import { buildAppNotifications } from '@/features/reminders/lib/push-scheduler';
import {
  getTrialsEndingSoon,
  getUpcomingRenewals,
} from '@/features/subscriptions/utils/renewal-calc';
import { computeDashboardMetrics } from '@/shared/lib/currency';
import { todayLocalISO } from '@/shared/lib/dates';

export function useDashboardMetrics() {
  const subscriptions = useSubTrackStore((s) => s.subscriptions);
  const priceHistory = useSubTrackStore((s) => s.priceHistory);
  const settings = useSubTrackStore((s) => s.settings);
  const reminderConfig = useSubTrackStore((s) => s.reminderConfig);
  const dismissedIds = useSubTrackStore((s) => s.dismissedNotificationIds);

  return useMemo(() => {
    const today = todayLocalISO();
    const metrics = computeDashboardMetrics(
      subscriptions,
      settings.defaultCurrency,
      settings.fxRatesCache,
      settings.showUserShareOnly,
      settings.includeActiveTrialsInForecast,
    );
    const upcoming30d = getUpcomingRenewals(subscriptions, 30, today);
    const trialsEndingSoon = getTrialsEndingSoon(subscriptions, 14, today);
    const notifications = buildAppNotifications(
      subscriptions,
      priceHistory,
      reminderConfig,
      settings.defaultCurrency,
      settings.fxRatesCache,
      settings.showUserShareOnly,
      today,
    ).filter((n) => !dismissedIds.includes(n.id));

    return {
      metrics,
      upcoming30d,
      trialsEndingSoon,
      notifications,
      today,
    };
  }, [subscriptions, priceHistory, settings, reminderConfig, dismissedIds]);
}
