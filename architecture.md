# SubTrack Architecture (`architecture.md`)

## 1. System Overview

SubTrack is a local-first Progressive Web App built as a pnpm workspace (`root + web/`) targeting FreeAppStore (`subtrack.freeappstore.online`).

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ @freeappstore/sdk/ui <Shell> (Header, NavBar, OfflineBanner, StatusBar) │
│   ├── "/"              -> DashboardScreen (eager)                       │
│   ├── "/subscriptions" -> SubscriptionsScreen (React.lazy)              │
│   ├── "/insights"      -> InsightsScreen (React.lazy)                   │
│   ├── "/settings"      -> SettingsScreen (React.lazy)                   │
│   └── "/profile"       -> SDK ProfilePage (GitHub/Google auth, About)   │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ State & Orchestration: Zustand (`web/src/app/store.ts`)                 │
│   ├── Pure Domain Engine (`shared/lib/*`, `renewal-calc`, `savings`)    │
│   ├── IndexedDB (`web/src/app/db.ts`)  <── Primary local persistence    │
│   ├── Optional KV Sync (`features/settings/lib/kv-sync.ts`)             │
│   └── Push Reconciler (`features/reminders/lib/push-scheduler.ts`)     │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
          ┌─────────────────────┴─────────────────────┐
          ▼                                           ▼
┌──────────────────────┐                   ┌──────────────────────────────┐
│ Browser Capabilities │                   │ FreeAppStore Platform SDK    │
│ - IndexedDB          │                   │ - fas.auth (GitHub/Google)   │
│ - Service Worker     │                   │ - fas.kv (<=48KB chunked)    │
│   (`web/src/sw.ts`)  │                   │ - fas.push (<=20/day, <=20)   │
│ - CSV / JSON / .ics  │                   │ - fas.proxy (Phase 2 deals)  │
└──────────────────────┘                   └──────────────────────────────┘
```

## 2. Feature-Sliced Directory Layout (`web/src/`)

- `app/` — App bootstrap and persistence (`fas.ts`, `db.ts`, `store.ts`).
- `shared/` — Cross-feature types (`models.ts`, `phase2.ts`), currency/FX data (`currencies.ts`), popular services catalog (`popular-services.ts`), pure math (`dates.ts`, `currency.ts`, `id.ts`), and display primitives (`CurrencyAmount.tsx`, `CategoryBadge.tsx`).
- `features/dashboard/` — `DashboardScreen`, `useDashboardMetrics`, `SpendSummaryCards`, `CategoryBreakdown`, `RenewalTimeline30d`, `TrialsEndingSoon`.
- `features/subscriptions/` — `SubscriptionsScreen`, `SubscriptionFilters`, `SubscriptionFormModal`, `SubscriptionDetailModal`, `ServiceAutocomplete`, `renewal-calc.ts`, `validation.ts`.
- `features/insights/` — `InsightsScreen`, `InsightCard`, `savings-rules.ts` (deterministic annual-switch, overlap, price-rise, and trial-safety rules).
- `features/reminders/` — `push-scheduler.ts` (`<= 20/day` & `<= 20` active slot coalescing + dual-currency in-app alerts), `ics-export.ts`, `PushSetupBanner.tsx`, `NotificationsModal.tsx`.
- `features/import-export/` — `ImportExportPanel.tsx`, `ImportPreviewModal.tsx`, `csv-codec.ts` (RFC-4180 + formula-injection guard), `json-codec.ts` (versioned backup + migration).
- `features/settings/` — `SettingsScreen.tsx`, `kv-sync.ts`.
- `features/phase2/` — Lazy-loaded/worker-isolated extension seams (`curated-plans.json`, `deal-lookup.ts`, `recurring-detector.ts`, `merchant-cleaner.worker.ts`, `explainer.ts`).

## 3. Data & Database Architecture

### IndexedDB Schema (`subtrack-db`, version `1`)
| Object Store | Key / Indexes | Contents |
|---|---|---|
| `subscriptions` | `keyPath: 'id'`; indexes `status`, `category`, `nextRenewalDate` | `Subscription` records (`regularPrice`, `regularCurrency`, `defaultPrice`, `defaultCurrency`, cycle, dates, split, reminder prefs) |
| `priceHistory` | `keyPath: 'id'`; index `subscriptionId` | Append-only `PriceHistoryEntry` records whenever price/currency changes or trial converts |
| `settings` | Key `'global'` | `Settings` (`defaultCurrency`, `showUserShareOnly`, `includeActiveTrialsInForecast`, `fxRatesCache`, `kvSyncEnabled`) |
| `reminders` | Key `'config'` | `ReminderConfig` (`defaultDaysBefore` = 5, `trialDaysBefore` = 3, `priceChangeAlertsEnabled`, `dailyCheckEnabled`, `quietHours`, `activeSchedules`) |
| `syncMeta` | Key `'meta'` | `SyncMeta` (`deletedIds` tombstones map, `lastRevision`) |

### Optional Cloud Sync Key Map (`fas.kv`)
| Key Pattern | Max Size | Purpose |
|---|---|---|
| `subtrack:meta` | ~0.5 KB | `schemaVersion`, chunk counts (`subChunkCount`, `histChunkCount`), `deletedIds` tombstones |
| `subtrack:settings` | ~1 KB | `Settings` + `ReminderConfig` |
| `subtrack:subs:0..N` | <= 48 KB | Chunked JSON array of `Subscription` records |
| `subtrack:hist:0..M` | <= 48 KB | Chunked JSON array of `PriceHistoryEntry` records |

## 4. UI & Styling Architecture (FreeAppStore ADR-001)

- **Shell Contract**: `App.tsx` wraps routes inside `<Shell>` with 4 primary `NAV` items (`Dashboard`, `Subscriptions`, `Insights`, `Settings`). Account login, theme/text-size management, and the FreeAppStore app listing link live on the built-in `/profile` route (`ProfilePage`).
- **Design Tokens**: `web/src/index.css` declares `:root` and `:root[data-theme='dark']` tokens (`--paper`, `--ink`, `--panel`, `--popover`, `--accent`, `--line`, `--warning`, `--danger`, `--success`), maps them via `@theme inline`, imports Tailwind v4, and includes `@source "../../node_modules/@freeappstore/sdk/dist/ui"` so SDK component classes compile reliably.
- **Typography**: `Manrope` (UI/body) + `Fraunces` (display headings/totals) loaded from Google Fonts and cached `CacheFirst` in `web/src/sw.ts`.

## 5. PWA & Notification Lifecycle

1. `web/vite.config.ts` compiles `web/src/sw.ts` using `vite-plugin-pwa` (`strategies: 'injectManifest'`).
2. `web/src/main.tsx` initializes `startPwa({ swUrl: '/sw.js', offlineFeatures: [...] })` in production builds, wiring `Shell`'s `StatusBar` and `ProfilePage` install prompt.
3. `web/src/sw.ts` precaches static assets, caches Google Fonts, and calls `registerFasPushHandler` with generic privacy-safe text.
4. `NotificationsModal` and `.ics` exports format rich local alerts containing both converted default currency and original currency in braces: e.g., `A$23.08 (15.00 USD)`.
