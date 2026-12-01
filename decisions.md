# SubTrack — Architectural & Product Decisions (`decisions.md`)

## 1. Connected App with Local-First Runtime (`requireAuth={false}`)
- **Decision**: Provision SubTrack as a FreeAppStore `connected` app (`fas.json`), initialized with `initApp({ appId: 'subtrack' })`, while passing `requireAuth={false}` to `<Shell>`.
- **Rationale**:
  - v1 requires `fas.push` Web Push reminders and optional `fas.kv` sync, and Phase 2 uses `fas.proxy`. All three require a `connected` app registration.
  - Setting `requireAuth={false}` preserves SubTrack's privacy-first promise: anyone can open the app immediately offline, add subscriptions, calculate savings, and export backups with zero sign-in wall. Signing in via `/profile` (`ProfilePage`) is strictly opt-in.

## 2. IndexedDB Primary Store + Chunked `fas.kv` Optional Sync
- **Decision**: Store all subscriptions, price history, settings, reminder config, and deletion tombstones in browser **IndexedDB** (`subtrack-db`), and only sync to `fas.kv` when the user is signed in and triggers/enables sync.
- **Rationale**:
  - `fas.kv` enforces **1 MB/user, 100 keys max, 64 KB/value**. Writing one KV key per subscription would exhaust the 100-key limit at 100 items.
  - Chunking `subscriptions` and `priceHistory` arrays into UTF-8 payloads capped at **48 KB/key** (`subtrack:subs:0..N`, `subtrack:hist:0..M`) leaves generous headroom under both the 64 KB value cap and 100-key limit while allowing unlimited local growth in IndexedDB.
  - Using `updatedAt` timestamps plus `deletedIds` tombstones (pruned after 90 days) enables deterministic last-write-wins merges across devices.

## 3. Dual-Currency Data Model (`regularPrice`/`regularCurrency` + `defaultPrice`/`defaultCurrency`)
- **Decision**: Model `Currency` as an explicit union (`'AUD' | 'USD' | 'GBP' | 'EUR' | 'NZD' | 'CAD' | 'JPY' | 'SGD' | 'INR' | 'CHF'`) and store both `regularPrice` + `regularCurrency` (the original bill) and `defaultPrice` + `defaultCurrency` (converted to the user's preferred currency, AUD by default).
- **Rationale**:
  - Everyday Australian consumers frequently pay for software/SaaS in USD (`Figma`, `ChatGPT`, `Claude`) alongside AUD bills.
  - Storing both pairs lets cards, timelines, and notifications display the normalised default-currency figure alongside the exact original billing price in braces—e.g. `A$23.08 (15.00 USD)`—without losing the true billed amount when FX rates fluctuate.
  - FX conversion uses a bundled AUD-base rate table offline and supports key-free live refresh via `open.er-api.com`.

## 4. Privacy-Safe Push vs Rich Local Notifications
- **Decision**: Use `fas.push` with generic lock-screen text via `@freeappstore/sdk/push-sw` (`registerFasPushHandler`), while displaying full dual-currency notifications (`A$23.08 (15.00 USD)`) inside the app's `NotificationsModal` and `.ics` calendar exports.
- **Rationale**:
  - Per FreeAppStore platform architecture, `fas.push` sends **zero payload** over Web Push so no personal spending data passes through third-party push relays.
  - Putting generic text in `web/src/sw.ts` protects lock-screen privacy while in-app alerts and `.ics` events surface exact default and original currency prices for renewals (3–5 days lead), trials ending (3–5 days lead), and recent price changes.

## 5. Coalesced Top-20 `fas.push` Scheduler (<= 20/day & <= 20 Active Slots)
- **Decision**: Coalesce multiple subscriptions due on the same calendar date into a single `day-YYYY-MM-DD` schedule key, optionally reserving 1 slot for `daily-check`, and reconcile only the nearest **20** upcoming trigger dates via `fas.push` while enforcing the **20 push notifications per user per day per app** ceiling (`FAS_DAILY_PUSH_LIMIT`).
- **Rationale**:
  - The platform allows up to **20 push notifications per user per day for a single app** (and `fas.push` caps active stored reminders at **20**). Scheduling one notification per subscription could hit the 20/day ceiling on busy billing days (e.g. the 1st of the month) and exceed 20 active slots.
  - Coalescing by date keeps deliveries to at most **2 pushes/day** (1 grouped alert + 1 optional daily check-in) even for 100+ subscriptions, maintains a rolling 20-date horizon, and warns iOS Safari users when `requires-home-screen` applies.

## 6. Timezone-Naive `YYYY-MM-DD` Calendar Dates & Anchored Stepping
- **Decision**: Store `startDate`, `nextRenewalDate`, and `trialEndDate` as `YYYY-MM-DD` strings and perform pure integer/UTC-noon calendar arithmetic in `web/src/shared/lib/dates.ts`.
- **Rationale**:
  - `new Date('2026-12-01')` parses as UTC midnight and shifts backwards by a day in negative time zones or jumps forward across DST/AEST boundaries.
  - Stepping from `startDate`'s original day-of-month (`anchorDay`) prevents permanent drift on month-end dates (`Jan 31 -> Feb 28/29 -> Mar 31`) and leap years (`Feb 29 -> Feb 28 -> Feb 29`).

## 7. Lightweight Native UI & Route-Level Code Splitting (< 300 KB Gzipped)
- **Decision**: Use `@freeappstore/sdk/ui` components + Tailwind 4 + `ProgressBar` for category breakdowns instead of adding Recharts/d3, lazy-load secondary screens (`Subscriptions`, `Insights`, `Settings`), and isolate Phase 2 AI/deals modules behind `import()` and Web Workers.
- **Rationale**:
  - FreeAppStore compliance enforces a strict **300 KB gzipped** cap on initial-load JS. Avoiding heavy charting libraries and isolating Transformers.js/WebLLM in `features/phase2/` guarantees fast mobile loads and compliance.

## 8. Zero-Page-Scroll Mobile Shell (`100dvh`)
- **Decision**: Lock `html`, `body`, and `#root` to `100dvh` with `overflow: hidden`, and allow `.fas-main` inside `Shell` to scroll vertically (`min-height: 0; overflow-y: auto`).
- **Rationale**:
  - Satisfies `fas screencheck` across `320×568` portrait and `568×320` landscape viewports with zero document scroll while keeping `Shell`'s header and `StatusBar` anchored.
