# SubTrack Implementation Guide for Coding Agents (`implementation.md`)

Use this guide when extending SubTrack in Claude Code, Cursor, or other coding agents.

## 1. Commands & Workspace Layout

- **Workspace**: Root `package.json` + `pnpm-workspace.yaml` (`packages: ['web']`). App source lives in `web/`.
- **Install**: `pnpm install` (or `npm install` in AI Studio environments)
- **Dev Server**: `pnpm dev` (serves `web/` on port `3000`)
- **Unit Tests**: `pnpm test` (`vitest run --config web/vite.config.ts`)
- **Typecheck**: `pnpm lint` (`tsc --noEmit`)
- **Production Build**: `pnpm build` (outputs to `web/dist/`)
- **FreeAppStore Compliance**: `npx @freeappstore/cli check` and `npx @freeappstore/cli screencheck`

## 2. Hard Invariants (Do Not Break)

1. **FreeAppStore Compliance**:
   - No analytics, cookies, tracking scripts, ads, or payment SDKs.
   - Keep `LICENSE` (MIT), `web/public/manifest.json` (with `notifications` permission declared), and `freeappstore.online` link via `Shell`'s `about` prop.
   - Initial-load JS chunk graph must stay **< 300 KB gzipped**. Never statically import Phase 2 LLM/WASM libraries or heavy charting packages into `web/src/App.tsx`.
2. **UI & Styling (`skills.md` ADR-001)**:
   - Use `@freeappstore/sdk/ui` (`Shell`, `PageHeader`, `Card`, `Modal`, `ConfirmDialog`, `EmptyState`, `Badge`, `Tabs`, `ProgressBar`, `SearchInput`, `ListRow`, `useToast`).
   - Keep `web/src/index.css` limited to `@import "tailwindcss"`, `@source`, `:root` / `:root[data-theme='dark']` token blocks, `@theme inline`, and `@layer base`. No hex colours outside token blocks; no `style={{ ... }}` except genuinely dynamic values.
   - Maintain **zero document scroll** (`html, body, #root` locked to `100dvh`, scrolling inside `.fas-main`) and **>= 44px** touch targets on interactive controls.
3. **Dates & Currency**:
   - All billing dates (`startDate`, `nextRenewalDate`, `trialEndDate`) are timezone-naive `YYYY-MM-DD` strings manipulated solely via `web/src/shared/lib/dates.ts`. Never use `new Date('YYYY-MM-DD')` for billing math.
   - Always update `defaultPrice` & `defaultCurrency` via `withSyncedDefaultPrice` / `convertCurrency` whenever `regularPrice`, `regularCurrency`, `settings.defaultCurrency`, or `fxRatesCache` changes.
   - Notification and alert strings must use `formatNotificationPrice(...)` so both default currency and original currency in braces appear (e.g., `A$23.08 (15.00 USD)`).
4. **Security & Privacy**:
   - Never store full payment card numbers; `containsFullCardNumber()` in `validation.ts` and `csv-codec.ts` must continue rejecting/stripping 13–19 digit PANs.
   - Keep `web/src/sw.ts` `registerFasPushHandler` notification text generic (zero payload, no PII on lock screens).
   - CSV export must continue neutralizing spreadsheet formula prefixes (`=`, `+`, `-`, `@`).

## 3. Extending Phase 2 Features

All Phase 2 interfaces are defined in `web/src/shared/types/phase2.ts` and stubbed in `web/src/features/phase2/`:

1. **Bank Statement Import**:
   - Parse statement CSV/text in the UI using `detectRecurringTransactions()` (`features/phase2/statement-import/recurring-detector.ts`) first.
   - Spawn `merchant-cleaner.worker.ts` lazily (`new Worker(..., { type: 'module' })`) only when the user opts into AI merchant cleanup. Route user-confirmed candidates into `useSubTrackStore.getState().importSubscriptions(..., 'merge')`.
2. **"Ask" Explainer**:
   - Pass only the pre-computed `useDashboardMetrics()` output object into `Phase2SummaryExplainer.explainNumbers()`. Never let the model perform arithmetic.
3. **Deal Suggestions**:
   - Dynamically `import()` `curated-plans.json` inside `Phase2DealLookup`.
   - Before enabling `lookupLiveViaProxy`, allowlist the host via `fas proxy allow "<host>"` and ensure only `serviceName` + `region` leave the client.

## 4. Testing Checklist Before Merging Changes

1. Run `pnpm test` — verify `renewal-calc.test.ts`, `savings-rules.test.ts`, `push-scheduler.test.ts`, and `codecs.test.ts` pass.
2. Run `pnpm lint` — verify zero TypeScript errors across root, `web/tsconfig.json`, and `web/tsconfig.worker.json` (strict + unused checks enabled).
3. Run `pnpm build` — inspect `web/dist/assets/*.js` gzipped sizes (< 300 KB entry) and confirm `web/dist/sw.js` and `web/dist/manifest.json` exist.
4. Test mobile viewports (`320×568` portrait and `568×320` landscape) in light and dark modes to confirm zero horizontal/page scroll.
