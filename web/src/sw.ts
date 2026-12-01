/// <reference lib="webworker" />
import { registerFasPushHandler } from '@freeappstore/sdk/push-sw';
import { CacheableResponsePlugin } from 'workbox-cacheable-response';
import { ExpirationPlugin } from 'workbox-expiration';
import { cleanupOutdatedCaches, precacheAndRoute } from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst, NetworkFirst } from 'workbox-strategies';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST || []);

// Offline SPA fallback while letting API routes pass through
const navHandler = new NetworkFirst({
  cacheName: 'subtrack-pages-v1',
  networkTimeoutSeconds: 3,
});
registerRoute(
  new NavigationRoute(navHandler, {
    denylist: [/^\/api(?:\/|$)/, /^\/v1(?:\/|$)/],
  }),
);

// Google Fonts caching per FreeAppStore offline guidelines
registerRoute(
  /^https:\/\/fonts\.googleapis\.com\//i,
  new CacheFirst({
    cacheName: 'fas-font-styles-v1',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 15, maxAgeSeconds: 7 * 24 * 60 * 60 }),
    ],
  }),
);

registerRoute(
  /^https:\/\/fonts\.gstatic\.com\//i,
  new CacheFirst({
    cacheName: 'fas-font-files-v1',
    plugins: [
      new CacheableResponsePlugin({ statuses: [0, 200] }),
      new ExpirationPlugin({ maxEntries: 25, maxAgeSeconds: 365 * 24 * 60 * 60 }),
    ],
  }),
);

// Generic privacy-safe Web Push handler (fas.push carries no payload)
registerFasPushHandler({
  title: 'SubTrack Reminder',
  body: 'You have an upcoming subscription renewal, price alert, or ending trial. Open SubTrack to review.',
  icon: '/pwa-192x192.png',
  tag: 'subtrack-reminder',
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});
