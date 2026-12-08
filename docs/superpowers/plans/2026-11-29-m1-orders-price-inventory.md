# M1 Taking Orders, Price, Inventory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **2026-12-01 (D37):** Task 18 (customer CSV import) moved out of M1 to "Deferred / on demand" in 07-milestones; M1 is Tasks 1–17 and 19. The task text stays below as the spec for later.

> **Revised 2026-11-30** for D31–D33 (weighted average cost, price review, oversell tolerance and Management approval; spec `docs/superpowers/specs/2026-11-30-fuel-cost-and-oversell-design.md`), D34 (base price as a timeline of changes instead of one price per day) and D35 (per-role user guide and screen hints). Tasks 1–2 were already done and are unchanged; Tasks 3–4 were rewritten for D34; Tasks 5–6 are unchanged apart from the quote; the old Tasks 7–16 became Tasks 7–19 (new: 8 price review/limits backend, 10 cost on the price screen, 12 approval backend).

**Goal:** DSDMS `0.2.0`: Management sets the base price (each change stays in force until the next, normally made after fuel arrives), guided by the weighted average cost of the stock and a price review after each receipt; Sales keeps customers and takes, confirms, edits and cancels orders with locked prices and committed stock, within selling limits beyond which Management approves; Inventory records costed receipts and recounts; Delivery marks orders delivered (stock deducted); Management sees a dashboard and an audit log.

**Architecture:** Builds on M0 (`v0.1.0`). New backend feature packages `price`, `customer`, `stock`, `setting`, `order`, `dashboard` (plus an audit query API in `audit`), each with entity, repository, service (one transaction per state change, audit row written inside it), controller and `dto/` records. One Flyway migration per feature (V2–V6). Stock changes all go through `StockService`, which locks the single `stock_level` row and keeps the weighted average cost; a receipt event opens the price review; `SellingLimitService` decides what Sales may confirm alone. Angular gets one lazy feature folder per screen, a shared formatting module, and Playwright end-to-end flows.

**Tech Stack:** as M0 (D23): Java 25, Spring Boot 4.1.x, PostgreSQL 18, Flyway, JUnit + Testcontainers; Angular 22 + Material, Vitest; adds `@playwright/test`, `@fontsource/roboto`, `material-icons` (npm, latest stable at Task 1/2).

**Spec:** `docs/design/` — `01-workflow.md` (§3, §4, §5), `02-roles.md`, `03-data-model.md` (§3, §4, §5, §7, §10), `04-screens.md` (S3–S10, S16), `05-api.md` (Prices, Customers, Orders, Stock, Dashboard & audit), `07-milestones.md` (M1), decisions D14, D16, D17, D26, D28, D29, D30, **D31–D35** in `docs/design/README.md`, and the design `docs/superpowers/specs/2026-11-30-fuel-cost-and-oversell-design.md` (the authority for cost, price review and approval). Read `docs/STATUS.md` "Environment needed on this machine" first (JDK 25, Node 24 paths).

## Global Constraints

- Everything in the M0 plan's Global Constraints still holds (package by feature under `com.dsdms`, `/api/v1`, problem details with `code`, audit columns on every table, enums as `text` + `CHECK`, `BusinessClock` for "today"/"now", never the JVM zone).
- Currency PHP, shown as `₱` with thousands separators (D28). Money `numeric(14,2)`, price per litre `numeric(12,4)`, litres `integer`. In Java: `BigDecimal`, money `setScale(2)`, prices `setScale(4)`. JSON carries them as numbers with that scale.
- Input with more decimals than allowed (price > 4, money > 2) is rejected 400 `VALIDATION_FAILED`, never rounded (`@Digits(integer=8, fraction=4)` for prices).
- Total: `total_amount = (unit_price × quantity_litres).setScale(2, RoundingMode.HALF_UP)` (01 §4).
- Unit price = base price **in force at the moment of confirmation** + customer adjustment, locked at confirmation; the order records which price change it used (`base_price_id`); later price changes never touch confirmed orders (D29, D34).
- Base price (D34): a timeline of changes (`base_price.effective_from`), each in force until the next; effective now or scheduled for a future date and time; no back-dating; only future changes can be edited or deleted. No daily re-entry; "no base price" only before the first change.
- Only MANAGEMENT sets customer price adjustments; new customers start at `0.0000` (D29). Adjustments are a fixed signed amount per litre only (D29).
- Fuel receipt = litres, reference, optional notes, mode (`DELIVERED`/`PICKED_UP`), purchase price per litre, pickup cost per litre (`PICKED_UP` only); landed = purchase + pickup (D31). No supplier record.
- Weighted average cost per litre (D31): on RECEIPT `round_half_up((onHand × avg + litres × landed) / (onHand + litres), 4)`, or `landed` when on hand before ≤ 0 or the average is empty; `COST_RESET` sets it; nothing else changes it. Stock value = `onHand × avg`, money scale 2.
- Cost visibility (D31, spec §4.8): average cost, stock value, margin, `avgCostAfter` → MANAGEMENT only; receipt purchase/pickup/landed prices → INVENTORY and MANAGEMENT. Enforced in the API response (`stock/CostVisibility`), not only hidden in the UI. Sales-facing messages never carry cost figures.
- Selling limits (D32, D33): no base price in force blocks everyone (`NO_BASE_PRICE`). Otherwise Sales confirms alone only if `committed + qty ≤ onHand + tolerance` (tolerance = `app_setting oversell_tolerance_litres`, default 0, on the depot's total) and, while a price review is open, `qty ≤ old-price litres remaining`; else 409 `APPROVAL_REQUIRED` with `reasons`. MANAGEMENT is never limited by these two.
- Roles per `02-roles.md`; MANAGEMENT can do everything. Enforce with `@PreAuthorize` on controllers (as `UserController`); the UI hides what a role can't do.
- Every state change: one `@Transactional` service method, which writes `AuditService.record(...)` (entity types `BASE_PRICE`, `PRICE_REVIEW`, `APP_SETTING`, `CUSTOMER`, `CUSTOMER_ADDRESS`, `SALES_ORDER`). Stock movements are their own log (they carry `created_by`/`created_at`) and are **not** duplicated into `audit_log`.
- Lock order: the order row first (`PESSIMISTIC_WRITE`), then `stock_level`, then the open `price_review`. Never another order. A receipt locks `stock_level` then `price_review`; an effective-now price change locks only `price_review`.
- Updates carry `version`; mismatch → 409 `STALE_VERSION` (existing handler).
- Lists are paged: `page` (0-based), `size` (default 50, max 200), response `PageResponse` (move `user/dto/PageResponse` to `common/PageResponse` in Task 3).
- Dates in JSON are ISO `yyyy-MM-dd`; instants ISO-8601 UTC; the UI shows instants in `Asia/Manila`.
- New error codes (all `ApiException`): 404 `PRICE_NOT_FOUND`, `CUSTOMER_NOT_FOUND`, `ADDRESS_NOT_FOUND`, `ORDER_NOT_FOUND`; 409 `NO_BASE_PRICE`, `PRICE_TIME_TAKEN`, `PRICE_ALREADY_EFFECTIVE`, `APPROVAL_REQUIRED` (problem property `reasons`: `OVERSELL`, `PRICE_REVIEW`), `APPROVAL_NOT_NEEDED`, `NO_PRICE_REVIEW`, `PRICE_CHANGED`, `INVALID_ORDER_STATE`, `CUSTOMER_INACTIVE`, `NEGATIVE_STOCK`; 400 `PRICE_IN_PAST`, `ADDRESS_MISMATCH`, `INVALID_ADJUSTMENT`, `INVALID_RECEIPT`, `POSTPAID_DAYS_REQUIRED` (`INVALID_CSV` only with the deferred import, D37). (`INSUFFICIENT_STOCK` is gone: committing never refuses; limits answer `APPROVAL_REQUIRED`.) Each task adds its codes to the 05-api catalogue in Task 19.
- Every migration adds its new tables to the `TRUNCATE` in `support/IntegrationTest.truncateData()`; `stock_level` is reset with `UPDATE stock_level SET on_hand = 0, committed = 0, avg_cost = NULL` instead (it has exactly one row), and `app_setting` with `UPDATE app_setting SET value = '0' WHERE key = 'oversell_tolerance_litres'`.
- Screen hints (D35): each screen task places these one-line `<app-hint>`s (Task 4) and asserts one of them in its page spec. S4: "A price stays in force until you change it. Change it after fuel arrives, or schedule a change ahead." S4 cost panel: "Fuel received: review the price. Until you do, Sales can sell only the litres that were in stock before at the current price." S8: "If an order is beyond what you may sell alone, submit it for approval; Management decides." S9 (awaiting approval): "Management will approve or return this order." S10 receive dialog: "Enter the price per litre on the supplier's document. For fuel you picked up, also enter the pickup cost per litre." S10 Set average cost: "Use at go-live, or to correct a wrong receipt price." S3 price-review banner: "Prices don't change by themselves: review after each delivery."
- Every new front-end screen: lazy route in `app.routes.ts` with `roleGuard`, entry in `shell/menu.ts`, API service `<feature>.api.ts`, Vitest spec with `HttpTestingController`. Error codes a form shows inline go into `INLINE_CODES` in `core/http-error.interceptor.ts`.
- Commands (Git Bash): backend `export JAVA_HOME=/d/tools/jdk-25 PATH=/d/tools/jdk-25/bin:$PATH; cd backend && ./mvnw verify` (one IT: `-Dit.test=Name`; one unit test: `-Dtest=Name -Dsurefire.failIfNoSpecifiedTests=false`). Front end `export PATH=/d/PortableApps/node-v24.22.3-win-x64:$PATH; cd frontend && npx ng test --watch=false` (and `npx ng build`).
- Work on branch `m1-orders` from `main`; commit as `nglou` (check `git config user.email` = `48078676+nglou@users.noreply.github.com`).

## Review Focus

1. **Price moves between quote and confirm** (Management changes the price mid-day, or a NEW order is confirmed on a later day): confirm must never lock a price the user didn't see. The client sends `expectedUnitPrice`; if the current quote differs → 409 `PRICE_CHANGED` with the new price in `detail`, nothing changes. → Task 11 `confirmRefusesWhenQuoteChanged`, Task 12 `approveAtQuoteChecksPriceChanged`.
2. **Two Sales users confirm the last litres, or the last old-price litres, at the same time:** the limits hold exactly; the loser gets `APPROVAL_REQUIRED`. → Task 11 `concurrentConfirmsOfLastLitres`, `concurrentConfirmsDuringReviewNeverExceedOldPriceLitres`.
3. **Fuel arrives after stock went negative, or before any cost was set:** the average must reset to the landed cost, never divide by zero or a negative, never stay empty. → Task 7 `receiptAfterNegativeStockResetsAverage`, `receiptWithUncostedStockUsesLandedCost`, `WeightedAverageTest`.
4. **Cost leaking to Sales or Delivery** through `/stock`, `/stock/movements`, `/dashboard`, or an `APPROVAL_REQUIRED` message. → Task 7 `salesSeesNoCostFields`, Task 11 `salesBeyondStockNeedsApproval` (no cost in body), Task 16 `salesSeesNoCostNoReview`, Task 15 `salesOnAwaitingSeesWithdrawAndReasonNoCost`.
5. **Old-price litres bookkeeping across cancel, quantity edits and a closed review:** give-backs only to the open review, capped at its start; edits during a later review draw from that one. → Task 8 `giveBackIsCappedAtStart`, Task 11 `cancelGivesBackOldPriceLitres`, Task 13 `raiseDuringReviewTakesOldPriceLitres`, `lowerQuantityReleasesAndGivesBack`.

---

### Task 1: Bundle fonts and icons; recover old tabs after an upgrade

The app must work on an office LAN with no internet access (deferred from the M0 review), and a tab left open across an upgrade must recover.

**Files:**
- Modify: `frontend/package.json` (add `@fontsource/roboto`, `material-icons`), `frontend/angular.json` (`styles`), `frontend/src/index.html` (remove the two Google Fonts `<link>`s and the preconnects), `frontend/src/styles.scss`
- Modify: `frontend/src/app/app.config.ts`
- Create: `frontend/src/app/core/chunk-reload.ts`
- Test: `frontend/src/app/core/chunk-reload.spec.ts`, `frontend/src/app/index-html.spec.ts`

**Interfaces:**
- Produces: `handleNavigationError(error: unknown, url: string, win?: Pick<Window,'location'> & { sessionStorage: Storage }): boolean` in `core/chunk-reload.ts` — if the error is a chunk-load failure (message matches `/Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module/`), sets `location.href = url` and returns `true`; guards against a reload loop with sessionStorage key `dsdms.chunkReloadAt` (no second reload within 10 s). Wired via `withNavigationErrorHandler` in `app.config.ts`.

- [ ] **Step 1: Write failing tests.**
  - `chunk-reload.spec.ts` `reloadsOnChunkLoadError()`: error `new TypeError('Failed to fetch dynamically imported module: /chunk-ABC.js')`, url `/orders` → returns `true`, fake `location.href === '/orders'`.
  - `ignoresOtherErrors()`: `new Error('boom')` → `false`, href unchanged.
  - `doesNotLoop()`: two calls within 10 s → second returns `false`.
  - `index-html.spec.ts` `loadsNoExternalFonts()`: read `src/index.html` (Vite `?raw` import) → does not contain `fonts.googleapis.com` or `fonts.gstatic.com`.
- [ ] **Step 2:** `npx ng test --watch=false` → the new specs FAIL.
- [ ] **Step 3:** Implement `handleNavigationError`; register `withNavigationErrorHandler((e) => handleNavigationError(e.error, e.url))` in `provideRouter`. Install `@fontsource/roboto` (weights 300, 400, 500) and `material-icons`; add `@fontsource/roboto/300.css`, `400.css`, `500.css` and `material-icons/iconfont/filled.css` to `angular.json` `styles` (build and test targets); delete the Google links from `index.html`.
- [ ] **Step 4:** `npx ng test --watch=false` → PASS; `npx ng build` → `dist/` contains `*.woff2` for Roboto and Material Icons; `grep -r googleapis dist/` finds nothing.
- [ ] **Step 5:** Commit `feat(ui): bundle fonts and icons; reload old tabs after an upgrade`.

---

### Task 2: Playwright end-to-end flows (D26)

**Files:**
- Modify: `frontend/package.json` (devDependency `@playwright/test`; script `"e2e": "playwright test"`), `frontend/.gitignore` (`test-results/`, `playwright-report/`), `frontend/tsconfig.json` if needed to exclude `e2e/` from the app build
- Create: `frontend/playwright.config.ts`, `frontend/e2e/support.ts`, `frontend/e2e/auth.spec.ts`, `frontend/e2e/users.spec.ts`, `frontend/e2e/stale-tab.spec.ts`, `frontend/e2e/README.md`

**Interfaces:**
- Produces: config — `baseURL` from `E2E_BASE_URL` (default `https://localhost`), `ignoreHTTPSErrors: true`, Chromium only, `workers: 1`, retries 0. Manager credentials from `E2E_MANAGER_USER` / `E2E_MANAGER_PASSWORD` (an active MANAGEMENT user without a pending password change; the README says how to create one on a dev or Compose stack). Tests use unique usernames `e2e-<timestamp>` so they run on any database.
- Produces: `e2e/support.ts` — `login(page, user, password)`, `createUserViaUi(page, {username, fullName, roles, initialPassword})`, `signOut(page)`. Later e2e specs (Task 19) use these.

- [ ] **Step 1:** Write the three specs:
  - `users.spec.ts` "manager creates a user": manager logs in → Users → New user → the new username appears in the table with its role.
  - `auth.spec.ts` "first login forces a password change, then sign out": manager creates user X (via `createUserViaUi`) and signs out → X logs in with the initial password → lands on `/change-password` → changes it → lands on the home page showing X's full name → signs out → `/login`; logging in with the new password works.
  - `stale-tab.spec.ts` "stale tab reloads": log in, then `page.route('**/chunk-*.js', r => r.fulfill({status: 404}))` for the next navigation only, click the Users menu entry → the page reloads (wait for `load`) and ends on `/users` with the table visible (after the route is removed). Also assert no request during the run went to a host other than the base URL's (`page.on('request')`), which proves Task 1's local fonts.
- [ ] **Step 2:** Start a stack (dev: backend + `npm start` with `E2E_BASE_URL=http://localhost:4200`; or the Compose stack per `deploy/README.md`), run `npx playwright install chromium` then `npm run e2e` → all 3 PASS. (They test M0 behaviour plus Task 1, so they pass once written; the point of this task is the harness.)
- [ ] **Step 3:** `e2e/README.md`: how to start the stack, create the manager user, set the env vars, run. `npx ng test` and `npx ng build` must still pass (Vitest must not pick up `e2e/`).
- [ ] **Step 4:** Commit `test(e2e): Playwright harness and the three D26 flows`.

---

### Task 3: Base price timeline — backend (S4 API)

A base price is a list of changes, each in force from a date and time until the next one (D34). Nothing is re-entered daily.

**Files:**
- Create: `backend/src/main/resources/db/migration/V2__base_price.sql`
- Rename: `backend/src/test/resources/db/upgrade-test/V2__upgrade_probe.sql` → `V999__upgrade_probe.sql` (a real V2 now ships; update the comment and any reference — `grep -rn upgrade_probe backend deploy docs`)
- Move: `backend/src/main/java/com/dsdms/user/dto/PageResponse.java` → `com/dsdms/common/PageResponse.java` (update imports)
- Create: `backend/src/main/java/com/dsdms/price/BasePrice.java`, `price/BasePriceRepository.java`, `price/PriceService.java`, `price/PriceController.java`, `price/dto/PriceResponse.java`, `price/dto/PriceChangeRequest.java`
- Modify: `support/IntegrationTest.java` (truncate `base_price`; register the clock below)
- Create: `backend/src/test/java/com/dsdms/support/MutableClock.java`
- Test: `backend/src/test/java/com/dsdms/price/PriceIT.java`

**Interfaces:**
- Produces test support: `MutableClock extends java.time.Clock` (zone UTC) with `void set(Instant instant)` (fixed from then on) and `void reset()` (follows the system clock again). `IntegrationTest` declares it as a `@TestConfiguration` `@Bean Clock` (so `ClockConfig`'s `@ConditionalOnMissingBean` backs off and every IT shares one Spring context), autowires it as `protected MutableClock clock`, and calls `reset()` in `@BeforeEach`. All later ITs set the time through it.
- Produces table `base_price(id, effective_from timestamptz not null unique, base_price numeric(12,4) not null check (base_price > 0), notes text, audit columns, version)`, index on `effective_from`.
- Produces: `PriceService`
  - `Optional<BasePrice> current()` — the row with the latest `effective_from <= clock.now()`
  - `BasePrice requireCurrent()` — throws 409 `NO_BASE_PRICE` ("No base price has been set yet.")
  - `List<PriceResponse> scheduled()` — every change with `effective_from > clock.now()`, oldest first (D36); empty when none
  - `List<PriceResponse> list(LocalDate from, LocalDate to)` — changes whose `effective_from` falls on those Manila dates, **plus** the change in force at the start of `from`; oldest first; max 92 days, else 400 `VALIDATION_FAILED`
  - `PriceResponse create(PriceChangeRequest req)` — `effectiveFrom` null → `clock.now()` ("effective now"); otherwise it must be after now, else 400 `PRICE_IN_PAST` (no back-dating; a wrong price is corrected by a new change effective now); same instant as an existing change → 409 `PRICE_TIME_TAKEN`; audit `BASE_PRICE` `CREATE` with `{effectiveFrom, basePrice, notes}`
  - `PriceResponse update(long id, PriceChangeRequest req)` and `void delete(long id, int version)` — only while the change is still in the future (else 409 `PRICE_ALREADY_EFFECTIVE`); on update `effectiveFrom` is required and must still be after now (null or past → 400 `PRICE_IN_PAST`; to apply a scheduled change now, delete it and add one effective now — D36), and must not hit another change's instant (409 `PRICE_TIME_TAKEN`); audit `UPDATE`/`DELETE` with before/after
  - "Now" is `clock.now().truncatedTo(ChronoUnit.MICROS)` (PostgreSQL precision, so the response matches the stored row). A unique-index violation on `effective_from` (two managers at the same instant) maps to 409 `PRICE_TIME_TAKEN`, never 500 (D36).
- Produces DTOs: `PriceResponse(long id, Instant effectiveFrom, BigDecimal basePrice, String notes, boolean inForce, boolean scheduled, Instant createdAt, String createdByName, int version)` (`inForce` = it is `current()`; `scheduled` = still in the future); `PriceChangeRequest(@NotNull @Positive @Digits(integer=8,fraction=4) BigDecimal basePrice, Instant effectiveFrom, @Size(max=500) String notes, Integer version)` (`version` required on update).
- Produces endpoints: `GET /api/v1/prices?from=&to=`, `GET /api/v1/prices/current` and `GET /api/v1/prices/scheduled` (any signed-in user; `current` → 404 `PRICE_NOT_FOUND` when none yet; `scheduled` → `[]` when none); `POST /api/v1/prices`, `PUT /api/v1/prices/{id}`, `DELETE /api/v1/prices/{id}?version=` (MANAGEMENT).

- [ ] **Step 1: Write failing tests** in `PriceIT` (seed a manager and a sales user as `UserManagementIT` does; `clock.set(Instant.parse("2026-11-29T01:00:00Z"))`, i.e. 09:00 Manila):
  - `managerSetsPriceEffectiveNow()`: POST `/prices` `{basePrice: 62.5}` → 201, `effectiveFrom == 2026-11-29T01:00:00Z`, `inForce`; GET `/prices/current` → `basePrice 62.5`.
  - `noPriceYetIs404()`: GET `/prices/current` → 404 `PRICE_NOT_FOUND`.
  - `priceCarriesOverMidnight()`: set 62.5 now; move the clock 2 days → `/prices/current` still 62.5.
  - `twoChangesSameDay()`: 62.5 at 09:00, 63 at 14:15 → current 63; `GET /prices?from=2026-11-29&to=2026-11-29` lists both, oldest first.
  - `scheduledChangeTakesEffectOnTime()`: schedule 64 from `2026-11-30T00:00:00+08:00` → current stays 62.5 until the clock reaches `2026-11-29T16:00:00Z`, then 64; the row reads `scheduled` before and `inForce` after.
  - `listIncludesPriceInForceAtStart()`: change on 25 Nov only → list 29–30 Nov returns that change.
  - `scheduledListsFutureChangesOnly()`: 62.5 now, 64 from 30 Nov 00:00 and 65 from 2 Dec 00:00 (Manila) → `GET /prices/scheduled` = [64, 65] in that order, both `scheduled`; as sales too; once the clock passes 30 Nov 00:00 → [65]; none → `[]`.
  - `editCannotMoveIntoPastOrNow()`: update a scheduled change with `effectiveFrom` null or before now → 400 `PRICE_IN_PAST`; onto another change's instant → 409 `PRICE_TIME_TAKEN`.
  - `backDatingIs400()` (`PRICE_IN_PAST`); `sameInstantIs409()` (`PRICE_TIME_TAKEN`).
  - `editAndDeleteOnlyWhileScheduled()`: a scheduled change can be edited (audit `UPDATE` with before/after `basePrice`) and deleted; once in force → 409 `PRICE_ALREADY_EFFECTIVE`.
  - `salesCannotSetPrice()`: → 403 `FORBIDDEN`; sales can GET `/prices` and `/prices/current`.
  - `rejectsFiveDecimals()`: `basePrice: 62.12345` → 400 `VALIDATION_FAILED`; `0` and `-1` → 400.
  - `staleVersionIs409()`: second update of a scheduled change with the old version → 409 `STALE_VERSION`.
  - `listRangeTooLongIs400()`: from 2026-01-01 to 2026-12-31 → 400.
- [ ] **Step 2:** `./mvnw verify -Dit.test=PriceIT` → FAIL.
- [ ] **Step 3:** Write V2, the entity (extends `AuditableEntity`), repository, service, controller as specified; rename the upgrade probe; move `PageResponse`.
- [ ] **Step 4:** `./mvnw verify` (full: `UpgradeKeepsDataIT` must pass with V999) → PASS.
- [ ] **Step 5:** Commit `feat(price): base price timeline API`.

---

### Task 4: Base price screen — front end (S4) and shared formatting

**Files:**
- Create: `frontend/src/app/shared/format.ts`, `shared/peso.pipe.ts`, `shared/litres.pipe.ts`, `shared/manila-date.pipe.ts`, `shared/hint.component.ts` (the screen-hint line, D35)
- Create: `frontend/src/app/features/prices/prices.api.ts`, `prices.page.ts|html|scss`, `price-change-dialog.component.ts|html`
- Modify: `app.routes.ts` (`prices`, all roles), `shell/menu.ts` (`Prices`, icon `sell`, all roles)
- Test: `shared/format.spec.ts`, `features/prices/prices.page.spec.ts`, `price-change-dialog.component.spec.ts`, `prices.api.spec.ts`

**Interfaces:**
- Produces in `shared/format.ts`: `formatPeso(v: number | null): string` → `₱310,000.00` (`en-PH`, 2 decimals; `—` for null); `formatPrice(v: number | null): string` → `62.5000` (4 decimals, no symbol, thousands separators); `formatLitres(v: number): string` → `35,500 L`; `manilaToday(now?: Date): string` → `yyyy-MM-dd` in `Asia/Manila`; `formatManila(instant: string, withTime = true): string` → e.g. `29 Nov 2026 09:14`; `manilaToInstant(date: string, time: string): string` → ISO UTC (for scheduling). Pipes `peso`, `litres`, `manilaDate` wrap them. Every later screen uses these.
- Produces: `<app-hint>` — a muted one-line hint with an info icon; content projected. Every screen task places the hints listed for it in Global Constraints (D35).
- Produces: `PricesApi` — `list(from: string, to: string): Observable<PriceResponse[]>`, `current(): Observable<PriceResponse | null>` (404 → null), `scheduled(): Observable<PriceResponse[]>` (D36), `create(req: {basePrice: number; effectiveFrom?: string; notes?: string}): Observable<PriceResponse>`, `update(id: number, req: {basePrice: number; effectiveFrom: string; notes?: string; version: number})`, `delete(id: number, version: number)`.
- Screen (04 S4 as amended by D34, D36): a "current price" card (price, in force since, set by); the scheduled changes from `scheduled()` — the earliest as the "Next" line, any later ones below it — each with a "Scheduled" chip and, for MANAGEMENT, Edit / Delete; a list of changes for the selected period (default last 30 days, newest first — the API returns oldest first; date-range filter, the picker refuses ranges over 92 days so the 400 never shows) with columns From, Price, Notes, Set by. MANAGEMENT: **Change price** opens the dialog — price (≤ 4 decimals), **Effective now** (default) or **From a date and time** (Manila), notes. No calendar grid, no copy.

- [ ] **Step 1: Write failing tests:**
  - `format.spec.ts`: `formatPeso(310000) === '₱310,000.00'`; `formatPeso(-0.5) === '-₱0.50'`; `formatPrice(62.5) === '62.5000'`; `formatLitres(35500) === '35,500 L'`; `manilaToday(new Date('2026-11-28T16:30:00Z')) === '2026-11-29'`; `manilaToInstant('2026-11-30', '00:00') === '2026-11-29T16:00:00.000Z'`.
  - `prices.page.spec.ts`: `showsCurrentAndList()` (flush `GET /api/v1/prices/current`, `GET /api/v1/prices/scheduled` and `GET /api/v1/prices?from=…&to=…` → current card shows `62.5000`, list rows newest first); `scheduledRowHasEditForManager()` (from `/prices/scheduled`, shown as "Next"); `salesSeesNoChangeButton()`; `noPriceShowsEmptyState()`; `showsCarryOverHint()` (the S4 hint text).
  - `price-change-dialog.component.spec.ts`: `effectiveNowSendsNoTime()` (body `{basePrice: 62.75, notes: ''}`); `scheduledSendsInstant()` (date 2026-11-30, time 00:00 → `effectiveFrom: '2026-11-29T16:00:00.000Z'`); `rejectsFiveDecimals()` (Save disabled, error text shown).
- [ ] **Step 2:** `npx ng test --watch=false` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests PASS; `npx ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): base price screen, shared formatting and screen hints`.

---

### Task 5: Customers — backend (S5/S6 API)

**Files:**
- Create: `db/migration/V3__customer.sql`
- Create: `com/dsdms/customer/Customer.java`, `CustomerAddress.java`, `CustomerRepository.java`, `CustomerAddressRepository.java`, `PaymentTerm.java` (enum `PREPAID, COD, POSTPAID`), `CustomerService.java`, `CustomerController.java`, `dto/CustomerRequest.java`, `dto/CustomerResponse.java`, `dto/CustomerSummary.java`, `dto/AddressRequest.java`, `dto/AddressResponse.java`, `dto/PriceAdjustmentRequest.java`, `dto/QuoteResponse.java`
- Modify: `support/IntegrationTest.java`
- Test: `com/dsdms/customer/CustomerIT.java`

**Interfaces:**
- Produces tables per 03 §3: `customer(id, code text not null unique, name text not null, contact_person, phone, email, office_address, tax_id, default_payment_term text not null check in ('PREPAID','COD','POSTPAID'), default_postpaid_days int, price_adjustment numeric(12,4) not null default 0, active boolean not null default true, notes, audit cols, version, check ((default_payment_term = 'POSTPAID') = (default_postpaid_days is not null)), check (default_postpaid_days between 1 and 365))`; `customer_address(id, customer_id bigint not null references customer, label text not null, address text not null, contact_person, phone, active boolean not null default true, audit cols, version)`; sequence `customer_code_seq`. Code = `'C-' + %05d` of `nextval('customer_code_seq')`, set by the service on create.
- Produces: `CustomerService`
  - `PageResponse<CustomerSummary> list(String q, Boolean active, PaymentTerm term, int page, int size)` — `q` matches code, name, contact person or phone, case-insensitive; sorted by name
  - `CustomerResponse get(long id)` (includes all addresses, active first)
  - `CustomerResponse create(CustomerRequest req)` — must include ≥ 1 address (`addresses` list in the request, create only); adjustment starts at 0; audit `CUSTOMER` `CREATE`
  - `CustomerResponse update(long id, CustomerRequest req)` — ignores `addresses`; audit `UPDATE`
  - `CustomerResponse setAdjustment(long id, PriceAdjustmentRequest req)` — audit `CUSTOMER` `ADJUSTMENT` before/after `{priceAdjustment}`
  - `AddressResponse addAddress(long customerId, AddressRequest req)`, `AddressResponse updateAddress(long customerId, long addressId, AddressRequest req)` (incl. `active`); audit `CUSTOMER_ADDRESS`; 404 `ADDRESS_NOT_FOUND` if the address belongs to another customer
  - `Customer requireActive(long id)` — 404 `CUSTOMER_NOT_FOUND` / 409 `CUSTOMER_INACTIVE`; `CustomerAddress requireActiveAddress(long customerId, long addressId)` — 400 `ADDRESS_MISMATCH` if not this customer's or inactive (used by Task 11)
  - `QuoteResponse quote(long customerId)` — uses `PriceService.requireCurrent()`
- Produces DTOs: `CustomerRequest(@NotBlank @Size(max=200) name, contactPerson, phone, @Email email, officeAddress, taxId, @NotNull PaymentTerm defaultPaymentTerm, Integer defaultPostpaidDays, Boolean active, notes, @Valid List<AddressRequest> addresses, Integer version)` — POSTPAID without days, or days with another term → 400 `POSTPAID_DAYS_REQUIRED`; `AddressRequest(@NotBlank label, @NotBlank address, contactPerson, phone, Boolean active, Integer version)`; `PriceAdjustmentRequest(@NotNull @Digits(integer=8,fraction=4) BigDecimal priceAdjustment, @NotNull Integer version)`; `CustomerSummary(id, code, name, contactPerson, phone, defaultPaymentTerm, defaultPostpaidDays, priceAdjustment, active)`; `CustomerResponse` = summary fields + `email, officeAddress, taxId, notes, List<AddressResponse> addresses, version`; `AddressResponse(id, label, address, contactPerson, phone, active, version)`; `QuoteResponse(long basePriceId, Instant priceEffectiveFrom, BigDecimal basePrice, BigDecimal priceAdjustment, BigDecimal unitPrice)`.
- Produces endpoints (05-api Customers): `GET /customers` and `GET /customers/{id}` and `GET /customers/{id}/quote` (SALES, DELIVERY, PAYMENTS, MANAGEMENT); `POST /customers`, `PUT /customers/{id}`, `POST /customers/{id}/addresses`, `PUT /customers/{id}/addresses/{addrId}` (SALES, MANAGEMENT); `PUT /customers/{id}/price-adjustment` (MANAGEMENT).

- [ ] **Step 1: Write failing tests** in `CustomerIT`:
  - `salesCreatesCustomerWithAddress()`: → 201, `code` matches `C-\d{5}`, `priceAdjustment == 0`, one address; audit row `CUSTOMER`/`CREATE`.
  - `createWithoutAddressIs400()`; `postpaidWithoutDaysIs400()` (`code == "POSTPAID_DAYS_REQUIRED"`).
  - `salesCannotSetAdjustment()`: PUT `/price-adjustment` as sales → 403; as manager `-0.5` → 200, audit `ADJUSTMENT`.
  - `updateIgnoresAdjustmentAndAddresses()`: PUT customer with extra JSON field `priceAdjustment: 5` → adjustment unchanged.
  - `searchMatchesNameCodeAndPhone()`: three customers, `q=acme` / `q=C-00002` / `q=0917` each find the right one.
  - `inventoryCannotListCustomers()`: → 403.
  - `addressOfAnotherCustomerIs404()`.
  - `quoteAddsAdjustment()`: current price 62.5, adjustment -0.5 → `unitPrice == 62.0`; no price → 409 `NO_BASE_PRICE`.
- [ ] **Step 2:** `./mvnw verify -Dit.test=CustomerIT` → FAIL.
- [ ] **Step 3:** Implement as specified.
- [ ] **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(customer): customers, delivery addresses, adjustment and quote API`.

---

### Task 6: Customers — front end (S5/S6)

**Files:**
- Create: `frontend/src/app/features/customers/customers.api.ts`, `customers.page.ts|html|scss` (S5), `customer-detail.page.ts|html|scss` (S6), `customer-form.component.ts|html` (shared fields; reused inline by the order screen in Task 14), `customer-dialog.component.ts` (wraps the form for create/edit), `address-dialog.component.ts|html`, `adjustment-dialog.component.ts|html`
- Modify: `app.routes.ts` (`customers`, `customers/:id`; roles SALES, DELIVERY, PAYMENTS, MANAGEMENT), `shell/menu.ts` (`Customers`, icon `business`), `core/http-error.interceptor.ts` (`POSTPAID_DAYS_REQUIRED`)
- Test: `customers.page.spec.ts`, `customer-detail.page.spec.ts`, `customer-form.component.spec.ts`, `customers.api.spec.ts`

**Interfaces:**
- Consumes: Task 5 endpoints and DTOs (mirror them as TS interfaces in `customers.api.ts`).
- Produces: `CustomersApi` — `list(q?, active?, term?)`, `get(id)`, `create(req)`, `update(id, req)`, `setAdjustment(id, priceAdjustment, version)`, `addAddress(id, req)`, `updateAddress(id, addrId, req)`, `quote(id)`. `CustomerDialogComponent` closes with the saved `CustomerResponse` (Task 14 relies on it). `AddressDialogComponent` input `{customerId, address?}`, closes with `AddressResponse`.
- Screen rules: list columns Code, Name, Terms (`POSTPAID 30`), Adj/L (`formatPrice`, sign shown), Active; Balance/Credit columns wait for M3. Detail shows the fields in 04 S6 and an Orders tab (Task 15 fills it; until then a placeholder). Edit buttons for SALES/MANAGEMENT; "Change adjustment" for MANAGEMENT only. Days field shown and required only when terms = POSTPAID.

- [ ] **Step 1: Write failing tests:** `listsAndSearches()` (typing `acme` → `GET /api/v1/customers?q=acme&active=true` after debounce); `deliverySeesNoNewButton()`; `formRequiresDaysForPostpaid()`; `formRequiresOneAddressOnCreate()`; `adjustmentButtonOnlyForManagement()`; `createPostsAndNavigatesToDetail()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): customers list and detail`.

---

### Task 7: Stock — backend with weighted average cost (S10 API and the stock operations orders use)

**Files:**
- Create: `db/migration/V4__stock.sql`
- Create: `com/dsdms/stock/StockLevel.java`, `StockMovement.java`, `MovementType.java`, `ReceiptMode.java` (enum `DELIVERED, PICKED_UP`), `WeightedAverage.java`, `FuelReceivedEvent.java`, `CostVisibility.java`, `StockLevelRepository.java` (`@Lock(PESSIMISTIC_WRITE) StockLevel lockLevel()`), `StockMovementRepository.java`, `StockService.java`, `StockController.java`, `dto/StockResponse.java`, `dto/MovementResponse.java`, `dto/ReceiptRequest.java`, `dto/StockAdjustmentRequest.java`, `dto/CostResetRequest.java`, `dto/VerifyResponse.java`
- Modify: `support/IntegrationTest.java`
- Test: `com/dsdms/stock/WeightedAverageTest.java` (unit), `com/dsdms/stock/StockIT.java`, `com/dsdms/stock/StockConcurrencyIT.java`

**Interfaces:**
- Produces tables per 03 §7 (as amended by D31): `stock_movement(id, movement_type text not null check in ('RECEIPT','ADJUSTMENT','COMMIT','RELEASE','DELIVERY','DELIVERY_REVERSAL','COST_RESET'), on_hand_delta int not null, committed_delta int not null, order_id bigint` (FK added in V6), `reference text, reason text, notes text, receipt_mode text check in ('DELIVERED','PICKED_UP'), purchase_price numeric(12,4), pickup_cost numeric(12,4), landed_cost numeric(12,4), avg_cost_after numeric(12,4), on_hand_after int not null, committed_after int not null, created_at, created_by)`; CHECKs: `(movement_type = 'RECEIPT') = (receipt_mode IS NOT NULL)` and the same for `purchase_price` and `landed_cost`; `movement_type <> 'COST_RESET' OR (on_hand_delta = 0 AND committed_delta = 0 AND reason IS NOT NULL AND avg_cost_after IS NOT NULL)`; index on `created_at` and `order_id`. `stock_level(id smallint primary key check (id = 1), on_hand int not null, committed int not null check (committed >= 0), avg_cost numeric(12,4) check (avg_cost > 0), version int not null default 0)` with the one row `(1, 0, 0, null)` inserted by the migration. No check on `on_hand >= 0` (03 §7). Neither entity extends `AuditableEntity`: the movement sets `created_at` from `BusinessClock.now()` and `created_by` from `CurrentUserProvider`; `stock_level` is a counter row like `number_sequence` (record this exemption in 03 conventions in Task 19).
- Produces: `WeightedAverage.next(int onHandBefore, BigDecimal avgBefore, int litres, BigDecimal landed): BigDecimal` — `landed` when `onHandBefore <= 0` or `avgBefore == null`; else `(onHandBefore × avgBefore + litres × landed) / (onHandBefore + litres)` rounded HALF_UP to 4 decimals (divide with `MathContext` wide enough, then `setScale(4, HALF_UP)`).
- Produces: `FuelReceivedEvent(long movementId, String reference, int onHandBefore, int committedBefore, BigDecimal avgCostBefore, BigDecimal avgCostAfter)` — published by `StockService.receive` through `ApplicationEventPublisher` after the movement is written, inside the same transaction (Task 8 listens with a plain synchronous `@EventListener`).
- Produces: `StockService` — every changing method locks `stock_level`, validates, inserts the movement with running totals and `avg_cost_after` (the level's average after the change), updates the level; called inside the caller's transaction (`Propagation.REQUIRED`):
  - `StockLevel lockLevel()` — `Propagation.MANDATORY`; returns the locked row (Task 11 checks selling limits against it before `commit`)
  - `StockResponse current()` → `StockResponse(int onHand, int committed, int available, int oversold, boolean recountNeeded, BigDecimal avgCost, BigDecimal stockValue)`: `available = onHand − committed` (may be negative), `oversold = max(0, committed − onHand)`, `recountNeeded = onHand < 0` (D33), `stockValue = (onHand × avgCost).setScale(2, HALF_UP)` (null when `avgCost` is null)
  - `MovementResponse receive(ReceiptRequest r)` — `ReceiptRequest(@NotNull @Positive Integer litres, @NotBlank @Size(max=100) String reference, @Size(max=500) String notes, @NotNull ReceiptMode mode, @NotNull @Positive @Digits(integer=8,fraction=4) BigDecimal purchasePrice, @PositiveOrZero @Digits(integer=8,fraction=4) BigDecimal pickupCost)`; `PICKED_UP` without `pickupCost`, or `DELIVERED` with a non-zero `pickupCost` → 400 `INVALID_RECEIPT`. `landed = purchasePrice + (pickupCost or 0)`; new average via `WeightedAverage.next`; publishes `FuelReceivedEvent`
  - `MovementResponse adjust(StockAdjustmentRequest r)` — `StockAdjustmentRequest(Integer deltaLitres, Integer countedOnHand, @NotBlank String reason)`; exactly one of the two, delta ≠ 0, counted ≥ 0 and ≠ current → else 400 `INVALID_ADJUSTMENT`; result below 0 → 409 `NEGATIVE_STOCK`. Average unchanged
  - `MovementResponse resetCost(CostResetRequest r)` — `CostResetRequest(@NotNull @Positive @Digits(integer=8,fraction=4) BigDecimal avgCost, @NotBlank @Size(max=500) String reason)`; movement `COST_RESET`, deltas 0
  - `void commit(long orderId, int litres)` — always accepted (limits are the order service's job, D33; Task 11)
  - `void release(long orderId, int litres)`, `void deliver(long orderId, int litres)` (always accepted, D17), `void reverseDelivery(long orderId, int litres)` — average unchanged
  - `PageResponse<MovementResponse> movements(Set<MovementType> types, LocalDate from, LocalDate to, int page, int size)` — newest first; empty set = all; `from/to` are Manila dates on `created_at`
  - `VerifyResponse verify()` → `VerifyResponse(int onHand, int committed, int logOnHand, int logCommitted, boolean matches)`
- Produces DTO `MovementResponse(long id, Instant createdAt, MovementType type, int onHandDelta, int committedDelta, int onHandAfter, int committedAfter, Long orderId, String orderNo, String reference, String reason, String notes, ReceiptMode receiptMode, BigDecimal purchasePrice, BigDecimal pickupCost, BigDecimal landedCost, BigDecimal avgCostAfter, String createdByName)` (`orderNo` null until Task 11 joins it).
- Produces: `CostVisibility` (used by every controller that returns stock or cost data): `static StockResponse forCaller(StockResponse s, Authentication a)` nulls `avgCost`, `stockValue` unless `ROLE_MANAGEMENT`; `static MovementResponse forCaller(MovementResponse m, Authentication a)` nulls `avgCostAfter` unless MANAGEMENT and `purchasePrice`, `pickupCost`, `landedCost` unless MANAGEMENT or INVENTORY (D31, spec §4.8; Q-20 default).
- Produces endpoints: `GET /stock`, `GET /stock/movements?type=&type=&from=&to=&page=&size=` (all roles; filtered by `CostVisibility`); `POST /stock/receipts`, `POST /stock/adjustments` (INVENTORY, MANAGEMENT); `POST /stock/cost-reset`, `GET /stock/verify` (MANAGEMENT).

- [ ] **Step 1: Write failing tests.**
  - `WeightedAverageTest`: the spec's worked example — `next(10000, 55.0000, 20000, 58.00) == 57.0000`; `next(18000, 57.0000, 10000, 60.00) == 58.0714`; `next(0, 57, 500, 60) == 60.0000`; `next(-200, 57, 500, 60) == 60.0000`; `next(5000, null, 500, 60) == 60.0000`; result scale is 4.
  - `StockIT`:
    - `receiptAddsOnHandAndSetsAverage()`: receive 20,000 `DELIVERED` at 58.00, ref `DN 55120` → as manager `GET /stock` = `{onHand: 20000, committed: 0, available: 20000, oversold: 0, recountNeeded: false, avgCost: 58.0000, stockValue: 1160000.00}`; movement `RECEIPT`, `landedCost 58.0000`, `avgCostAfter 58.0000`, `createdByName` set.
    - `pickedUpAddsPickupCost()`: on hand 18,000 at 57.0000 (COST_RESET after an adjustment), receive 10,000 `PICKED_UP` 58.50 + 1.50 → `landedCost 60.0000`, `avgCost 58.0714`.
    - `receiptModeRules()`: `PICKED_UP` without `pickupCost` → 400 `INVALID_RECEIPT`; `DELIVERED` with `pickupCost 1.5` → 400 `INVALID_RECEIPT`; `purchasePrice 58.12345` → 400 `VALIDATION_FAILED`; missing `purchasePrice` → 400.
    - `receiptAfterNegativeStockResetsAverage()`: average 57, on hand driven to −300 (commit + deliver), receive 1,000 at 60 → `avgCost 60.0000`, on hand 700.
    - `receiptWithUncostedStockUsesLandedCost()`: adjust +5,000 (no cost yet) → `avgCost` null; receive 1,000 at 60 → `avgCost 60.0000`.
    - `deliveryAndAdjustmentKeepAverage()`: after deliver 2,000 and adjust −150, `avgCost` unchanged, `stockValue` = on hand × average.
    - `costResetByManagerOnly()`: manager `{avgCost: 57.5, reason: 'Go-live'}` → 200, movement `COST_RESET` with deltas 0; inventory user → 403; missing reason → 400.
    - `salesSeesNoCostFields()`: as sales, `GET /stock` has `avgCost` and `stockValue` null and `GET /stock/movements` has `purchasePrice`, `landedCost`, `avgCostAfter` null; as inventory, receipt prices present but `avgCost`, `avgCostAfter` null.
    - `receiptNeedsReference()` → 400; `salesCannotReceive()` → 403.
    - `adjustByCountedValue()`: on hand 20,000, counted 19,850 → movement delta −150, reason kept.
    - `adjustNeedsExactlyOneOfDeltaOrCount()` → 400 `INVALID_ADJUSTMENT`; `adjustWithoutReason()` → 400; `adjustBelowZero()` → 409 `NEGATIVE_STOCK`.
    - Service-level (autowire `StockService`, wrap in `TransactionTemplate`): `commitMayExceedOnHand()` (on hand 1,000, commit 1,500 → committed 1,500, `oversold 500`, `available −500`, `recountNeeded false`); `deliverMayGoNegative()` (receive 100, commit 100, adjust −60, deliver 100 → on hand −60, committed 0, `recountNeeded` true); `releaseAndReverse()` restore committed/on hand.
    - `verifyMatchesAfterMixedMovements()` → `matches == true`; after `UPDATE stock_level SET on_hand = on_hand + 1` via JDBC → `matches == false`.
    - `movementsFilterByTypesAndManilaDate()`: `?type=RECEIPT&type=COST_RESET` returns only those.
  - `StockConcurrencyIT.concurrentReceiptsKeepAverageExact()`: on hand 0; 10 threads each receive 100 L at 50 + i in their own transaction → on hand 1,000, `verify().matches`, and replaying the 10 movements in id order through `WeightedAverage.next` gives the stored `avg_cost`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(stock): stock level, movement log, costed receipts and weighted average cost`.

---

### Task 8: Price review, oversell tolerance and selling limits — backend

**Files:**
- Create: `db/migration/V5__price_review_and_settings.sql`
- Create: `com/dsdms/price/PriceReview.java`, `PriceReviewRepository.java` (`@Lock(PESSIMISTIC_WRITE) Optional<PriceReview> findOpenForUpdate()`, `Optional<PriceReview> findOpen()`), `PriceReviewService.java`, `CloseAction.java` (enum `PRICE_SET, KEPT`), `dto/PriceReviewResponse.java`
- Create: `com/dsdms/setting/AppSetting.java`, `AppSettingRepository.java`, `SettingService.java`, `SettingController.java`, `dto/ToleranceRequest.java`, `dto/ToleranceResponse.java`
- Create: `com/dsdms/stock/ApprovalReason.java` (enum `OVERSELL, PRICE_REVIEW`), `stock/SellingLimitService.java`
- Modify: `price/PriceService.java` (`create` with an effective-now change closes an open review), `price/PriceController.java`, `stock/dto/StockResponse.java` + `StockService.current()` + `StockController` (two new fields), `support/IntegrationTest.java`
- Test: `com/dsdms/price/PriceReviewIT.java`, `com/dsdms/setting/SettingIT.java`, `com/dsdms/stock/SellingLimitIT.java`

**Interfaces:**
- Produces tables: `price_review(id, opened_at timestamptz not null, opened_by_movement_id bigint not null references stock_movement, base_price_at_open numeric(12,4), avg_cost_before numeric(12,4), old_price_litres_start int not null check (>= 0), old_price_litres_remaining int not null check (remaining between 0 and start), uncosted_litres int not null default 0, closed_at, closed_by bigint references app_user, close_action text check in ('PRICE_SET','KEPT'), version)` with a partial unique index `ON price_review ((true)) WHERE closed_at IS NULL` (at most one open); `app_setting(key text primary key, value text not null, audit cols, version)` seeded with `('oversell_tolerance_litres', '0')`. Truncate `price_review`; reset the setting to `'0'`.
- Produces: `PriceReviewService`
  - `@EventListener void onFuelReceived(FuelReceivedEvent e)` — if no review is open, opens one: `old_price_litres_start = remaining = max(0, e.onHandBefore() − e.committedBefore())`, `base_price_at_open` = the current base price or null, `avg_cost_before = e.avgCostBefore()`, `uncosted_litres = e.avgCostBefore() == null ? max(0, e.onHandBefore()) : 0` (stock that had no cost and was valued at this receipt's cost, spec §4.2). If one is open, nothing changes (spec §4.4). Lock order: the caller already holds `stock_level`; this locks `price_review` second.
  - `Optional<PriceReview> lockOpen()` (MANDATORY transaction)
  - `int take(PriceReview open, int litres, boolean mustFit)` — `mustFit` and `litres > remaining` → `IllegalStateException` (callers check first); otherwise takes `min(litres, remaining)` and returns the amount taken
  - `void giveBack(Long reviewId, int litres)` — no-op unless `reviewId` is the open review; `remaining = min(start, remaining + litres)`
  - `Optional<PriceReviewResponse> current()`
  - `void closeIfOpen(CloseAction action)` (called by `PriceService.create` for an effective-now change; a scheduled change does not close it); `PriceReviewResponse keep()` — 409 `NO_PRICE_REVIEW` if none open, 409 `NO_BASE_PRICE` if no price is in force; closes with `KEPT`. Both write audit `PRICE_REVIEW` `CLOSE` with `{closeAction, basePrice}`.
  - `PriceReviewResponse(long id, Instant openedAt, String receiptReference, BigDecimal avgCostBefore, BigDecimal avgCostNow, BigDecimal basePriceAtOpen, BigDecimal basePriceNow, BigDecimal marginNow, int oldPriceLitresStart, int oldPriceLitresRemaining, int uncostedLitres)` (`marginNow = basePriceNow − avgCostNow`, null if either is null).
- Produces: `SettingService.oversellTolerance(): int`; `ToleranceResponse setOversellTolerance(ToleranceRequest r)` — `ToleranceRequest(@NotNull @Min(0) @Max(1000000) Integer litres, @NotNull Integer version)`, `ToleranceResponse(int litres, int version)`; audit `APP_SETTING` `UPDATE` before/after `{oversellToleranceLitres}`.
- Produces: `SellingLimitService`
  - `Set<ApprovalReason> check(int litres, StockLevel locked, Optional<PriceReview> open)` — `OVERSELL` if `committed + litres > onHand + tolerance`; `PRICE_REVIEW` if a review is open and `litres > remaining`. (No base-price check; that is `NO_BASE_PRICE` for everyone.)
  - `int confirmableLitres(StockLevel level, Optional<PriceReview> open)` — `max(0, min(onHand + tolerance − committed, open ? remaining : ∞))`
- Modifies `StockResponse`: adds `int confirmableLitres, boolean priceReviewOpen` (visible to all roles; no cost in them). Task 9 and Task 14 use them.
- Produces endpoints: `GET /prices/review` (MANAGEMENT; 204 when none), `POST /prices/review/keep` (MANAGEMENT), `GET /settings/oversell-tolerance`, `PUT /settings/oversell-tolerance` (MANAGEMENT).

- [ ] **Step 1: Write failing tests.**
  - `PriceReviewIT` (fixed clock; manager; current price 62.5; on hand 18,000 at 57.0000 with 5,000 committed):
    - `receiptOpensReviewWithOldPriceLitres()`: receive 10,000 at 60 → `GET /prices/review` = `{oldPriceLitresStart: 13000, oldPriceLitresRemaining: 13000, avgCostBefore: 57.0000, avgCostNow: 58.0714, basePriceNow: 62.5000, marginNow: 4.4286}`, `receiptReference` = the receipt's.
    - `uncostedStockIsReported()`: average empty, adjust +5,000, receive 1,000 at 60 → review `uncostedLitres 5000`.
    - `secondReceiptKeepsOldPriceLitres()`: two receipts → still 13,000; `avgCostNow` reflects both.
    - `oversoldStockGivesZeroOldPriceLitres()`: committed > on hand before the receipt → start 0.
    - `settingPriceNowClosesReview()`: POST `/prices` effective now (same value is fine) → `GET /prices/review` 204; audit `PRICE_REVIEW`/`CLOSE` `closeAction PRICE_SET`. Scheduling a future change leaves it open.
    - `keepClosesReview()`; `keepWithoutReviewIs409()` (`NO_PRICE_REVIEW`); `keepWithoutAnyPriceIs409()` (`NO_BASE_PRICE`).
    - `reviewStaysOpenAcrossMidnight()`: move the clock to the next Manila day → still open.
    - `salesCannotSeeReview()` → 403.
    - `giveBackIsCappedAtStart()` (service level): take 5,000 then give back 9,000 → remaining 13,000.
  - `SettingIT`: `toleranceDefaultsToZero()`; `managerSetsTolerance()` (audit row); `salesCannotSetTolerance()` → 403; `negativeToleranceIs400()`.
  - `SellingLimitIT` (service level): on hand 1,000, committed 0, tolerance 0 → `check(1000)` empty, `check(1001)` = `{OVERSELL}`; tolerance 500 → `check(1500)` empty; with a review open and 300 remaining → `check(301)` = `{PRICE_REVIEW}` even when the tolerance would allow it; both at once → both reasons; `confirmableLitres` matches each case; `GET /stock` as sales shows `confirmableLitres` and `priceReviewOpen`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(price): price review after receipts, oversell tolerance, selling limits`.

---

### Task 9: Inventory — front end (S10)

**Files:**
- Create: `frontend/src/app/features/inventory/stock.api.ts`, `inventory.page.ts|html|scss`, `receive-dialog.component.ts|html`, `adjust-dialog.component.ts|html`, `cost-reset-dialog.component.ts|html`
- Modify: `app.routes.ts` (`inventory`, all roles), `shell/menu.ts` (`Inventory`, icon `local_gas_station`), `core/http-error.interceptor.ts` (`INVALID_ADJUSTMENT`, `NEGATIVE_STOCK`, `INVALID_RECEIPT`)
- Test: `inventory.page.spec.ts`, `receive-dialog.component.spec.ts`, `adjust-dialog.component.spec.ts`, `stock.api.spec.ts`

**Interfaces:**
- Consumes: Task 7/8 endpoints. Produces `StockApi` — `current()`, `movements(filter: {types?: MovementType[]; from?; to?; page?; size?})`, `receive(req)`, `adjust(req)`, `resetCost(avgCost, reason)`, `verify()`. Tasks 10, 14, 15, 16 use `StockApi.current()`; Task 10 uses `movements`.
- Screen per 04 S10 (as amended): totals bar with on hand, committed, available, an amber **Oversold N L** chip when `oversold > 0`, a red "Recount needed" chip when `recountNeeded`; average cost and stock value when present in the response (Management). Receive / Adjust buttons for INVENTORY/MANAGEMENT; **Set average cost** for MANAGEMENT. Receive dialog: litres, reference, notes, mode radio **Delivered by supplier** / **Picked up**, purchase price per litre, pickup cost per litre (shown and required only for Picked up), live line "Landed cost 60.0000 /L". Log table with type and date filters and paging; cost columns (purchase, pickup, landed) shown only when the response carries them; average-after column only for MANAGEMENT. "Check against log" button (MANAGEMENT).

- [ ] **Step 1: Write failing tests:** `showsTotalsAndLog()`; `oversoldChipWhenOversold()`; `recountChipOnlyWhenNegative()`; `salesSeesNoButtonsAndNoCost()`; `receiveDialogPickedUpRequiresPickupCost()`; `receiveDialogDeliveredSendsNoPickupCost()` (body `{litres: 20000, reference: 'DN 55120', mode: 'DELIVERED', purchasePrice: 58}` without `pickupCost`); `receiveDialogShowsLandedCost()` (58.5 + 1.5 → `60.0000`); `costResetOnlyForManagement()`; `adjustDialogSendsCountedValue()` (body `{countedOnHand: 19850, reason: 'Dip check'}`, no `deltaLitres`); `adjustDialogRequiresReason()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): inventory screen with costed receipts`.

---

### Task 10: Base price and cost — front end (S4 Management additions)

**Files:**
- Modify: `frontend/src/app/features/prices/prices.api.ts`, `prices.page.ts|html|scss` (title "Base price and cost")
- Create: `frontend/src/app/features/prices/cost-panel.component.ts|html|scss`
- Test: `features/prices/cost-panel.component.spec.ts`, `prices.api.spec.ts`

**Interfaces:**
- Consumes: Task 8 endpoints; `StockApi.current()`, `StockApi.movements({types: ['RECEIPT','COST_RESET']})` (Task 9); `PricesApi` (Task 4).
- Produces: `PricesApi` gains `review(): Observable<PriceReviewResponse | null>` (204 → null), `keep(): Observable<PriceReviewResponse>`, `tolerance(): Observable<{litres: number; version: number}>`, `setTolerance(litres: number, version: number)`. Task 15 and Task 16 use `review()`.
- `CostPanelComponent` (MANAGEMENT only, above the price list, per 04 S4 additions): review banner "Fuel received {formatManila(openedAt)} ({receiptReference}). Review the base price." when a review is open, plus, when `uncostedLitres > 0`, "5,000 L already in stock had no cost and were valued at this receipt's cost. Use Set average cost (Inventory screen) if that is wrong."; average cost now (and "was" when a review is open), current base price, margin per litre (`formatPrice`), old-price litres left; **Keep current price** button (only with an open review); oversell tolerance field + Save; cost history table (date, type, litres, landed cost, average after, reference/reason, by). Changing the price effective now refreshes the panel (the backend closes the review).

- [ ] **Step 1: Write failing tests:** `uncostedWarningShown()`; `showsCostAndMargin()` (stock `avgCost 58.0714`, current price 62.5 → margin `4.4286`); `bannerAndKeepOnlyWithOpenReview()`; `keepPostsAndHidesBanner()`; `toleranceSaveSendsVersion()`; `hiddenForSales()`; `costHistoryRequestsReceiptsAndResets()` (`GET /api/v1/stock/movements?type=RECEIPT&type=COST_RESET&page=0&size=50`).
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): cost, margin, price review and oversell tolerance on the price screen`.

---

### Task 11: Orders — backend core (create, edit NEW, confirm within selling limits, cancel, invoice, list)

**Files:**
- Create: `db/migration/V6__sales_order.sql`
- Create: `com/dsdms/common/NumberSequenceService.java`
- Create: `com/dsdms/order/SalesOrder.java`, `OrderStatus.java`, `DeliveryStatus.java`, `PaymentStatus.java`, `OrderType.java`, `PaymentMethod.java`, `Stage.java`, `SalesOrderRepository.java` (`@Lock(PESSIMISTIC_WRITE) Optional<SalesOrder> findForUpdate(long id)`), `OrderService.java`, `OrderController.java`, `dto/OrderRequest.java`, `dto/OrderResponse.java`, `dto/OrderSummary.java`, `dto/ConfirmRequest.java`, `dto/ReasonRequest.java`, `dto/InvoiceRequest.java`, `dto/VersionRequest.java`
- Modify: `common/ApiException.java` + `common/GlobalExceptionHandler.java` (optional extra problem properties), `stock/StockService.java` (`movements` fills `orderNo`), `support/IntegrationTest.java`
- Test: `com/dsdms/common/NumberSequenceIT.java`, `com/dsdms/order/OrderIT.java`, `com/dsdms/order/OrderConcurrencyIT.java`

**Interfaces:**
- Produces table `sales_order` per 03 §5 (as amended by D33) **minus the M2/M3 columns** (`scheduled_date`, `truck_id`, `driver_id`, `completed_at` come with M2/M3): `order_type text not null default 'STANDARD'`, `quantity_litres int`, `payment_term`, `postpaid_days`, `expected_payment_method` (`CASH`,`CHEQUE`,`BANK_TRANSFER`,`OTHER`), `invoice_requested boolean not null default false`, `invoice_no`, `invoice_date`, `order_status` (`NEW`,`AWAITING_APPROVAL`,`CONFIRMED`,`CANCELLED`,`COMPLETED`), `delivery_status`, `payment_status not null default 'UNPAID'`, price snapshot columns, `price_overridden boolean not null default false`, `price_override_reason text`, `approval_reasons text[]`, `submitted_at/_by`, `approved_at/_by`, `review_id bigint references price_review`, `old_price_litres_taken int not null default 0 check (>= 0)`, `total_amount`, `amount_paid numeric(14,2) not null default 0`, `payment_due_date`, `confirmed_at/_by`, `delivered_at/_by`, `cancelled_at/_by`, `cancel_reason`, `notes`, audit cols, version. CHECKs: enum values; `order_type <> 'STANDARD' OR quantity_litres > 0`; confirmed ⇔ has a delivery status ⇔ priced: `(confirmed_at IS NULL) = (delivery_status IS NULL)` and `order_type <> 'STANDARD' OR (confirmed_at IS NULL) = (unit_price IS NULL)` and the same for `total_amount` and `base_price_id` (FK → `base_price`; there is no `price_date` column, D34); `price_overridden OR unit_price IS NULL OR unit_price = base_price + price_adjustment`; `price_overridden = (price_override_reason IS NOT NULL)`; `order_status NOT IN ('NEW','AWAITING_APPROVAL') OR confirmed_at IS NULL`; `(order_status = 'AWAITING_APPROVAL') = (submitted_at IS NOT NULL)`; `(order_status = 'CANCELLED') = (cancelled_at IS NOT NULL)`; `amount_paid <= coalesce(total_amount, 0)`; `(delivered_at IS NOT NULL) = (delivery_status = 'DELIVERED')`. Indexes on `customer_id`, `order_status`, `created_at`, `requested_delivery_date`. Add FK `stock_movement.order_id → sales_order(id)`. (Approval columns are used from Task 12; they ship here so there is one order migration.)
- Produces: `ApiException(HttpStatus status, String code, String detail, Map<String,Object> properties)` — the handler copies `properties` onto the `ProblemDetail`.
- Produces: `NumberSequenceService.next(String prefix, LocalDate day): int` — `INSERT INTO number_sequence … ON CONFLICT (prefix, seq_date) DO UPDATE SET last_value = number_sequence.last_value + 1 RETURNING last_value`; `MANDATORY` transaction. Order number `SO-` + `yyMMdd` (Manila date) + `-` + `%04d`.
- Produces: `Stage` enum with business labels (01 §1, payment stages wait for M3): `NEW` ("New"), `AWAITING_APPROVAL` ("Awaiting approval"), `CONFIRMED` ("Confirmed"), `FOR_DELIVERY` ("For Delivery Schedule": CONFIRMED and delivery ≠ DELIVERED), `DELIVERED` ("Customer Received": delivery DELIVERED, status ≠ CANCELLED), `COMPLETED`, `CANCELLED`. `Stage.of(SalesOrder)` gives the single display stage (NEW, AWAITING_APPROVAL, FOR_DELIVERY, DELIVERED, COMPLETED, CANCELLED).
- Produces: `OrderService`
  - `OrderResponse create(OrderRequest req, boolean management)` — customer must be active, address via `requireActiveAddress`; `order_status NEW`, `payment_status UNPAID`; audit `SALES_ORDER` `CREATE`. If `req.confirm()` is true, confirms in the same transaction (all or nothing: a failed confirm saves nothing)
  - `OrderResponse update(long id, OrderRequest req)` — NEW: all fields except the customer (customer is fixed; cancel and re-enter). CONFIRMED is Task 13. Other states → 409 `INVALID_ORDER_STATE`
  - `OrderResponse confirm(long id, ConfirmRequest req, boolean management)` — the controller passes `management` = caller has `ROLE_MANAGEMENT`. In order (lock order: order → `stock_level` → `price_review`): lock order, must be NEW; price = `PriceService.requireCurrent()` + customer's current adjustment; if `unitPrice.compareTo(req.expectedUnitPrice()) != 0` → 409 `PRICE_CHANGED` ("The price is now 63.0000 per litre (was 62.5000). Check and confirm again."); `level = StockService.lockLevel()`, `open = PriceReviewService.lockOpen()`; unless `management`, `reasons = SellingLimitService.check(qty, level, open)` non-empty → 409 `APPROVAL_REQUIRED`, property `reasons` (array of `ApprovalReason` names), detail in words without cost: OVERSELL "Needs Management approval: 4,000 L beyond stock." (litres = `committed + qty − onHand`), PRICE_REVIEW "Needs Management approval: fuel was received and the new price is not set yet (9,000 L left at the current price)." (both sentences when both); nothing changes. Then `StockService.commit`; if a review is open, `taken = PriceReviewService.take(open, qty, !management)` and set `review_id`, `old_price_litres_taken`; set snapshot fields (`base_price_id`, `base_price`, `price_adjustment`, `unit_price`), `total_amount` (HALF_UP), `delivery_status UNSCHEDULED`, `confirmed_at/_by`; PREPAID → `payment_due_date = requested_delivery_date`; audit `CONFIRM`
  - `OrderResponse cancel(long id, ReasonRequest req)` — NEW, AWAITING_APPROVAL, or CONFIRMED and not DELIVERED; CONFIRMED → `StockService.release` and `PriceReviewService.giveBack(review_id, old_price_litres_taken)`; audit `CANCEL`
  - `OrderResponse setInvoice(long id, InvoiceRequest req)` — not CANCELLED; audit `INVOICE`
  - `OrderResponse get(long id)`; `PageResponse<OrderSummary> list(Stage stage, Long customerId, LocalDate from, LocalDate to, String q, int page, int size)` — `from/to` filter `requested_delivery_date`; `q` matches order no or customer name; newest first
- Produces DTOs: `OrderRequest(@NotNull Long customerId, @NotNull Long deliveryAddressId, @NotNull @Positive Integer quantityLitres, @NotNull LocalDate requestedDeliveryDate, @NotNull PaymentTerm paymentTerm, Integer postpaidDays, @NotNull PaymentMethod expectedPaymentMethod, boolean invoiceRequested, @Size(max=1000) String notes, boolean confirm, boolean submit, BigDecimal expectedUnitPrice, Integer version)` (POSTPAID rule as customers: 400 `POSTPAID_DAYS_REQUIRED`; `confirm` true needs `expectedUnitPrice`; `confirm` and `submit` both true → 400 `VALIDATION_FAILED`; `submit` is implemented in Task 12); `ConfirmRequest(@NotNull BigDecimal expectedUnitPrice, @NotNull Integer version)`; `ReasonRequest(@NotBlank @Size(max=500) String reason, @NotNull Integer version)`; `InvoiceRequest(@NotBlank @Size(max=50) String invoiceNo, @NotNull LocalDate invoiceDate, @NotNull Integer version)`; `VersionRequest(@NotNull Integer version)`; `OrderSummary(id, orderNo, customerId, customerName, quantityLitres, requestedDeliveryDate, Stage stage, OrderStatus orderStatus, DeliveryStatus deliveryStatus, PaymentStatus paymentStatus, BigDecimal totalAmount, BigDecimal balance)`; `OrderResponse` = every `sales_order` field except `review_id` and `old_price_litres_taken`, plus `customerCode, customerName, deliveryAddressLabel, deliveryAddress, stage, balance, confirmedByName, deliveredByName, cancelledByName, createdByName, submittedByName, approvedByName`.
- Produces endpoints: `GET /orders`, `GET /orders/{id}` (all roles); `POST /orders`, `PUT /orders/{id}`, `POST /orders/{id}/confirm`, `POST /orders/{id}/cancel` (SALES, MANAGEMENT); `PUT /orders/{id}/invoice` (SALES, PAYMENTS, MANAGEMENT).

- [ ] **Step 1: Write failing tests.** `NumberSequenceIT.sequencePerDayStartsAtOne()` (two calls same day → 1, 2; next day → 1). `OrderIT` (fixed clock; seed manager, sales, inventory users, a customer with adjustment −0.5, current price 62.5, 10,000 L received at 58 and the resulting review closed with Keep, tolerance 0):
  - `createNewOrder()`: → 201, `orderNo` `SO-261129-0001`, stage `NEW`, no price fields; audit `CREATE`.
  - `confirmLocksPriceAndCommitsStock()`: sales confirms with `expectedUnitPrice 62.0`, 5,000 L → `unitPrice 62.0000`, `totalAmount 310000.00`, `deliveryStatus UNSCHEDULED`; `GET /stock` committed 5,000; movement `COMMIT` with `orderId`.
  - `confirmRefusesWhenQuoteChanged()`: manager sets 63 effective now after the quote → confirm with 62.0 → 409 `PRICE_CHANGED`, order still NEW, committed 0.
  - `laterPriceChangeDoesNotChangeConfirmedOrder()`: confirm, then manager sets 70 effective now → order still 62.0000 and `basePriceId` the old change.
  - `confirmWithoutPriceIs409ForEveryone()` (no price ever set → `NO_BASE_PRICE` for sales and manager); `confirmTwiceIs409()` (`INVALID_ORDER_STATE`).
  - `salesBeyondStockNeedsApproval()`: 10,001 L → 409 `APPROVAL_REQUIRED`, `reasons == ["OVERSELL"]`, detail contains `1 L beyond stock`, order NEW, committed 0, no cost figure in the body.
  - `salesWithinToleranceConfirms()`: tolerance 2,000 → 11,500 L confirms; `GET /stock` `oversold 1500`; a second order of 600 L → `APPROVAL_REQUIRED` (tolerance is on the total).
  - `managerConfirmsBeyondStock()`: manager confirms 15,000 L → 200, oversold 5,000.
  - `salesDuringPriceReviewLimitedToOldPriceLitres()`: commit 4,000, receive 1,000 (old-price litres 6,000) → sales 6,001 L → 409 `reasons == ["PRICE_REVIEW"]`; 6,000 L confirms; review remaining 0; next 1 L → `PRICE_REVIEW`.
  - `managerConfirmDuringReviewTakesWhatIsLeft()`: remaining 500, manager confirms 2,000 → 200, `old_price_litres_taken == 500`, remaining 0.
  - `cancelGivesBackOldPriceLitres()`: sales confirms 3,000 during the review → remaining 3,000; cancel → 6,000; after the review is closed, cancelling another such order changes nothing.
  - `createAndConfirmIsAllOrNothing()`: `confirm: true` with 20,000 L as sales → 409 `APPROVAL_REQUIRED`, no order row.
  - `totalRoundsHalfUp()`: price 62.0050, adjustment 0, 3 L → `totalAmount 186.02`.
  - `scheduledPriceAndManilaDateAfterMidnight()`: 62.5 in force, 64 scheduled from `2026-11-30T00:00:00+08:00`; clock `2026-11-29T15:59:00Z` → unit price 62.5000, `orderNo` starts `SO-261129-`; clock `2026-11-29T16:30:00Z` → 64.0000 and `SO-261130-` (customer adj 0).
  - `prepaidGetsDueDateOnConfirm()`.
  - `addressOfOtherCustomerIs400()` (`ADDRESS_MISMATCH`); `inactiveCustomerIs409()`.
  - `cancelConfirmedReleasesStock()`: committed back to 0, movement `RELEASE`, reason stored; `cancelNeedsReason()`; `cancelCancelledIs409()`.
  - `editNewOrder()`: quantity and notes change; `version` bumps; stale version → 409.
  - `deliveryUserCannotCreate()` → 403; `paymentsCanSetInvoice()` → 200.
  - `listFiltersByStage()`: one NEW, one confirmed, one cancelled → `stage=FOR_DELIVERY` returns only the confirmed one.
  - `OrderConcurrencyIT.concurrentConfirmsOfLastLitres()`: 1,000 L on hand, tolerance 0, two NEW orders of 600 L confirmed by sales from two threads → one 200, one 409 `APPROVAL_REQUIRED`; committed 600.
  - `OrderConcurrencyIT.concurrentConfirmsDuringReviewNeverExceedOldPriceLitres()`: old-price litres 1,000, ample stock, five sales confirms of 300 L in parallel → exactly 3 succeed, remaining 100.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(order): create, confirm within selling limits, cancel, invoice, list`.

---

### Task 12: Orders — backend approval (submit, approve with optional price, return, withdraw)

**Files:**
- Modify: `order/OrderService.java`, `order/OrderController.java`
- Create: `order/dto/ApproveRequest.java`
- Test: `com/dsdms/order/OrderApprovalIT.java`

**Interfaces:**
- Consumes: Task 11 `OrderService.confirm` internals (extract the shared "price, lock, commit, take" part into one private method used by confirm and approve), `SellingLimitService`, `PriceReviewService`.
- Produces in `OrderService`:
  - `OrderResponse submit(long id, VersionRequest req)` — NEW only (else 409 `INVALID_ORDER_STATE`); 409 `NO_BASE_PRICE` if no price is in force; locks `stock_level` and review, computes `SellingLimitService.check`; empty → 409 `APPROVAL_NOT_NEEDED` ("This order can be confirmed now."); else `AWAITING_APPROVAL`, `approval_reasons`, `submitted_at/_by`; no stock, no price; audit `SUBMIT` with the reasons. `create` with `submit: true` does the same in one transaction (all or nothing).
  - `OrderResponse approve(long id, ApproveRequest req)` — MANAGEMENT; NEW or AWAITING_APPROVAL; same as a Management confirm (no limits). `ApproveRequest(BigDecimal expectedUnitPrice, @Positive @Digits(integer=8,fraction=4) BigDecimal unitPrice, @Size(max=500) String reason, @NotNull Integer version)`: with `unitPrice` → `reason` required (400 `VALIDATION_FAILED`), `price_overridden = true`, `price_override_reason`, the quote check is skipped, base price and adjustment still snapshotted; without `unitPrice` → `expectedUnitPrice` required and checked (`PRICE_CHANGED`). Sets `approved_at/_by` and `confirmed_at/_by`, keeps `approval_reasons`; audit `APPROVE` with `{unitPrice, priceOverridden, reason}`.
  - `OrderResponse returnToSales(long id, ReasonRequest req)` — MANAGEMENT; AWAITING_APPROVAL → NEW; clears `approval_reasons`, `submitted_at/_by`; audit `RETURN` with the reason.
  - `OrderResponse withdraw(long id, VersionRequest req)` — SALES, MANAGEMENT; AWAITING_APPROVAL → NEW; audit `WITHDRAW`.
  - `cancel` from AWAITING_APPROVAL clears `submitted_at` as the CHECK requires.
- Produces endpoints: `POST /orders/{id}/submit`, `/withdraw` (SALES, MANAGEMENT); `POST /orders/{id}/approve`, `/return` (MANAGEMENT); `GET /orders?stage=AWAITING_APPROVAL` works through `Stage`.

- [ ] **Step 1: Write failing tests** in `OrderApprovalIT` (setup as `OrderIT`):
  - `submitBeyondStock()`: 12,000 L → `AWAITING_APPROVAL`, `approvalReasons == ["OVERSELL"]`, committed unchanged, no price; audit `SUBMIT`.
  - `submitWhenNotNeededIs409()` (`APPROVAL_NOT_NEEDED`); `submitWithoutPriceIs409()` (`NO_BASE_PRICE`).
  - `createWithSubmitIsAllOrNothing()`.
  - `managerApprovesAtQuote()`: → CONFIRMED, `unitPrice 62.0000`, `priceOverridden false`, committed +12,000, `oversold 2000`, `approvedByName` set.
  - `managerApprovesWithOwnPrice()`: `unitPrice 63.25, reason 'Short stock; next load dearer'` → `unitPrice 63.2500`, `priceOverridden true`, `basePrice 62.5000`, `priceAdjustment -0.5000`; audit `APPROVE`.
  - `ownPriceNeedsReason()` → 400; `approveAtQuoteChecksPriceChanged()` → 409 `PRICE_CHANGED`.
  - `managerApprovesNewOrderDirectly()`: NEW order, `approve` with a unit price → CONFIRMED.
  - `salesCannotApprove()` → 403; `returnNeedsReasonAndGoesBackToNew()`; `salesWithdraws()`; `editWhileAwaitingIs409()`; `cancelWhileAwaiting()`.
  - `listAwaitingApproval()`: `stage=AWAITING_APPROVAL` returns only those.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(order): Management approval with optional unit price`.

---

### Task 13: Orders — backend corrections, Mark delivered, history

**Files:**
- Modify: `order/OrderService.java`, `order/OrderController.java`
- Create: `order/dto/HistoryEntry.java`, `audit/AuditQueryService.java` (shared with Task 17), `audit/dto/AuditEntry.java`
- Test: `com/dsdms/order/OrderCorrectionIT.java`, `com/dsdms/order/OrderDeliveryIT.java`

**Interfaces:**
- Produces in `OrderService`:
  - `update(long id, OrderRequest req, boolean management)` for CONFIRMED and not DELIVERED (D16): quantity, address, requested date, payment terms/days, expected method, invoice requested, notes; price stays locked (including an overridden one), `total_amount` recomputed from the locked `unit_price`. Quantity up by `diff`: lock `stock_level` and review; unless `management`, `SellingLimitService.check(diff, …)` non-empty → 409 `APPROVAL_REQUIRED` ("Ask Management to make this change.", property `reasons`), nothing changes; `StockService.commit(diff)`; if a review is open: if `review_id` ≠ the open review, set `review_id` to it and `old_price_litres_taken = 0`; take `diff` (`mustFit = !management`) and add to `old_price_litres_taken`. Quantity down by `diff`: `release(diff)`; give back `min(diff, old_price_litres_taken)` and subtract it. PREPAID → due date follows the requested date; audit `UPDATE`. DELIVERED/CANCELLED → 409 `INVALID_ORDER_STATE`
  - `OrderResponse markDelivered(long id, VersionRequest req)` — CONFIRMED and not DELIVERED (D14: no truck/driver in M1); `StockService.deliver`; `delivery_status DELIVERED`, `delivered_at/_by`; due date: COD → delivered date (Manila), POSTPAID → delivered date + days, PREPAID unchanged; audit `DELIVER`
  - `OrderResponse undoDelivered(long id, ReasonRequest req)` — DELIVERED and CONFIRMED; `StockService.reverseDelivery`; `delivery_status UNSCHEDULED` (M1 has no scheduling; M2 changes this to SCHEDULED when a schedule exists); clears `delivered_at/_by`; COD/POSTPAID due date → null; audit `UNDO_DELIVERY` with the reason
  - `List<HistoryEntry> history(long id)` — `HistoryEntry(Instant at, String action, String byName, Map<String,Object> before, Map<String,Object> after)` oldest first, from `AuditQueryService.forEntity("SALES_ORDER", id)`
- Produces: `AuditQueryService.forEntity(String entityType, long entityId): List<AuditEntry>`; `AuditEntry(long id, String entityType, long entityId, String action, Long changedBy, String changedByName, Instant changedAt, JsonNode before, JsonNode after)`.
- Produces endpoints: `POST /orders/{id}/deliver` (DELIVERY, MANAGEMENT), `POST /orders/{id}/undo-delivery` (MANAGEMENT), `GET /orders/{id}/history` (all roles).

- [ ] **Step 1: Write failing tests.** `OrderCorrectionIT`: `raiseQuantityCommitsDifference()` (5,000 → 6,000: committed +1,000, one `COMMIT` of 1,000, total recomputed at the locked price even after a base price change); `salesRaiseBeyondToleranceIs409AndChangesNothing()` (`APPROVAL_REQUIRED`, detail "Ask Management to make this change."); `managerRaiseBeyondStockAllowed()`; `raiseDuringReviewTakesOldPriceLitres()`; `lowerQuantityReleasesAndGivesBack()`; `overriddenPriceStaysOnEdit()`; `editDeliveredIs409()`; `editCancelledIs409()`; `prepaidDueDateFollowsRequestedDate()`. `OrderDeliveryIT`: `deliverDeductsStock()` (on hand −5,000 and committed −5,000, movement `DELIVERY`, `avgCostAfter` = the average); `deliverMayTakeOnHandNegative()` (`recountNeeded`); `codDueDateIsDeliveryDate()`; `postpaidDueDateIsDeliveryPlusDays()`; `salesCannotDeliver()` → 403; `deliverNewOrderIs409()`; `deliverAwaitingApprovalIs409()`; `undoRestoresStockAndClearsDueDate()` (manager only, reason needed, movement `DELIVERY_REVERSAL`); `historyListsEveryStepWithNames()` (create, submit, approve, deliver → 4 entries, actions `CREATE`,`SUBMIT`,`APPROVE`,`DELIVER`, `byName` = full names).
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(order): confirmed-order edits within limits, Mark delivered, undo, history`.

---

### Task 14: Orders list and New/edit order — front end (S7, S8)

**Files:**
- Create: `frontend/src/app/features/orders/orders.api.ts`, `orders.page.ts|html|scss` (S7), `order-form.page.ts|html|scss` (S8, routes `orders/new` and `orders/:id/edit`), `stage.ts`
- Modify: `app.routes.ts` (`orders` all roles; `orders/new`, `orders/:id/edit` SALES, MANAGEMENT), `shell/menu.ts` (`Orders`, icon `receipt_long`), `core/http-error.interceptor.ts` (`NO_BASE_PRICE`, `PRICE_CHANGED`, `APPROVAL_REQUIRED`, `APPROVAL_NOT_NEEDED`, `ADDRESS_MISMATCH`, `CUSTOMER_INACTIVE`, `INVALID_ORDER_STATE`)
- Test: `orders.page.spec.ts`, `order-form.page.spec.ts`, `orders.api.spec.ts`, `stage.spec.ts`

**Interfaces:**
- Consumes: Task 11–13 endpoints; `CustomersApi.list/get/quote`, `CustomerDialogComponent`, `AddressDialogComponent` (Task 6); `StockApi.current()` (Task 9); `shared/format.ts` (Task 4).
- Produces: `OrdersApi` — `list(filter)`, `get(id)`, `create(req)`, `update(id, req)`, `confirm(id, expectedUnitPrice, version)`, `submit(id, version)`, `approve(id, req: {expectedUnitPrice?: number; unitPrice?: number; reason?: string; version: number})`, `returnToSales(id, reason, version)`, `withdraw(id, version)`, `cancel(id, reason, version)`, `setInvoice(id, invoiceNo, invoiceDate, version)`, `deliver(id, version)`, `undoDelivery(id, reason, version)`, `history(id)`. `stage.ts`: `STAGE_LABELS: Record<Stage, string>` with the business names (`New`, `Awaiting approval`, `Confirmed`, `For Delivery Schedule`, `Customer Received`, `Completed`, `Cancelled`).
- S7 per 04: stage filter (business names, incl. Awaiting approval), customer search, requested-date range, paging; row click → `/orders/:id`.
- S8 per 04 (as amended): customer autocomplete (+ New customer → `CustomerDialogComponent`, then selected), address select of active addresses (+ Add address), quantity with live "Available now: 35,500 L", date, terms defaulted from the customer (days only for POSTPAID), method, invoice requested, notes; live quote panel from `quote(customerId)` (base, adjustment, unit price, total = HALF_UP of unit × qty). Buttons: "Save as New" and either **"Save and Confirm"** (sends `confirm: true, expectedUnitPrice: <quoted>`) or, for a non-Management user when `quantity > stock.confirmableLitres`, **"Submit for approval"** (sends `submit: true`) with the reason in words: "Beyond what can be sold without approval" when over stock + tolerance, "Fuel was received and the new price is not set yet" when `priceReviewOpen` limits it. Management always sees "Save and Confirm", with an amber note "N L beyond stock" when over stock. No price today → both confirm and submit disabled, reason shown. On `PRICE_CHANGED`: refresh the quote, show the message inline, let the user press again. On `APPROVAL_REQUIRED` (stock moved meanwhile): show the detail and switch the button to Submit for approval. Edit mode: customer read-only; for a CONFIRMED order the price panel shows the locked price and only "Save" is offered; Sales raising the quantity may get `APPROVAL_REQUIRED` shown inline.

- [ ] **Step 1: Write failing tests:** `stage.spec` labels; `orders.page.spec` `filtersByStage()` (`GET /api/v1/orders?stage=FOR_DELIVERY&page=0&size=50`); `order-form.page.spec` `quoteAndTotal()` (quote 62.0, qty 5000 → shows `₱310,000.00`), `confirmDisabledWithoutPrice()`, `salesBeyondConfirmableSeesSubmit()` (`confirmableLitres 3000`, qty 4000 → "Submit for approval", body has `submit: true`), `priceReviewReasonShown()`, `managementAlwaysConfirmsWithNote()`, `saveAndConfirmSendsExpectedPrice()`, `priceChangedRefreshesQuote()`, `approvalRequiredSwitchesToSubmit()`, `termsDefaultFromCustomer()`, `confirmedOrderEditShowsLockedPrice()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): orders list and new/edit order with submit for approval`.

---

### Task 15: Order detail — front end (S9) with the approval panel

**Files:**
- Create: `frontend/src/app/features/orders/order-detail.page.ts|html|scss`, `reason-dialog.component.ts|html` (reused for cancel, return and undo), `approval-panel.component.ts|html|scss`, `timeline.ts`
- Modify: `app.routes.ts` (`orders/:id`), `features/customers/customer-detail.page.*` (Orders tab = `OrdersApi.list({customerId})`)
- Test: `order-detail.page.spec.ts`, `approval-panel.component.spec.ts`, `timeline.spec.ts`

**Interfaces:**
- Consumes: `OrdersApi` (Task 14), `StockApi.current()` (Task 9), `PricesApi.review()` (Task 10), `CustomersApi.quote()` (Task 6).
- Produces: `timeline.ts` `describe(entry: HistoryEntry): string` — `CREATE` → "Created (New)", `SUBMIT` → "Submitted for approval: beyond stock" / "…: new price not set" (from the reasons), `APPROVE` → "Approved @ 62.0000" or "Approved @ 63.2500 (price set by Management: <reason>)", `RETURN` → "Returned to Sales: <reason>", `WITHDRAW` → "Withdrawn from approval", `CONFIRM` → "Confirmed @ 62.0000", `UPDATE` → "Edited: quantity 5,000 → 6,000 L" (lists changed fields among quantity, address, requested date, terms, notes), `CANCEL` → "Cancelled: <reason>", `INVOICE` → "Invoice 004512 dated 27 Nov 2026", `DELIVER` → "Delivered", `UNDO_DELIVERY` → "Delivery undone: <reason>".
- `ApprovalPanelComponent` (MANAGEMENT; on AWAITING_APPROVAL orders, and from the Confirm dialog on NEW orders as "Set unit price"): quantity, available, shortfall (`max(0, committed + qty − onHand)`), old-price litres left (when a review is open), average cost, base price, adjustment, quoted unit price and margin per litre at that price; optional "Set unit price" field + reason (required when set); **Approve** and **Return to Sales** (reason dialog).
- Screen per 04 S9, minus schedule/truck (M2) and payments (M3): header with the three statuses (plus "Price set by Management" when overridden), litres × unit price = total, paid/balance, terms and due date, address and requested date, invoice no/date form (SALES, PAYMENTS, MANAGEMENT; not when cancelled), timeline. Buttons by role and state: Edit (SALES/MGMT, NEW or CONFIRMED-undelivered), Confirm (NEW; uses a fresh quote and shows it in a confirm dialog; for Sales beyond the limits it becomes Submit for approval as on S8), Withdraw (SALES/MGMT, AWAITING_APPROVAL), Cancel (SALES/MGMT, reason), Mark delivered (DELIVERY/MGMT, CONFIRMED undelivered, confirm dialog, with a warning when on hand < quantity), Undo delivered (MGMT, reason). Sales sees the approval reasons in words, never cost.

- [ ] **Step 1: Write failing tests:** `timeline.spec` one case per action; `order-detail.page.spec` `buttonsForDeliveryUserOnConfirmedOrder()` (only Mark delivered), `buttonsForSalesOnNewOrder()` (Edit, Confirm, Cancel), `salesOnAwaitingSeesWithdrawAndReasonNoCost()`, `undoOnlyForManagement()`, `cancelSendsReason()`, `invoiceFormHiddenWhenCancelled()`, `deliverWarnsWhenStockShort()`; `approval-panel.component.spec` `showsShortfallCostAndMargin()`, `approveAtQuoteSendsExpectedPrice()`, `ownPriceRequiresReason()`, `returnSendsReason()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): order detail with approval, actions and timeline`.

---

### Task 16: Dashboard (S3, M1 tiles)

**Files:**
- Create: `com/dsdms/dashboard/DashboardService.java`, `DashboardController.java`, `dto/DashboardResponse.java`
- Create: `frontend/src/app/features/dashboard/dashboard.api.ts`, `dashboard.page.ts|html|scss`
- Modify: `app.routes.ts` (the `''` child loads `DashboardPage`), delete `features/home/` (and its references), `shell/menu.ts` (`Home` → `Dashboard`, icon `dashboard`)
- Test: `com/dsdms/dashboard/DashboardIT.java`, `dashboard.page.spec.ts`

**Interfaces:**
- Produces: `GET /api/v1/dashboard` (any signed-in user) → `DashboardResponse(LocalDate today, PriceTile price, StockResponse stock, PriceReviewResponse priceReview, Long awaitingApproval, OrdersToday ordersToday, Integer myOpenNewOrders, Alerts alerts)`; `PriceTile(BigDecimal current, Instant since, BigDecimal nextPrice, Instant nextFrom, BigDecimal avgCost, BigDecimal margin)` (`next*` = the first of `PriceService.scheduled()`, null when none; `current` null when no price yet); `OrdersToday(long newCount, long awaitingApproval, long confirmed, long delivered, long cancelled)` — orders **created** today (Manila), by current state; `Alerts(long stockAdjustmentsToday, boolean recountNeeded, int oversold)`. Visibility: `price` and `stock` for everyone (through `CostVisibility`; `avgCost`/`margin` null unless MANAGEMENT); `priceReview` and `awaitingApproval` (all orders in that state, any day) for MANAGEMENT; `ordersToday` for SALES and MANAGEMENT; `myOpenNewOrders` (NEW or AWAITING_APPROVAL orders created by the caller, any day) for SALES; `alerts` for INVENTORY and MANAGEMENT. Hidden tiles are `null`.
- Screen per 04 S3 (M1 rows, as amended): red banner "No base price has been set yet." with "Set the price" (MANAGEMENT → `/prices`); amber price-review banner (MANAGEMENT) "Fuel received … Average cost now ₱X/L (was ₱Y). Review the base price." with "Review price" → `/prices`; price tile (average cost and margin for MANAGEMENT); stock tile with "Oversold — N L to procure" and "Recount needed"; approvals row "N orders awaiting approval" → orders list filtered to Awaiting approval; orders-today row (links to the orders list with the stage filter); alerts row.

- [ ] **Step 1: Write failing tests.** `DashboardIT`: `managerSeesAllTilesWithCost()`; `salesSeesNoCostNoReview()` (`price.avgCost`, `price.margin`, `stock.avgCost`, `priceReview`, `awaitingApproval` null); `deliverySeesOnlyPriceAndStock()`; `salesSeesOwnOpenOrders()`; `ordersTodayUsesManilaDate()` (order created at 16:30Z yesterday UTC counts as today); `noPriceYetGivesNull()`; `reviewShownAfterReceipt()`; `awaitingApprovalCount()`. `dashboard.page.spec`: `bannerWhenNoPrice()`; `reviewBannerForManagement()`; `setPriceButtonOnlyForManagement()`; `oversoldShown()`; `hidesNullTiles()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** backend and front-end suites PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(dashboard): M1 dashboard with price, cost, review, stock, approvals and alerts`.

---

### Task 17: Audit log viewer (S16, basic)

**Files:**
- Create: `com/dsdms/audit/AuditController.java`; modify `audit/AuditQueryService.java` (search), `audit/AuditLogRepository.java`
- Create: `frontend/src/app/features/audit/audit.api.ts`, `audit.page.ts|html|scss`
- Modify: `app.routes.ts` (`audit`, MANAGEMENT), `shell/menu.ts` (`Audit log`, icon `history`, MANAGEMENT)
- Test: `com/dsdms/audit/AuditApiIT.java`, `audit.page.spec.ts`

**Interfaces:**
- Produces: `AuditQueryService.search(String entityType, Long entityId, LocalDate from, LocalDate to, int page, int size): PageResponse<AuditEntry>` (newest first; `from/to` Manila dates on `changed_at`). `GET /api/v1/audit?entityType=&entityId=&from=&to=&page=&size=` (MANAGEMENT).
- Screen: filters (entity type select: `USER`, `BASE_PRICE`, `PRICE_REVIEW`, `APP_SETTING`, `CUSTOMER`, `CUSTOMER_ADDRESS`, `SALES_ORDER`; id; date range), table When / Who / Entity / Action, row expands to show before/after as a field-by-field diff (changed fields highlighted). Stock changes, receipts and cost resets are in the Inventory log, not here (say so in a hint under the filters).

- [ ] **Step 1: Write failing tests:** `AuditApiIT` `filtersByTypeAndDate()`, `salesGets403()`, `includesChangedByName()`; `audit.page.spec` `showsDiffOfChangedFields()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat(audit): audit log viewer`.

---

### Task 18: Customer CSV import — MOVED OUT OF M1 (D37, 2026-12-01; kept here as the spec for when Q-12 brings it back)

Self-contained: removing it touches nothing else.

**Files:**
- Create: `com/dsdms/customer/CustomerImportService.java`, `customer/dto/ImportResult.java`; modify `CustomerController.java` (one endpoint)
- Create: `frontend/src/app/features/customers/import-dialog.component.ts|html`; modify `customers.page.*` (Import button, MANAGEMENT)
- Create: `docs/customer-import-template.csv`
- Test: `com/dsdms/customer/CustomerImportIT.java`, `import-dialog.component.spec.ts`

**Interfaces:**
- Produces: `POST /api/v1/customers/import?dryRun=true|false` (MANAGEMENT), multipart field `file`, UTF-8 (BOM allowed), comma-separated, header row exactly: `name,contact_person,phone,email,office_address,tax_id,default_payment_term,default_postpaid_days,price_adjustment,address_label,address,address_contact_person,address_phone`. One row per delivery address; consecutive rows with the same `name` belong to one customer (customer columns taken from its first row). → `ImportResult(int customers, int addresses, List<RowError> errors)` with `RowError(int line, String message)`. Any error → nothing saved (all or nothing), 400 `INVALID_CSV` with the errors in the body; `dryRun=true` validates only. Max 2 MB / 5,000 rows. A name matching an existing customer (case-insensitive) is an error, so a re-run cannot duplicate. Price adjustment allowed here because only MANAGEMENT can import. Audit `CUSTOMER` `IMPORT` per customer.
- Dialog: choose file → dry run → shows counts or the row errors → "Import" (real run).

- [ ] **Step 1: Write failing tests:** `importsCustomersWithSeveralAddresses()`; `rowErrorsSaveNothing()` (bad term on line 3 → 400, `errors[0].line == 3`, no customers); `dryRunSavesNothing()`; `existingNameIsAnError()`; `wrongHeaderIs400()`; `salesGets403()`; `bomIsAccepted()`. Front end `showsRowErrors()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement (parse with a small hand-written RFC 4180 reader in `CustomerImportService`: quoted fields, `""` escapes, newlines in quotes; no new dependency). **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat(customer): CSV import of customers and delivery addresses`.

---

### Task 19: M1 end-to-end flows, docs and version 0.2.0

**Files:**
- Create: `frontend/e2e/orders.spec.ts`, `frontend/e2e/approval.spec.ts`
- Create: `docs/user-guide/README.md` (who reads what; go-live steps), `docs/user-guide/sales.md`, `inventory.md`, `management.md`, `delivery.md` (D35)
- Modify: `backend/pom.xml` and `frontend/package.json` (version `0.2.0`; regenerate `version.ts`), `ApplicationSmokeIT` (`0.2.0`), `CHANGELOG.md` (0.2.0 section with upgrade notes: take a dump first; migrations V2–V6 run automatically; at go-live count the opening stock, then Set average cost, then record receipts), `deploy/README.md` and `deploy/.env.example` if anything changed
- Modify docs: `docs/design/05-api.md` (endpoints as built: `/prices` timeline, `/customers/{id}/price-adjustment`, `/orders/{id}/undo-delivery`, the D31–D33 endpoints; the M1 error codes in the catalogue), `docs/design/README.md` decision log D34+ for this plan's builder's calls (customer code from a sequence; `PRICE_CHANGED` via `expectedUnitPrice`; create-and-confirm and create-and-submit are all or nothing; customer fixed on an order; undo Delivered → UNSCHEDULED until M2; stock movements not copied into `audit_log`; only future price changes are editable; Management approves NEW orders directly through `/approve`; `APPROVAL_NOT_NEEDED` on a needless submit), `03-data-model.md` (`sales_order` columns deferred to M2/M3, `stock_level` single-row check, `customer_code_seq`, `price_review` one-open index), `docs/STATUS.md`

**Interfaces:**
- Consumes: `e2e/support.ts` (Task 2).

- [ ] **Step 1:** Write `orders.spec.ts` "a day's order end to end": manager receives 10,000 L delivered at 58.00 (Inventory) → the price screen shows the review banner and average cost; manager changes the price effective now (the banner goes away) → the same manager creates a customer from the New order screen, enters 5,000 L, sees unit price and total, Save and Confirm → order detail shows CONFIRMED and the locked price → Inventory shows committed 5,000 → Mark delivered → Inventory on hand 5,000 less than before, committed back → dashboard stock tile matches. Unique customer name per run; the test reads stock before and asserts on differences, so it runs on a non-empty database.
- [ ] **Step 2:** Write `approval.spec.ts` "oversell goes to Management": manager creates a SALES user (`createUserViaUi`), sets tolerance 0; the sales user (after the forced password change) enters an order for available + 1,000 L → sees "Submit for approval" and no cost figures → submits → manager opens the dashboard approvals row → approves with a unit price and reason → order CONFIRMED with "Price set by Management"; Inventory shows the oversold figure.
- [ ] **Step 3:** Write the user guide (D35), plain language, one page per role, screenshots optional: **Sales** — find or add a customer, take an order, the quote, Save and Confirm vs Submit for approval and what each reason means, edit/cancel, invoice number. **Inventory** — receive fuel (delivered vs picked up, purchase price, pickup cost), recounts and adjustments, oversold vs recount needed. **Management** — setting and scheduling the base price (it stays in force; no daily entry), the price review after each receipt and Keep current price, old-price litres, oversell tolerance, approving or returning orders and setting an order's price, Set average cost, undo Delivered, users, audit log. **Delivery** — Mark delivered and the stock warning. `README.md`: which page each role reads, and the go-live steps (count opening stock → Set average cost → set the base price → record receipts). The words must match the screens' labels and hints.
- [ ] **Step 4:** Bump versions; run `./mvnw verify`, `npx ng test --watch=false`, `npx ng build` → all PASS.
- [ ] **Step 5:** Build images `0.2.0` and bring up the Compose stack per `deploy/README.md` **as an upgrade from 0.1.0** (start `0.1.0` with a fresh volume, create a user, then switch to `0.2.0`): backend starts, Flyway applies V2–V6, the user still logs in; run the smoke tests (`.sh` and `.ps1`) and `npm run e2e` (all 5 specs) against it → PASS.
- [ ] **Step 6:** Update the docs listed above; STATUS: M1 build done, awaiting the user's browser check and the one-week parallel run against Excel (07 M1 "Done when", including the average cost against the owner's own figure).
- [ ] **Step 7:** Commit `chore: release prep 0.2.0`. (Tagging `v0.2.0` waits for the final whole-branch review and the user's check, as in M0.)
