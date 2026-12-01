import { useAuth } from '@freeappstore/sdk/hooks';
import { ErrorBoundary, type NavItem, Shell, Spinner } from '@freeappstore/sdk/ui';
import { Bell, LayoutDashboard, Lightbulb, ListChecks, Settings as SettingsIcon } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { fas } from '@/app/fas';
import { useSubTrackStore } from '@/app/store';
import { DashboardScreen } from '@/features/dashboard/DashboardScreen';
import { useDashboardMetrics } from '@/features/dashboard/hooks/useDashboardMetrics';
import { NotificationsModal } from '@/features/reminders/components/NotificationsModal';
import { TOAST_DURATION_MS, useAppToast } from '@/shared/hooks/useAppToast';

const SubscriptionsScreen = lazy(() =>
  import('@/features/subscriptions/SubscriptionsScreen').then((m) => ({
    default: m.SubscriptionsScreen,
  })),
);
const InsightsScreen = lazy(() =>
  import('@/features/insights/InsightsScreen').then((m) => ({
    default: m.InsightsScreen,
  })),
);
const SettingsScreen = lazy(() =>
  import('@/features/settings/SettingsScreen').then((m) => ({
    default: m.SettingsScreen,
  })),
);

const NAV: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/',
    icon: <LayoutDashboard className="w-4 h-4" aria-hidden="true" />,
    title: 'SubTrack — Subscription Tracker',
  },
  {
    label: 'Subscriptions',
    href: '/subscriptions',
    icon: <ListChecks className="w-4 h-4" aria-hidden="true" />,
    title: 'Subscriptions — SubTrack',
  },
  {
    label: 'Insights',
    href: '/insights',
    icon: <Lightbulb className="w-4 h-4" aria-hidden="true" />,
    title: 'Savings Insights — SubTrack',
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: <SettingsIcon className="w-4 h-4" aria-hidden="true" />,
    title: 'Settings — SubTrack',
  },
];

function extractPathname(href: string): string {
  try {
    return new URL(href, window.location.origin).pathname;
  } catch {
    return '/';
  }
}

function StartupToast() {
  const { user, loading } = useAuth(fas);
  const toast = useAppToast();
  const shownRef = useRef(false);

  useEffect(() => {
    if (loading || shownRef.current) return;
    shownRef.current = true;
    if (!user) {
      toast.show(
        'Sign in via Profile to get more insights, cloud backup, and reminders.',
        { variant: 'info', duration: TOAST_DURATION_MS },
      );
    }
  }, [loading, user, toast]);

  return null;
}

export default function App() {
  const [path, setPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/',
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const hydrated = useSubTrackStore((s) => s.hydrated);
  const hydrate = useSubTrackStore((s) => s.hydrate);
  const { notifications } = useDashboardMetrics();

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (href: string) => {
    window.history.pushState(null, '', href);
    setPath(extractPathname(href));
  };

  const renderScreen = () => {
    if (!hydrated) {
      return (
        <div className="flex flex-1 items-center justify-center p-12">
          <Spinner size={28} />
        </div>
      );
    }

    switch (path) {
      case '/subscriptions':
        return <SubscriptionsScreen />;
      case '/insights':
        return <InsightsScreen />;
      case '/settings':
        return <SettingsScreen />;
      default:
        return <DashboardScreen onOpenNotifications={() => setNotificationsOpen(true)} />;
    }
  };

  return (
    <ErrorBoundary>
      <Shell
        app={fas}
        appName="SubTrack"
        nav={NAV}
        onNavigate={navigate}
        requireAuth={false}
        showThemeToggle={true}
        about="SubTrack helps you keep track of recurring subscriptions, see your monthly and yearly costs, and avoid surprise charges. Everything stays private on your device by default, with optional backup and reminders if you sign in."
        headerActions={
          <button
            type="button"
            onClick={() => setNotificationsOpen(true)}
            aria-label={
              notifications.length > 0
                ? `Open notifications (${notifications.length} alerts)`
                : 'Open notifications'
            }
            className="relative inline-flex h-[44px] w-[44px] items-center justify-center rounded-full border border-line bg-panel text-ink hover:bg-paper-deep cursor-pointer"
          >
            <Bell className="w-5 h-5" aria-hidden="true" />
            {notifications.length > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-warning px-1 text-[0.65rem] font-extrabold text-white tabular-nums">
                {notifications.length > 9 ? '9+' : notifications.length}
              </span>
            )}
          </button>
        }
      >
        <Suspense
          fallback={
            <div className="flex flex-1 items-center justify-center p-12">
              <Spinner size={28} />
            </div>
          }
        >
          {renderScreen()}
        </Suspense>

        <StartupToast />

        <NotificationsModal
          open={notificationsOpen}
          onClose={() => setNotificationsOpen(false)}
        />
      </Shell>
    </ErrorBoundary>
  );
}
