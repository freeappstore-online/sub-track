# SubTrack

**A privacy-first recurring subscription tracker built as an offline-capable Progressive Web App (PWA) for [FreeAppStore](https://freeappstore.online).**

SubTrack helps everyday consumers see everything they pay for on a recurring basis, understand their true monthly and yearly commitment across currencies, catch free trials and price rises early, and spot practical ways to cut unnecessary spend—with **all data staying on your device by default**.

- **App ID:** `sub-track`
- **Live URL:** `https://sub-track.freeappstore.online`
- **License:** MIT

---

## Table of Contents

- [Why SubTrack?](#why-subtrack)
- [Core Features (v1)](#core-features-v1)
- [How SubTrack Helps You Save Money](#how-subtrack-helps-you-save-money)
- [Privacy & Data Architecture](#privacy--data-architecture)
- [Phase 2 Architecture (Planned Extension Seams)](#phase-2-architecture-planned-extension-seams)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Testing, Linting & Building](#testing-linting--building)
- [Deployment](#deployment)

---

## Why SubTrack?

Recurring charges quietly add up across streaming platforms, SaaS tools, fitness memberships, cloud storage, news, and insurance. Many apps require linking bank credentials or creating an account before you can even see your totals.

SubTrack takes a different approach:
- **Zero sign-in wall:** Open the app and start tracking immediately—even offline.
- **Built for real-world multi-currency billing:** Defaults to Australian Dollars (`AUD`) while seamlessly tracking services billed in foreign currencies (e.g., `USD` software tools alongside `AUD` local bills).
- **Split-cost aware:** Track shared family/household plans and toggle between total bill cost and **your personal share**.

---

## Core Features (v1)

### 1. Dashboard & Spending Overview
- **Normalised Monthly & Yearly Spend:** Automatically normalises weekly, fortnightly, monthly, quarterly, yearly, and custom billing intervals into clear monthly and annual totals.
- **Multi-Currency Display:** Displays amounts converted into your default currency alongside the exact original billed currency (e.g., `A$23.08 (15.00 USD)`).
- **Category Breakdown:** Visual breakdown of spend across 8 categories (`streaming`, `music`, `software`, `news`, `fitness`, `utilities`, `insurance`, `other`).
- **30-Day Renewal Timeline:** Chronological view of upcoming charges over the next 30 days.
- **Trials Ending Soon:** Dedicated highlight section for active free trials approaching their conversion date.
- **Optional Sign-In Banner:** Prompts signed-out users that signing in unlocks cloud backup, cross-device sync, and Web Push reminders without blocking offline usage.

### 2. Full Subscription Management
- **Quick-Add Service Suggestions:** Autocomplete suggestions from a bundled catalog of popular global and Australian services (with pre-filled categories, cycles, and overlap groups).
- **Rich Subscription Form:**
  - Service name, category, status (`active`, `paused`, `cancelled`)
  - Regular price & billing currency (`AUD`, `USD`, `GBP`, `EUR`, `NZD`, `CAD`, `JPY`, `SGD`, `INR`, `CHF`) with automatic conversion snapshot (`defaultPrice` / `defaultCurrency`)
  - Billing cycles: `weekly`, `fortnightly`, `monthly`, `quarterly`, `yearly`, or `custom` (`every N days/weeks/months/years`)
  - Start date & auto-calculated next renewal date (with manual override support)
  - Free trial toggle & trial end date
  - Payment method label (e.g., `"CBA Visa"` — **never** full card numbers)
  - Shared/split cost calculator (`splitBetween` count & optional `sharedWith` names)
  - Cancellation link, notes, and custom reminder lead days
  - One-click **Duplicate** action for fast entry of similar plans
- **Search, Filter & Sort:** Filter subscriptions by search query, category, and status, and sort by normalised price or next renewal date.

### 3. Reminders, Alerts & Calendar Export
- **In-App Notification Center:** Surfaces upcoming renewals (default 5 days ahead), trials ending soon (default 3 days ahead), and recent price changes (last 14 days), showing both your default currency and original currency in braces.
- **Privacy-Safe Web Push Reminders:** Opt-in push notifications via `@freeappstore/sdk` (`fas.push`). Lock-screen pushes use **generic text with zero financial payload**, keeping your spending private from third-party push relays. Smart date coalescing stays safely within the platform's **20 active scheduled reminders / 20 pushes per user per day** limit.
- **`.ics` Calendar Export:** Download standard iCalendar (`.ics`) reminder events with custom `VALARM` triggers and cancellation links to import into Apple Calendar, Google Calendar, or Outlook.

### 4. Portable Import & Export
- **CSV Export & Import:** RFC-4180 compliant CSV export/import with spreadsheet formula-injection protection and UTF-8 BOM support for Excel/Numbers.
- **JSON Backup & Restore:** Versioned full-snapshot export/import (subscriptions, price history, settings, reminder preferences) with interactive preview before applying changes.

### 5. Settings & Personalisation
- Default display currency (`AUD` default) with bundled offline FX rates + optional key-free live rate refresh (`open.er-api.com`)
- Toggle **Show my share only** (divide split subscriptions automatically across dashboard, insights, and reminders)
- Toggle **Include active trials in spend forecast**
- Customise default renewal lead days, trial lead days, price-change alerts, daily check time, and quiet hours
- Light/dark theme and text-size controls via FreeAppStore Shell & Profile
- Optional opt-in cloud backup & cross-device sync via `fas.kv`

---

## How SubTrack Helps You Save Money

SubTrack includes a **deterministic, rule-based Savings Insights engine** (`web/src/features/insights/lib/savings-rules.ts`) calculated entirely on-device—no AI guesswork or arithmetic errors:

1. **Price-Rise Detection:**
   Every time a subscription's price changes or a trial converts, SubTrack logs an entry in an append-only `priceHistory` store. When a service creeps up in price, Insights flags the percentage hike, before/after price in both currencies, and the extra annual impact so you can downgrade, negotiate, or cancel.
2. **Annual vs. Monthly Billing Savings:**
   Identifies recurring `monthly`, `weekly`, and `fortnightly` non-trial subscriptions and estimates how much you could save per year (~16% benchmark / ~2 months free) by switching regularly used services to annual plans.
3. **Duplicate & Overlapping Services Detection:**
   Groups active subscriptions by specific overlap groups (e.g., multiple video streaming or cloud storage services) and categories, highlighting overlapping plans and estimating the annual savings from rotating or dropping the least-used service.
4. **Trial Cancellation Safety Net:**
   Flags active free trials that have no cancellation link or notes saved, showing what the trial will cost per year once it converts so you don't get caught hunting for a cancel button at the last minute.

---

## Privacy & Data Architecture

- **Local-First Storage:** IndexedDB (`subtrack-db`) is the primary source of truth for subscriptions, price history, settings, reminder config, and deletion tombstones.
- **Zero Forced Accounts:** All core tracking, savings calculations, FX conversion, `.ics` exports, and CSV/JSON backups work completely offline without signing in.
- **Opt-In Cloud Sync (`fas.kv`):** When signed in and enabled, data is chunked into `<= 48 KB` payloads with `updatedAt` timestamps and 90-day deletion tombstones to respect platform KV quotas cleanly while merging across devices.
- **Zero-Payload Push:** Web Push triggers contain no subscription names, prices, or card labels—details are only rendered locally inside the app.

---

## Phase 2 Architecture (Planned Extension Seams)

Extension seams are isolated under `web/src/features/phase2/` for lazy loading so initial bundle size remains lightweight:
- **Bank Statement Import (`recurring-detector.ts` + `merchant-cleaner.worker.ts`):** Paste CSV or statement text; deterministic code detects recurring cadence/amounts, while an optional in-browser model cleans messy merchant strings for user confirmation.
- **Local "Ask" Explainer (`explainer.ts`):** Explains already-calculated totals and insights in plain language—arithmetic always remains 100% deterministic in TypeScript.
- **Curated Deal Suggestions (`curated-plans.json` + `deal-lookup.ts`):** Bundled plan catalog with optional lookup via `fas.proxy` that only ever queries a service name, never your personal spending.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8
- **Styling:** Tailwind CSS v4 + FreeAppStore design tokens (`Manrope` & `Fraunces` typography)
- **Platform SDK:** `@freeappstore/sdk` (`Shell`, `ProfilePage`, `useAuth`, `useToast`, `fas.kv`, `fas.push`, `startPwa`)
- **State & Storage:** Zustand 5 + Browser IndexedDB
- **PWA & Offline:** `vite-plugin-pwa` (`injectManifest`) + Workbox custom Service Worker (`web/src/sw.ts`)
- **Testing:** Vitest

---

## Project Structure

```text
.
├── fas.json                         # FreeAppStore app manifest (appId: "sub-track")
├── package.json                     # Workspace scripts (dev, build, lint, test)
├── architecture.md                  # System & data architecture reference
├── decisions.md                     # Architectural decision records
├── implementation.md                # Implementation guide
├── .github/workflows/
│   ├── deploy.yml                   # R2 deployment workflow (app_id: sub-track)
│   └── compliance.yml               # Platform compliance checks
└── web/
    ├── package.json
    ├── vite.config.ts               # Vite + PWA + Vitest config
    ├── tsconfig.json
    ├── tsconfig.worker.json         # Dedicated WebWorker / Service Worker TS config
    └── src/
        ├── App.tsx                  # Shell, routing, notifications modal & startup toast
        ├── main.tsx                 # App mount & PWA bootstrap
        ├── sw.ts                    # Workbox precaching & privacy-safe push handler
        ├── index.css                # Theme tokens & Tailwind v4 setup
        ├── app/
        │   ├── fas.ts               # initApp({ appId: 'sub-track' })
        │   ├── db.ts                # IndexedDB persistence layer
        │   └── store.ts             # Zustand state & sync actions
        ├── shared/
        │   ├── types/               # Subscription, Currency, Settings, Phase 2 interfaces
        │   ├── data/                # Curated service catalog & bundled FX rates
        │   ├── lib/                 # Currency conversion, date math, ID helpers
        │   ├── hooks/               # useAppToast (3s default duration)
        │   └── components/          # CurrencyAmount, CategoryBadge
        └── features/
            ├── dashboard/           # Totals, category breakdown, 30-day timeline, trials
            ├── subscriptions/       # CRUD modals, filters, autocomplete, renewal calc
            ├── insights/            # Rule-based savings engine & insight cards
            ├── reminders/           # Push scheduler (<=20/day), notifications modal, .ics export
            ├── import-export/       # CSV & JSON codecs + preview modal
            ├── settings/            # Preferences, FX refresh, KV sync
            └── phase2/              # Lazy extension seams for bank import, explainer, deals
```

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js** `>= 22`
- **pnpm** `9.x` (or `npm`)

### Installation & Running Locally

```bash
# 1. Clone the repository
git clone https://github.com/<your-username>/<your-repo>.git
cd <your-repo>

# 2. Install dependencies
pnpm install

# 3. Start the development server (runs on http://localhost:3000)
pnpm dev
```

*(If using npm instead of pnpm: `npm install && npm run dev`)*

---

## Testing, Linting & Building

```bash
# Run unit tests (renewal math, savings rules, CSV/JSON codecs, push scheduler)
pnpm test

# Type-check root, web app, and service worker/web worker configs
pnpm lint

# Build production bundle into web/dist/
pnpm build

# Preview production build locally
pnpm preview
```

---

## Deployment

SubTrack is configured for automated deployment to FreeAppStore (`sub-track.freeappstore.online`) via GitHub Actions:

1. Push to `main` triggers `.github/workflows/deploy.yml`.
2. Builds the web bundle into `web/dist`.
3. Uploads build artifacts via `freeappstore-online/platform/.github/actions/deploy-r2@main` with `app_id: sub-track`.
