# M1 Taking Orders, Price, Inventory Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** DSDMS `0.2.0`: Management sets daily base prices; Sales keeps customers and takes, confirms, edits and cancels orders with locked prices and committed stock; Inventory records receipts and recounts; Delivery marks orders delivered (stock deducted); Management sees a dashboard and an audit log.

**Architecture:** Builds on M0 (`v0.1.0`). New backend feature packages `price`, `customer`, `stock`, `order`, `dashboard` (plus an audit query API in `audit`), each with entity, repository, service (one transaction per state change, audit row written inside it), controller and `dto/` records. One Flyway migration per feature (V2–V5). Stock changes all go through `StockService`, which locks the single `stock_level` row. Angular gets one lazy feature folder per screen, a shared formatting module, and Playwright end-to-end flows.

**Tech Stack:** as M0 (D23): Java 25, Spring Boot 4.1.x, PostgreSQL 18, Flyway, JUnit + Testcontainers; Angular 22 + Material, Vitest; adds `@playwright/test`, `@fontsource/roboto`, `material-icons` (npm, latest stable at Task 1/2).

**Spec:** `docs/design/` — `01-workflow.md` (§3, §4, §5), `02-roles.md`, `03-data-model.md` (§3, §4, §5, §7, §10), `04-screens.md` (S3–S10, S16), `05-api.md` (Prices, Customers, Orders, Stock, Dashboard & audit), `07-milestones.md` (M1), decisions D14, D16, D17, D26, D28, D29, D30 in `docs/design/README.md`. Read `docs/STATUS.md` "Environment needed on this machine" first (JDK 25, Node 24 paths).

## Global Constraints

- Everything in the M0 plan's Global Constraints still holds (package by feature under `com.dsdms`, `/api/v1`, problem details with `code`, audit columns on every table, enums as `text` + `CHECK`, `BusinessClock` for "today"/"now", never the JVM zone).
- Currency PHP, shown as `₱` with thousands separators (D28). Money `numeric(14,2)`, price per litre `numeric(12,4)`, litres `integer`. In Java: `BigDecimal`, money `setScale(2)`, prices `setScale(4)`. JSON carries them as numbers with that scale.
- Input with more decimals than allowed (price > 4, money > 2) is rejected 400 `VALIDATION_FAILED`, never rounded (`@Digits(integer=8, fraction=4)` for prices).
- Total: `total_amount = (unit_price × quantity_litres).setScale(2, RoundingMode.HALF_UP)` (01 §4).
- Unit price = base price of the confirmation date + customer adjustment, locked at confirmation; base price edits never touch confirmed orders (D29).
- Only MANAGEMENT sets customer price adjustments; new customers start at `0.0000` (D29). Adjustments are a fixed signed amount per litre only (D29).
- Fuel receipt = litres, reference, optional notes; nothing else (D30).
- Roles per `02-roles.md`; MANAGEMENT can do everything. Enforce with `@PreAuthorize` on controllers (as `UserController`); the UI hides what a role can't do.
- Every state change: one `@Transactional` service method, which writes `AuditService.record(...)` (entity types `DAILY_PRICE`, `CUSTOMER`, `CUSTOMER_ADDRESS`, `SALES_ORDER`). Stock movements are their own log (they carry `created_by`/`created_at`) and are **not** duplicated into `audit_log`.
- Lock order when one operation touches an order and stock: the order row first (`PESSIMISTIC_WRITE`), then `stock_level`. Never the other way round.
- Updates carry `version`; mismatch → 409 `STALE_VERSION` (existing handler).
- Lists are paged: `page` (0-based), `size` (default 50, max 200), response `PageResponse` (move `user/dto/PageResponse` to `common/PageResponse` in Task 3).
- Dates in JSON are ISO `yyyy-MM-dd`; instants ISO-8601 UTC; the UI shows instants in `Asia/Manila`.
- New error codes (all `ApiException`): 404 `PRICE_NOT_FOUND`, `CUSTOMER_NOT_FOUND`, `ADDRESS_NOT_FOUND`, `ORDER_NOT_FOUND`; 409 `NO_BASE_PRICE`, `INSUFFICIENT_STOCK`, `PRICE_CHANGED`, `INVALID_ORDER_STATE`, `CUSTOMER_INACTIVE`, `NEGATIVE_STOCK`; 400 `ADDRESS_MISMATCH`, `INVALID_ADJUSTMENT`, `POSTPAID_DAYS_REQUIRED`, `INVALID_CSV`. Each task adds its codes to the 05-api catalogue in Task 16.
- Every migration adds its new tables to the `TRUNCATE` in `support/IntegrationTest.truncateData()`; `stock_level` is reset with `UPDATE stock_level SET on_hand = 0, committed = 0` instead (it has exactly one row).
- Every new front-end screen: lazy route in `app.routes.ts` with `roleGuard`, entry in `shell/menu.ts`, API service `<feature>.api.ts`, Vitest spec with `HttpTestingController`. Error codes a form shows inline go into `INLINE_CODES` in `core/http-error.interceptor.ts`.
- Commands (Git Bash): backend `export JAVA_HOME=/d/tools/jdk-25 PATH=/d/tools/jdk-25/bin:$PATH; cd backend && ./mvnw verify` (one IT: `-Dit.test=Name`; one unit test: `-Dtest=Name -Dsurefire.failIfNoSpecifiedTests=false`). Front end `export PATH=/d/PortableApps/node-v24.22.3-win-x64:$PATH; cd frontend && npx ng test --watch=false` (and `npx ng build`).
- Work on branch `m1-orders` from `main`; commit as `nglou` (check `git config user.email` = `48078676+nglou@users.noreply.github.com`).

## Review Focus

1. **Price moves between quote and confirm** (Management edits today's price mid-day, or a NEW order is confirmed on a later day): confirm must never lock a price the user didn't see. The client sends `expectedUnitPrice`; if the current quote differs → 409 `PRICE_CHANGED` with the new price in `detail`, nothing changes. → Task 9 test `confirmRefusesWhenQuoteChanged`.
2. **Two people confirm the last litres at the same time:** exactly one succeeds, the other gets 409 `INSUFFICIENT_STOCK`; committed never exceeds on hand. → Task 7 test `concurrentCommitsNeverOverCommit`, Task 9 test `concurrentConfirmsOfLastLitres`.
3. **Just after midnight Manila (16:00–23:59 UTC the day before):** confirm uses the Manila date's price and the order number uses the Manila date. → Task 9 test `confirmJustAfterManilaMidnightUsesManilaDate`.
4. **Editing a confirmed order's quantity:** up beyond available → 409 `INSUFFICIENT_STOCK`, nothing changes; down → a `RELEASE` for exactly the difference; any edit of a delivered or cancelled order → 409 `INVALID_ORDER_STATE`. → Task 10.
5. **An old browser tab after an upgrade:** lazy chunks of the old build are gone (404); navigating must reload the app instead of silently doing nothing. → Task 1 test `reloadsOnChunkLoadError`, Task 2 flow `stale tab reloads`.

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
- Produces: `e2e/support.ts` — `login(page, user, password)`, `createUserViaUi(page, {username, fullName, roles, initialPassword})`, `signOut(page)`. Later e2e specs (Task 16) use these.

- [ ] **Step 1:** Write the three specs:
  - `users.spec.ts` "manager creates a user": manager logs in → Users → New user → the new username appears in the table with its role.
  - `auth.spec.ts` "first login forces a password change, then sign out": manager creates user X (via `createUserViaUi`) and signs out → X logs in with the initial password → lands on `/change-password` → changes it → lands on the home page showing X's full name → signs out → `/login`; logging in with the new password works.
  - `stale-tab.spec.ts` "stale tab reloads": log in, then `page.route('**/chunk-*.js', r => r.fulfill({status: 404}))` for the next navigation only, click the Users menu entry → the page reloads (wait for `load`) and ends on `/users` with the table visible (after the route is removed). Also assert no request during the run went to a host other than the base URL's (`page.on('request')`), which proves Task 1's local fonts.
- [ ] **Step 2:** Start a stack (dev: backend + `npm start` with `E2E_BASE_URL=http://localhost:4200`; or the Compose stack per `deploy/README.md`), run `npx playwright install chromium` then `npm run e2e` → all 3 PASS. (They test M0 behaviour plus Task 1, so they pass once written; the point of this task is the harness.)
- [ ] **Step 3:** `e2e/README.md`: how to start the stack, create the manager user, set the env vars, run. `npx ng test` and `npx ng build` must still pass (Vitest must not pick up `e2e/`).
- [ ] **Step 4:** Commit `test(e2e): Playwright harness and the three D26 flows`.

---

### Task 3: Base prices — backend (S4 API)

**Files:**
- Create: `backend/src/main/resources/db/migration/V2__daily_price.sql`
- Rename: `backend/src/test/resources/db/upgrade-test/V2__upgrade_probe.sql` → `V999__upgrade_probe.sql` (a real V2 now ships; update the comment and any reference — `grep -rn upgrade_probe backend deploy docs`)
- Move: `backend/src/main/java/com/dsdms/user/dto/PageResponse.java` → `com/dsdms/common/PageResponse.java` (update imports)
- Create: `backend/src/main/java/com/dsdms/price/DailyPrice.java`, `price/DailyPriceRepository.java`, `price/PriceService.java`, `price/PriceController.java`, `price/dto/PriceResponse.java`, `price/dto/SetPriceRequest.java`, `price/dto/CopyPriceRequest.java`
- Modify: `support/IntegrationTest.java` (truncate `daily_price`; register the clock below)
- Create: `backend/src/test/java/com/dsdms/support/MutableClock.java`
- Test: `backend/src/test/java/com/dsdms/price/PriceIT.java`

**Interfaces:**
- Produces test support: `MutableClock extends java.time.Clock` (zone UTC) with `void set(Instant instant)` (fixed from then on) and `void reset()` (follows the system clock again). `IntegrationTest` declares it as a `@TestConfiguration` `@Bean Clock` (so `ClockConfig`'s `@ConditionalOnMissingBean` backs off and every IT shares one Spring context), autowires it as `protected MutableClock clock`, and calls `reset()` in `@BeforeEach`. All later ITs set the time through it.
- Produces table `daily_price(id, price_date date not null unique, base_price numeric(12,4) not null check (base_price > 0), notes text, audit columns, version)`.
- Produces: `PriceService`
  - `Optional<DailyPrice> findFor(LocalDate date)`
  - `DailyPrice requireFor(LocalDate date)` — throws 409 `NO_BASE_PRICE` ("No base price is set for 2026-11-29.")
  - `List<PriceResponse> list(LocalDate from, LocalDate to)` (max 92 days, else 400 `VALIDATION_FAILED`)
  - `PriceResponse set(LocalDate date, SetPriceRequest req)` — upsert; any date (past ones too); audit `DAILY_PRICE` `CREATE`/`UPDATE` with before/after `{priceDate, basePrice, notes}`
  - `List<PriceResponse> copy(CopyPriceRequest req)` — copies `fromDate`'s price to the next `days` (1–31) dates **that have no price yet**; returns the rows created; 409 `NO_BASE_PRICE` if `fromDate` has none
- Produces DTOs: `PriceResponse(LocalDate priceDate, BigDecimal basePrice, String notes, Instant updatedAt, String updatedByName, int version)` (the calendar's "set 62.50 by M. Cruz 07:02" line; full history is in the audit log, Task 14); `SetPriceRequest(@NotNull @Positive @Digits(integer=8,fraction=4) BigDecimal basePrice, @Size(max=500) String notes, Integer version)` (`version` null when creating); `CopyPriceRequest(@NotNull LocalDate fromDate, @Min(1) @Max(31) int days)`.
- Produces endpoints: `GET /api/v1/prices?from=&to=` (any signed-in user), `GET /api/v1/prices/today` (404 `PRICE_NOT_FOUND` when none), `PUT /api/v1/prices/{date}` (MANAGEMENT), `POST /api/v1/prices/copy` (MANAGEMENT).

- [ ] **Step 1: Write failing tests** in `PriceIT` (seed a manager and a sales user as `UserManagementIT` does; `clock.set(Instant.parse("2026-11-29T01:00:00Z"))`, i.e. 09:00 Manila):
  - `managerSetsAndReadsTodaysPrice()`: PUT `/prices/2026-11-29` `{basePrice: 62.5}` → 200, `basePrice == 62.5`; GET `/prices/today` → `priceDate == "2026-11-29"`.
  - `todayWithoutPriceIs404()`: → 404, `code == "PRICE_NOT_FOUND"`.
  - `salesCannotSetPrice()`: → 403 `FORBIDDEN`; sales can GET `/prices`.
  - `rejectsFiveDecimals()`: `basePrice: 62.12345` → 400 `VALIDATION_FAILED`; `0` and `-1` → 400.
  - `editWritesAuditWithBeforeAndAfter()`: set 62.5 then 63 (with version) → `audit_log` row `DAILY_PRICE`/`UPDATE`, `before->>'basePrice' = '62.5000'`, `after->>'basePrice' = '63.0000'`.
  - `staleVersionIs409()`: second update with the old version → 409 `STALE_VERSION`.
  - `copyFillsOnlyEmptyDays()`: prices on 29th (62.5) and 1 Dec (70); copy `{fromDate: 2026-11-29, days: 3}` → 30 Nov and 2 Dec get 62.5, 1 Dec stays 70.
  - `listRangeTooLongIs400()`: from 2026-01-01 to 2026-12-31 → 400.
- [ ] **Step 2:** `./mvnw verify -Dit.test=PriceIT` → FAIL.
- [ ] **Step 3:** Write V2, the entity (extends `AuditableEntity`), repository, service, controller as specified; rename the upgrade probe; move `PageResponse`.
- [ ] **Step 4:** `./mvnw verify` (full: `UpgradeKeepsDataIT` must pass with V999) → PASS.
- [ ] **Step 5:** Commit `feat(price): daily base price API`.

---

### Task 4: Base price calendar — front end (S4) and shared formatting

**Files:**
- Create: `frontend/src/app/shared/format.ts`, `shared/peso.pipe.ts`, `shared/litres.pipe.ts`, `shared/manila-date.pipe.ts`
- Create: `frontend/src/app/features/prices/prices.api.ts`, `prices.page.ts|html|scss`, `copy-price-dialog.component.ts|html`
- Modify: `app.routes.ts` (`prices`, all roles), `shell/menu.ts` (`Prices`, icon `sell`, all roles)
- Test: `shared/format.spec.ts`, `features/prices/prices.page.spec.ts`, `prices.api.spec.ts`

**Interfaces:**
- Produces in `shared/format.ts`: `formatPeso(v: number | null): string` → `₱310,000.00` (`en-PH`, 2 decimals; `—` for null); `formatPrice(v: number | null): string` → `62.5000` (4 decimals, no symbol, thousands separators); `formatLitres(v: number): string` → `35,500 L`; `manilaToday(now?: Date): string` → `yyyy-MM-dd` in `Asia/Manila`; `formatManila(instant: string, withTime = true): string` → e.g. `29 Nov 2026 09:14`. Pipes `peso`, `litres`, `manilaDate` wrap them. Every later screen uses these.
- Produces: `PricesApi` — `list(from: string, to: string): Observable<PriceResponse[]>`, `today(): Observable<PriceResponse>`, `set(date: string, req: {basePrice: number; notes?: string; version?: number}): Observable<PriceResponse>`, `copy(fromDate: string, days: number): Observable<PriceResponse[]>`.
- Screen: month grid Mon–Sun as in 04 S4, `◀ ▶` month navigation, today highlighted, empty days show `—`. Clicking a day fills the edit form (date, price, notes) and shows "Set 62.5000 by <name> <time>" from `updatedByName`/`updatedAt`; form and Save / "Copy to next N days" visible to MANAGEMENT only. Price input accepts up to 4 decimals (validator).

- [ ] **Step 1: Write failing tests:**
  - `format.spec.ts`: `formatPeso(310000) === '₱310,000.00'`; `formatPeso(-0.5) === '-₱0.50'`; `formatPrice(62.5) === '62.5000'`; `formatLitres(35500) === '35,500 L'`; `manilaToday(new Date('2026-11-28T16:30:00Z')) === '2026-11-29'`.
  - `prices.page.spec.ts`: `showsMonthWithPrices()` (flush `GET /api/v1/prices?from=2026-11-01&to=2026-11-30` with two rows → those cells show `62.5000`, others `—`); `managerSavesPrice()` (form submit → `PUT /api/v1/prices/2026-11-30` body `{basePrice: 62.75, notes: ''}`); `salesSeesNoForm()`; `rejectsFiveDecimals()` (Save disabled, error text shown).
- [ ] **Step 2:** `npx ng test --watch=false` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Tests PASS; `npx ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): base price calendar and shared formatting`.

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
  - `Customer requireActive(long id)` — 404 `CUSTOMER_NOT_FOUND` / 409 `CUSTOMER_INACTIVE`; `CustomerAddress requireActiveAddress(long customerId, long addressId)` — 400 `ADDRESS_MISMATCH` if not this customer's or inactive (used by Task 9)
  - `QuoteResponse quote(long customerId)` — uses `PriceService.requireFor(clock.today())`
- Produces DTOs: `CustomerRequest(@NotBlank @Size(max=200) name, contactPerson, phone, @Email email, officeAddress, taxId, @NotNull PaymentTerm defaultPaymentTerm, Integer defaultPostpaidDays, Boolean active, notes, @Valid List<AddressRequest> addresses, Integer version)` — POSTPAID without days, or days with another term → 400 `POSTPAID_DAYS_REQUIRED`; `AddressRequest(@NotBlank label, @NotBlank address, contactPerson, phone, Boolean active, Integer version)`; `PriceAdjustmentRequest(@NotNull @Digits(integer=8,fraction=4) BigDecimal priceAdjustment, @NotNull Integer version)`; `CustomerSummary(id, code, name, contactPerson, phone, defaultPaymentTerm, defaultPostpaidDays, priceAdjustment, active)`; `CustomerResponse` = summary fields + `email, officeAddress, taxId, notes, List<AddressResponse> addresses, version`; `AddressResponse(id, label, address, contactPerson, phone, active, version)`; `QuoteResponse(LocalDate priceDate, BigDecimal basePrice, BigDecimal priceAdjustment, BigDecimal unitPrice)`.
- Produces endpoints (05-api Customers): `GET /customers` and `GET /customers/{id}` and `GET /customers/{id}/quote` (SALES, DELIVERY, PAYMENTS, MANAGEMENT); `POST /customers`, `PUT /customers/{id}`, `POST /customers/{id}/addresses`, `PUT /customers/{id}/addresses/{addrId}` (SALES, MANAGEMENT); `PUT /customers/{id}/price-adjustment` (MANAGEMENT).

- [ ] **Step 1: Write failing tests** in `CustomerIT`:
  - `salesCreatesCustomerWithAddress()`: → 201, `code` matches `C-\d{5}`, `priceAdjustment == 0`, one address; audit row `CUSTOMER`/`CREATE`.
  - `createWithoutAddressIs400()`; `postpaidWithoutDaysIs400()` (`code == "POSTPAID_DAYS_REQUIRED"`).
  - `salesCannotSetAdjustment()`: PUT `/price-adjustment` as sales → 403; as manager `-0.5` → 200, audit `ADJUSTMENT`.
  - `updateIgnoresAdjustmentAndAddresses()`: PUT customer with extra JSON field `priceAdjustment: 5` → adjustment unchanged.
  - `searchMatchesNameCodeAndPhone()`: three customers, `q=acme` / `q=C-00002` / `q=0917` each find the right one.
  - `inventoryCannotListCustomers()`: → 403.
  - `addressOfAnotherCustomerIs404()`.
  - `quoteAddsAdjustment()`: today's price 62.5, adjustment -0.5 → `unitPrice == 62.0`; no price → 409 `NO_BASE_PRICE`.
- [ ] **Step 2:** `./mvnw verify -Dit.test=CustomerIT` → FAIL.
- [ ] **Step 3:** Implement as specified.
- [ ] **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(customer): customers, delivery addresses, adjustment and quote API`.

---

### Task 6: Customers — front end (S5/S6)

**Files:**
- Create: `frontend/src/app/features/customers/customers.api.ts`, `customers.page.ts|html|scss` (S5), `customer-detail.page.ts|html|scss` (S6), `customer-form.component.ts|html` (shared fields; reused inline by the order screen in Task 11), `customer-dialog.component.ts` (wraps the form for create/edit), `address-dialog.component.ts|html`, `adjustment-dialog.component.ts|html`
- Modify: `app.routes.ts` (`customers`, `customers/:id`; roles SALES, DELIVERY, PAYMENTS, MANAGEMENT), `shell/menu.ts` (`Customers`, icon `business`), `core/http-error.interceptor.ts` (`POSTPAID_DAYS_REQUIRED`)
- Test: `customers.page.spec.ts`, `customer-detail.page.spec.ts`, `customer-form.component.spec.ts`, `customers.api.spec.ts`

**Interfaces:**
- Consumes: Task 5 endpoints and DTOs (mirror them as TS interfaces in `customers.api.ts`).
- Produces: `CustomersApi` — `list(q?, active?, term?)`, `get(id)`, `create(req)`, `update(id, req)`, `setAdjustment(id, priceAdjustment, version)`, `addAddress(id, req)`, `updateAddress(id, addrId, req)`, `quote(id)`. `CustomerDialogComponent` closes with the saved `CustomerResponse` (Task 11 relies on it). `AddressDialogComponent` input `{customerId, address?}`, closes with `AddressResponse`.
- Screen rules: list columns Code, Name, Terms (`POSTPAID 30`), Adj/L (`formatPrice`, sign shown), Active; Balance/Credit columns wait for M3. Detail shows the fields in 04 S6 and an Orders tab (Task 12 fills it; until then a placeholder). Edit buttons for SALES/MANAGEMENT; "Change adjustment" for MANAGEMENT only. Days field shown and required only when terms = POSTPAID.

- [ ] **Step 1: Write failing tests:** `listsAndSearches()` (typing `acme` → `GET /api/v1/customers?q=acme&active=true` after debounce); `deliverySeesNoNewButton()`; `formRequiresDaysForPostpaid()`; `formRequiresOneAddressOnCreate()`; `adjustmentButtonOnlyForManagement()`; `createPostsAndNavigatesToDetail()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): customers list and detail`.

---

### Task 7: Stock — backend (S10 API and the stock operations orders use)

**Files:**
- Create: `db/migration/V4__stock.sql`
- Create: `com/dsdms/stock/StockLevel.java`, `StockMovement.java`, `MovementType.java`, `StockLevelRepository.java` (`@Lock(PESSIMISTIC_WRITE) StockLevel lockLevel()`), `StockMovementRepository.java`, `StockService.java`, `StockController.java`, `dto/StockResponse.java`, `dto/MovementResponse.java`, `dto/ReceiptRequest.java`, `dto/StockAdjustmentRequest.java`, `dto/VerifyResponse.java`
- Modify: `support/IntegrationTest.java`
- Test: `com/dsdms/stock/StockIT.java`, `com/dsdms/stock/StockConcurrencyIT.java`

**Interfaces:**
- Produces tables per 03 §7: `stock_movement(id, movement_type text not null check in ('RECEIPT','ADJUSTMENT','COMMIT','RELEASE','DELIVERY','DELIVERY_REVERSAL'), on_hand_delta int not null, committed_delta int not null, order_id bigint` (FK added in V5), `reference text, reason text, notes text, on_hand_after int not null, committed_after int not null, created_at, created_by)`, index on `created_at` and `order_id`; `stock_level(id smallint primary key check (id = 1), on_hand int not null, committed int not null check (committed >= 0), version int not null default 0)` with the one row `(1, 0, 0)` inserted by the migration. No check on `on_hand >= 0` (03 §7). Neither entity extends `AuditableEntity`: the movement sets `created_at` from `BusinessClock.now()` and `created_by` from `CurrentUserProvider`; `stock_level` is a counter row like `number_sequence` (record this exemption in 03 conventions in Task 16).
- Produces: `StockService` — every method locks `stock_level`, validates, inserts the movement with running totals, updates the level; called inside the caller's transaction (`Propagation.REQUIRED`):
  - `StockResponse current()` → `StockResponse(int onHand, int committed, int available, boolean recountNeeded)`; `recountNeeded = onHand < 0 || onHand < committed`
  - `MovementResponse receive(ReceiptRequest r)` — `ReceiptRequest(@NotNull @Positive Integer litres, @NotBlank @Size(max=100) String reference, @Size(max=500) String notes)` (D30)
  - `MovementResponse adjust(StockAdjustmentRequest r)` — `StockAdjustmentRequest(Integer deltaLitres, Integer countedOnHand, @NotBlank String reason)`; exactly one of the two, delta ≠ 0, counted ≥ 0 and ≠ current → else 400 `INVALID_ADJUSTMENT`; result below 0 → 409 `NEGATIVE_STOCK`
  - `void commit(long orderId, int litres)` — 409 `INSUFFICIENT_STOCK` ("Only 3,500 L available.") if `committed + litres > on_hand`
  - `void release(long orderId, int litres)`
  - `void deliver(long orderId, int litres)` — always accepted (D17)
  - `void reverseDelivery(long orderId, int litres)`
  - `PageResponse<MovementResponse> movements(MovementType type, LocalDate from, LocalDate to, int page, int size)` — newest first; `from/to` are Manila dates on `created_at`
  - `VerifyResponse verify()` → `VerifyResponse(int onHand, int committed, int logOnHand, int logCommitted, boolean matches)`
- Produces DTO `MovementResponse(long id, Instant createdAt, MovementType type, int onHandDelta, int committedDelta, int onHandAfter, int committedAfter, Long orderId, String orderNo, String reference, String reason, String notes, String createdByName)` (`orderNo` null until Task 9 joins it).
- Produces endpoints: `GET /stock`, `GET /stock/movements` (all roles); `POST /stock/receipts`, `POST /stock/adjustments` (INVENTORY, MANAGEMENT); `GET /stock/verify` (MANAGEMENT).

- [ ] **Step 1: Write failing tests** in `StockIT`:
  - `receiptAddsOnHand()`: receive 20,000 ref `DN 55120` → `GET /stock` = `{onHand: 20000, committed: 0, available: 20000, recountNeeded: false}`; movement `RECEIPT`, `onHandAfter 20000`, `createdByName` set.
  - `receiptNeedsReference()` → 400; `salesCannotReceive()` → 403.
  - `adjustByCountedValue()`: on hand 20,000, counted 19,850 → movement delta −150, reason kept.
  - `adjustNeedsExactlyOneOfDeltaOrCount()` → 400 `INVALID_ADJUSTMENT`; `adjustWithoutReason()` → 400; `adjustBelowZero()` → 409 `NEGATIVE_STOCK`.
  - Service-level (autowire `StockService`, wrap in `TransactionTemplate`): `commitBeyondAvailableRefused()` (on hand 1,000, commit 1,001 → `INSUFFICIENT_STOCK`, nothing written); `deliverMayGoNegative()` (receive 100, commit 100, adjust −60 → on hand 40, committed 100, `recountNeeded` true; deliver 100 → on hand −60, committed 0, still `recountNeeded`); `releaseAndReverse()` restore committed/on hand.
  - `verifyMatchesAfterMixedMovements()` → `matches == true`; after `UPDATE stock_level SET on_hand = on_hand + 1` via JDBC → `matches == false`.
  - `movementsFilterByTypeAndManilaDate()`.
  - `StockConcurrencyIT.concurrentCommitsNeverOverCommit()`: on hand 1,000; 10 threads each `commit(·, 150)` in its own transaction → exactly 6 succeed, 4 throw `INSUFFICIENT_STOCK`, final committed 900, `verify().matches`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(stock): stock level, movement log, receipts, adjustments, verify`.

---

### Task 8: Inventory — front end (S10)

**Files:**
- Create: `frontend/src/app/features/inventory/stock.api.ts`, `inventory.page.ts|html|scss`, `receive-dialog.component.ts|html`, `adjust-dialog.component.ts|html`
- Modify: `app.routes.ts` (`inventory`, all roles), `shell/menu.ts` (`Inventory`, icon `local_gas_station`), `core/http-error.interceptor.ts` (`INVALID_ADJUSTMENT`, `NEGATIVE_STOCK`)
- Test: `inventory.page.spec.ts`, `adjust-dialog.component.spec.ts`, `stock.api.spec.ts`

**Interfaces:**
- Consumes: Task 7 endpoints. Produces `StockApi` — `current()`, `movements(filter)`, `receive(req)`, `adjust(req)`, `verify()`. Task 11 and Task 13 use `StockApi.current()`.
- Screen per 04 S10: totals bar (red "Recount needed" chip when `recountNeeded`), Receive / Adjust buttons for INVENTORY/MANAGEMENT, log table with type and date filters and paging, "Check against log" button (MANAGEMENT) showing the verify result. Adjust dialog: radio "New counted on-hand" / "± litres", reason required; shows the resulting on hand before saving.

- [ ] **Step 1: Write failing tests:** `showsTotalsAndLog()`; `recountChipWhenFlagged()`; `salesSeesNoButtons()`; `adjustDialogSendsCountedValue()` (body `{countedOnHand: 19850, reason: 'Dip check'}`, no `deltaLitres`); `adjustDialogRequiresReason()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): inventory screen`.

---

### Task 9: Orders — backend core (create, edit NEW, confirm, cancel, invoice, list)

**Files:**
- Create: `db/migration/V5__sales_order.sql`
- Create: `com/dsdms/common/NumberSequenceService.java`
- Create: `com/dsdms/order/SalesOrder.java`, `OrderStatus.java`, `DeliveryStatus.java`, `PaymentStatus.java`, `OrderType.java`, `PaymentMethod.java`, `Stage.java`, `SalesOrderRepository.java` (`@Lock(PESSIMISTIC_WRITE) Optional<SalesOrder> findForUpdate(long id)`), `OrderService.java`, `OrderController.java`, `dto/OrderRequest.java`, `dto/OrderResponse.java`, `dto/OrderSummary.java`, `dto/ConfirmRequest.java`, `dto/ReasonRequest.java`, `dto/InvoiceRequest.java`, `dto/VersionRequest.java`
- Modify: `stock/StockService.java` (`movements` fills `orderNo`), `support/IntegrationTest.java`
- Test: `com/dsdms/common/NumberSequenceIT.java`, `com/dsdms/order/OrderIT.java`, `com/dsdms/order/OrderConcurrencyIT.java`

**Interfaces:**
- Produces table `sales_order` per 03 §5 **minus the M2/M3 columns** (`scheduled_date`, `truck_id`, `driver_id`, `completed_at` come with M2/M3): `order_type text not null default 'STANDARD'`, `quantity_litres int`, `payment_term`, `postpaid_days`, `expected_payment_method` (`CASH`,`CHEQUE`,`BANK_TRANSFER`,`OTHER`), `invoice_requested boolean not null default false`, `invoice_no`, `invoice_date`, `order_status`, `delivery_status`, `payment_status not null default 'UNPAID'`, price snapshot columns, `total_amount`, `amount_paid numeric(14,2) not null default 0`, `payment_due_date`, `confirmed_at/_by`, `delivered_at/_by`, `cancelled_at/_by`, `cancel_reason`, `notes`, audit cols, version. CHECKs: enum values; `order_type <> 'STANDARD' OR quantity_litres > 0`; confirmed ⇔ has a delivery status ⇔ priced: `(confirmed_at IS NULL) = (delivery_status IS NULL)` and `order_type <> 'STANDARD' OR (confirmed_at IS NULL) = (unit_price IS NULL)` and the same for `total_amount` and `price_date`; `order_status <> 'NEW' OR confirmed_at IS NULL`; `(order_status = 'CANCELLED') = (cancelled_at IS NOT NULL)`; `amount_paid <= coalesce(total_amount, 0)`; `(delivered_at IS NOT NULL) = (delivery_status = 'DELIVERED')`. Indexes on `customer_id`, `order_status`, `created_at`, `requested_delivery_date`. Add FK `stock_movement.order_id → sales_order(id)`.
- Produces: `NumberSequenceService.next(String prefix, LocalDate day): int` — `INSERT INTO number_sequence … ON CONFLICT (prefix, seq_date) DO UPDATE SET last_value = number_sequence.last_value + 1 RETURNING last_value`; `MANDATORY` transaction. Order number `SO-` + `yyMMdd` (Manila date) + `-` + `%04d`.
- Produces: `Stage` enum with business labels (01 §1, payment stages wait for M3): `NEW` ("New": status NEW), `CONFIRMED` ("Confirmed": status CONFIRMED), `FOR_DELIVERY` ("For Delivery Schedule": CONFIRMED and delivery ≠ DELIVERED), `DELIVERED` ("Customer Received": delivery DELIVERED, status ≠ CANCELLED), `COMPLETED`, `CANCELLED`. `Stage.of(SalesOrder)` gives the single display stage (NEW, FOR_DELIVERY, DELIVERED, COMPLETED, CANCELLED).
- Produces: `OrderService`
  - `OrderResponse create(OrderRequest req)` — customer must be active, address via `requireActiveAddress`; `order_status NEW`, `payment_status UNPAID`; audit `SALES_ORDER` `CREATE`. If `req.confirm()` is true, confirms in the same transaction (all or nothing: a failed confirm saves nothing)
  - `OrderResponse update(long id, OrderRequest req)` — NEW: all fields except the customer (customer is fixed; cancel and re-enter). CONFIRMED is Task 10. Other states → 409 `INVALID_ORDER_STATE`
  - `OrderResponse confirm(long id, ConfirmRequest req)` — lock order; must be NEW; price = `PriceService.requireFor(today)` + customer's current adjustment; if `unitPrice.compareTo(req.expectedUnitPrice()) != 0` → 409 `PRICE_CHANGED` ("The price is now 63.0000 per litre (was 62.5000). Check and confirm again."); `StockService.commit`; set snapshot fields, `total_amount` (HALF_UP), `delivery_status UNSCHEDULED`, `confirmed_at/_by`; PREPAID → `payment_due_date = requested_delivery_date`; audit `CONFIRM`
  - `OrderResponse cancel(long id, ReasonRequest req)` — NEW or CONFIRMED and not DELIVERED; CONFIRMED → `StockService.release`; audit `CANCEL`
  - `OrderResponse setInvoice(long id, InvoiceRequest req)` — not CANCELLED; audit `INVOICE`
  - `OrderResponse get(long id)`; `PageResponse<OrderSummary> list(Stage stage, Long customerId, LocalDate from, LocalDate to, String q, int page, int size)` — `from/to` filter `requested_delivery_date`; `q` matches order no or customer name; newest first
- Produces DTOs: `OrderRequest(@NotNull Long customerId, @NotNull Long deliveryAddressId, @NotNull @Positive Integer quantityLitres, @NotNull LocalDate requestedDeliveryDate, @NotNull PaymentTerm paymentTerm, Integer postpaidDays, @NotNull PaymentMethod expectedPaymentMethod, boolean invoiceRequested, @Size(max=1000) String notes, boolean confirm, BigDecimal expectedUnitPrice, Integer version)` (POSTPAID rule as customers: 400 `POSTPAID_DAYS_REQUIRED`; `confirm` true needs `expectedUnitPrice`); `ConfirmRequest(@NotNull BigDecimal expectedUnitPrice, @NotNull Integer version)`; `ReasonRequest(@NotBlank @Size(max=500) String reason, @NotNull Integer version)`; `InvoiceRequest(@NotBlank @Size(max=50) String invoiceNo, @NotNull LocalDate invoiceDate, @NotNull Integer version)`; `VersionRequest(@NotNull Integer version)`; `OrderSummary(id, orderNo, customerId, customerName, quantityLitres, requestedDeliveryDate, Stage stage, OrderStatus orderStatus, DeliveryStatus deliveryStatus, PaymentStatus paymentStatus, BigDecimal totalAmount, BigDecimal balance)`; `OrderResponse` = every `sales_order` field plus `customerCode, customerName, deliveryAddressLabel, deliveryAddress, stage, balance, confirmedByName, deliveredByName, cancelledByName, createdByName`.
- Produces endpoints: `GET /orders`, `GET /orders/{id}` (all roles); `POST /orders`, `PUT /orders/{id}`, `POST /orders/{id}/confirm`, `POST /orders/{id}/cancel` (SALES, MANAGEMENT); `PUT /orders/{id}/invoice` (SALES, PAYMENTS, MANAGEMENT).

- [ ] **Step 1: Write failing tests.** `NumberSequenceIT.sequencePerDayStartsAtOne()` (two calls same day → 1, 2; next day → 1). `OrderIT` (fixed clock; seed manager, sales, inventory users, a customer with adjustment −0.5, today's price 62.5, 10,000 L received):
  - `createNewOrder()`: → 201, `orderNo` `SO-261129-0001`, stage `NEW`, no price fields; audit `CREATE`.
  - `confirmLocksPriceAndCommitsStock()`: confirm with `expectedUnitPrice 62.0`, 5,000 L → `unitPrice 62.0000`, `totalAmount 310000.00`, `deliveryStatus UNSCHEDULED`; `GET /stock` committed 5,000; movement `COMMIT` with `orderId`.
  - `confirmRefusesWhenQuoteChanged()`: manager sets today to 63 after the quote → confirm with 62.0 → 409 `PRICE_CHANGED`, order still NEW, committed 0.
  - `laterPriceEditDoesNotChangeConfirmedOrder()`: confirm, then manager sets 70 → order still 62.0000.
  - `confirmWithoutPriceIs409()` (`NO_BASE_PRICE`); `confirmBeyondStockIs409()` (`INSUFFICIENT_STOCK`, order stays NEW); `confirmTwiceIs409()` (`INVALID_ORDER_STATE`).
  - `createAndConfirmIsAllOrNothing()`: `confirm: true` with 20,000 L → 409, no order row.
  - `totalRoundsHalfUp()`: price 62.0050, adjustment 0, 3 L → `totalAmount 186.02`.
  - `confirmJustAfterManilaMidnightUsesManilaDate()`: clock `2026-11-29T16:30:00Z`, prices for 29 Nov (62.5) and 30 Nov (64) → `priceDate 2026-11-30`, unit price 64.0000 (customer adj 0), `orderNo` starts `SO-261130-`.
  - `prepaidGetsDueDateOnConfirm()`.
  - `addressOfOtherCustomerIs400()` (`ADDRESS_MISMATCH`); `inactiveCustomerIs409()`.
  - `cancelConfirmedReleasesStock()`: committed back to 0, movement `RELEASE`, reason stored; `cancelNeedsReason()`; `cancelCancelledIs409()`.
  - `editNewOrder()`: quantity and notes change; `version` bumps; stale version → 409.
  - `deliveryUserCannotCreate()` → 403; `paymentsCanSetInvoice()` → 200.
  - `listFiltersByStage()`: one NEW, one confirmed, one cancelled → `stage=FOR_DELIVERY` returns only the confirmed one.
  - `OrderConcurrencyIT.concurrentConfirmsOfLastLitres()`: 1,000 L on hand, two NEW orders of 600 L confirmed from two threads → one 200, one 409 `INSUFFICIENT_STOCK`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(order): create, confirm with locked price, cancel, invoice, list`.

---

### Task 10: Orders — backend corrections, Mark delivered, history

**Files:**
- Modify: `order/OrderService.java`, `order/OrderController.java`
- Create: `order/dto/HistoryEntry.java`, `audit/AuditQueryService.java` (shared with Task 14), `audit/dto/AuditEntry.java`
- Test: `com/dsdms/order/OrderCorrectionIT.java`, `com/dsdms/order/OrderDeliveryIT.java`

**Interfaces:**
- Produces in `OrderService`:
  - `update(...)` for CONFIRMED and not DELIVERED (D16): quantity, address, requested date, payment terms/days, expected method, invoice requested, notes; price stays locked, `total_amount` recomputed from the locked `unit_price`; quantity up → `StockService.commit(diff)` (409 `INSUFFICIENT_STOCK`, nothing changes), down → `release(diff)`; PREPAID → due date follows the requested date; audit `UPDATE`. DELIVERED/CANCELLED → 409 `INVALID_ORDER_STATE`
  - `OrderResponse markDelivered(long id, VersionRequest req)` — CONFIRMED and not DELIVERED (D14: no truck/driver in M1); `StockService.deliver`; `delivery_status DELIVERED`, `delivered_at/_by`; due date: COD → delivered date (Manila), POSTPAID → delivered date + days, PREPAID unchanged; audit `DELIVER`
  - `OrderResponse undoDelivered(long id, ReasonRequest req)` — DELIVERED and CONFIRMED; `StockService.reverseDelivery`; `delivery_status UNSCHEDULED` (M1 has no scheduling; M2 changes this to SCHEDULED when a schedule exists); clears `delivered_at/_by`; COD/POSTPAID due date → null; audit `UNDO_DELIVERY` with the reason
  - `List<HistoryEntry> history(long id)` — `HistoryEntry(Instant at, String action, String byName, Map<String,Object> before, Map<String,Object> after)` oldest first, from `AuditQueryService.forEntity("SALES_ORDER", id)`
- Produces: `AuditQueryService.forEntity(String entityType, long entityId): List<AuditEntry>`; `AuditEntry(long id, String entityType, long entityId, String action, Long changedBy, String changedByName, Instant changedAt, JsonNode before, JsonNode after)`.
- Produces endpoints: `POST /orders/{id}/deliver` (DELIVERY, MANAGEMENT), `POST /orders/{id}/undo-delivery` (MANAGEMENT), `GET /orders/{id}/history` (all roles).

- [ ] **Step 1: Write failing tests.** `OrderCorrectionIT`: `raiseQuantityCommitsDifference()` (5,000 → 6,000: committed +1,000, one `COMMIT` of 1,000, total recomputed at the locked price even after a base price change); `raiseBeyondAvailableIs409AndChangesNothing()`; `lowerQuantityReleasesDifference()`; `editDeliveredIs409()`; `editCancelledIs409()`; `prepaidDueDateFollowsRequestedDate()`. `OrderDeliveryIT`: `deliverDeductsStock()` (on hand −5,000 and committed −5,000, movement `DELIVERY`); `deliverMayTakeOnHandNegative()` (`recountNeeded`); `codDueDateIsDeliveryDate()`; `postpaidDueDateIsDeliveryPlusDays()`; `salesCannotDeliver()` → 403; `deliverNewOrderIs409()`; `undoRestoresStockAndClearsDueDate()` (manager only, reason needed, movement `DELIVERY_REVERSAL`); `historyListsEveryStepWithNames()` (create, confirm, deliver → 3 entries, actions `CREATE`,`CONFIRM`,`DELIVER`, `byName` = full names).
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** Full `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(order): confirmed-order edits, Mark delivered, undo, history`.

---

### Task 11: Orders list and New/edit order — front end (S7, S8)

**Files:**
- Create: `frontend/src/app/features/orders/orders.api.ts`, `orders.page.ts|html|scss` (S7), `order-form.page.ts|html|scss` (S8, routes `orders/new` and `orders/:id/edit`), `stage.ts`
- Modify: `app.routes.ts` (`orders` all roles; `orders/new`, `orders/:id/edit` SALES, MANAGEMENT), `shell/menu.ts` (`Orders`, icon `receipt_long`), `core/http-error.interceptor.ts` (`NO_BASE_PRICE`, `INSUFFICIENT_STOCK`, `PRICE_CHANGED`, `ADDRESS_MISMATCH`, `CUSTOMER_INACTIVE`, `INVALID_ORDER_STATE`)
- Test: `orders.page.spec.ts`, `order-form.page.spec.ts`, `orders.api.spec.ts`, `stage.spec.ts`

**Interfaces:**
- Consumes: Task 9/10 endpoints; `CustomersApi.list/get/quote`, `CustomerDialogComponent`, `AddressDialogComponent` (Task 6); `StockApi.current()` (Task 8); `shared/format.ts` (Task 4).
- Produces: `OrdersApi` — `list(filter)`, `get(id)`, `create(req)`, `update(id, req)`, `confirm(id, expectedUnitPrice, version)`, `cancel(id, reason, version)`, `setInvoice(id, invoiceNo, invoiceDate, version)`, `deliver(id, version)`, `undoDelivery(id, reason, version)`, `history(id)`. `stage.ts`: `STAGE_LABELS: Record<Stage, string>` with the business names (`New`, `Confirmed`, `For Delivery Schedule`, `Customer Received`, `Completed`, `Cancelled`).
- S7 per 04: stage filter (business names), customer search, requested-date range, paging; row click → `/orders/:id`.
- S8 per 04: customer autocomplete (+ New customer → `CustomerDialogComponent`, then selected), address select of active addresses (+ Add address), quantity with live "Available now: 35,500 L" (✓ / ✗), date, terms defaulted from the customer (days only for POSTPAID), method, invoice requested, notes; live quote panel from `quote(customerId)` (base, adjustment, unit price, total = HALF_UP of unit × qty). "Save as New" and "Save and Confirm" (the latter sends `confirm: true, expectedUnitPrice: <quoted>`); "Save and Confirm" disabled with the reason shown when no price today (`NO_BASE_PRICE` from quote) or quantity > available. On `PRICE_CHANGED`: refresh the quote, show the message inline, let the user press again. Edit mode: customer read-only; for a CONFIRMED order the price panel shows the locked price and only "Save" is offered.

- [ ] **Step 1: Write failing tests:** `stage.spec` labels; `orders.page.spec` `filtersByStage()` (`GET /api/v1/orders?stage=FOR_DELIVERY&page=0&size=50`); `order-form.page.spec` `quoteAndTotal()` (quote 62.0, qty 5000 → shows `₱310,000.00`), `confirmDisabledWithoutPrice()`, `confirmDisabledBeyondStock()`, `saveAndConfirmSendsExpectedPrice()`, `priceChangedRefreshesQuote()`, `termsDefaultFromCustomer()`, `confirmedOrderEditShowsLockedPrice()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): orders list and new/edit order`.

---

### Task 12: Order detail — front end (S9)

**Files:**
- Create: `frontend/src/app/features/orders/order-detail.page.ts|html|scss`, `reason-dialog.component.ts|html` (reused for cancel and undo), `timeline.ts`
- Modify: `app.routes.ts` (`orders/:id`), `features/customers/customer-detail.page.*` (Orders tab = `OrdersApi.list({customerId})`)
- Test: `order-detail.page.spec.ts`, `timeline.spec.ts`

**Interfaces:**
- Consumes: `OrdersApi` (Task 11).
- Produces: `timeline.ts` `describe(entry: HistoryEntry): string` — `CREATE` → "Created (New)", `CONFIRM` → "Confirmed @ 62.0000", `UPDATE` → "Edited: quantity 5,000 → 6,000 L" (lists changed fields among quantity, address, requested date, terms, notes), `CANCEL` → "Cancelled: <reason>", `INVOICE` → "Invoice 004512 dated 27 Nov 2026", `DELIVER` → "Delivered", `UNDO_DELIVERY` → "Delivery undone: <reason>".
- Screen per 04 S9, minus schedule/truck (M2) and payments (M3): header with the three statuses, litres × unit price = total, paid/balance, terms and due date, address and requested date, invoice no/date form (SALES, PAYMENTS, MANAGEMENT; not when cancelled), timeline. Buttons by role and state: Edit (SALES/MGMT, NEW or CONFIRMED-undelivered), Confirm (NEW; uses a fresh quote and shows it in a confirm dialog), Cancel (SALES/MGMT, reason), Mark delivered (DELIVERY/MGMT, CONFIRMED undelivered, confirm dialog), Undo delivered (MGMT, reason).

- [ ] **Step 1: Write failing tests:** `timeline.spec` one case per action; `order-detail.page.spec` `buttonsForDeliveryUserOnConfirmedOrder()` (only Mark delivered), `buttonsForSalesOnNewOrder()` (Edit, Confirm, Cancel), `undoOnlyForManagement()`, `cancelSendsReason()`, `invoiceFormHiddenWhenCancelled()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(ui): order detail with actions and timeline`.

---

### Task 13: Dashboard (S3, M1 tiles)

**Files:**
- Create: `com/dsdms/dashboard/DashboardService.java`, `DashboardController.java`, `dto/DashboardResponse.java`
- Create: `frontend/src/app/features/dashboard/dashboard.api.ts`, `dashboard.page.ts|html|scss`
- Modify: `app.routes.ts` (the `''` child loads `DashboardPage`), delete `features/home/` (and its references), `shell/menu.ts` (`Home` → `Dashboard`, icon `dashboard`)
- Test: `com/dsdms/dashboard/DashboardIT.java`, `dashboard.page.spec.ts`

**Interfaces:**
- Produces: `GET /api/v1/dashboard` (any signed-in user) → `DashboardResponse(LocalDate today, PriceTile price, StockResponse stock, OrdersToday ordersToday, Integer myOpenNewOrders, Alerts alerts)`; `PriceTile(BigDecimal today, List<DayPrice> next)` with `DayPrice(LocalDate date, BigDecimal basePrice)` for the next 2 days (`basePrice` null when not set); `OrdersToday(long newCount, long confirmed, long delivered, long cancelled)` — orders **created** today (Manila), by current state; `Alerts(long stockAdjustmentsToday, boolean recountNeeded)`. Visibility: `price` and `stock` for everyone; `ordersToday` for SALES and MANAGEMENT; `myOpenNewOrders` (NEW orders created by the caller, any day) for SALES; `alerts` for INVENTORY and MANAGEMENT. Hidden tiles are `null`.
- Screen per 04 S3 (M1 rows only): red banner "No base price set for today." with "Set today's price" (MANAGEMENT → `/prices`); price tile; stock tile with "Recount needed"; orders-today row (links to the orders list with the stage filter); alerts row.

- [ ] **Step 1: Write failing tests.** `DashboardIT`: `managerSeesAllTiles()`; `deliverySeesOnlyPriceAndStock()` (`ordersToday` and `alerts` null); `salesSeesOwnNewOrders()`; `ordersTodayUsesManilaDate()` (order created at 16:30Z yesterday UTC counts as today); `noPriceTodayGivesNull()`. `dashboard.page.spec`: `bannerWhenNoPrice()`; `setPriceButtonOnlyForManagement()`; `hidesNullTiles()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** backend and front-end suites PASS, `ng build` OK.
- [ ] **Step 5:** Commit `feat(dashboard): M1 dashboard with price, stock, orders and alerts`.

---

### Task 14: Audit log viewer (S16, basic)

**Files:**
- Create: `com/dsdms/audit/AuditController.java`; modify `audit/AuditQueryService.java` (search), `audit/AuditLogRepository.java`
- Create: `frontend/src/app/features/audit/audit.api.ts`, `audit.page.ts|html|scss`
- Modify: `app.routes.ts` (`audit`, MANAGEMENT), `shell/menu.ts` (`Audit log`, icon `history`, MANAGEMENT)
- Test: `com/dsdms/audit/AuditApiIT.java`, `audit.page.spec.ts`

**Interfaces:**
- Produces: `AuditQueryService.search(String entityType, Long entityId, LocalDate from, LocalDate to, int page, int size): PageResponse<AuditEntry>` (newest first; `from/to` Manila dates on `changed_at`). `GET /api/v1/audit?entityType=&entityId=&from=&to=&page=&size=` (MANAGEMENT).
- Screen: filters (entity type select: `USER`, `DAILY_PRICE`, `CUSTOMER`, `CUSTOMER_ADDRESS`, `SALES_ORDER`; id; date range), table When / Who / Entity / Action, row expands to show before/after as a field-by-field diff (changed fields highlighted). Stock changes are in the Inventory log, not here (say so in a hint under the filters).

- [ ] **Step 1: Write failing tests:** `AuditApiIT` `filtersByTypeAndDate()`, `salesGets403()`, `includesChangedByName()`; `audit.page.spec` `showsDiffOfChangedFields()`.
- [ ] **Step 2:** → FAIL. **Step 3:** Implement. **Step 4:** → PASS.
- [ ] **Step 5:** Commit `feat(audit): audit log viewer`.

---

### Task 15: Customer CSV import (optional — Q-12 is open; skip this task if the business says no import)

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

### Task 16: M1 end-to-end flow, docs and version 0.2.0

**Files:**
- Create: `frontend/e2e/orders.spec.ts`
- Modify: `backend/pom.xml` and `frontend/package.json` (version `0.2.0`; regenerate `version.ts`), `ApplicationSmokeIT` (`0.2.0`), `CHANGELOG.md` (0.2.0 section with upgrade notes: take a dump first; migrations V2–V5 run automatically), `deploy/README.md` and `deploy/.env.example` if anything changed
- Modify docs: `docs/design/05-api.md` (endpoints as built: `/prices/copy`, `/customers/{id}/price-adjustment`, `/orders/{id}/undo-delivery`, `/customers/import`; the M1 error codes in the catalogue), `docs/design/README.md` decision log D31+ for this plan's builder's calls (customer code from a sequence; `PRICE_CHANGED` via `expectedUnitPrice`; create-and-confirm is all or nothing; customer fixed on an order; undo Delivered → UNSCHEDULED until M2; stock movements not copied into `audit_log`; copy-price fills empty days only), `03-data-model.md` (`sales_order` columns deferred to M2/M3, `stock_level` single-row check, `customer_code_seq`), `docs/STATUS.md`

**Interfaces:**
- Consumes: `e2e/support.ts` (Task 2).

- [ ] **Step 1:** Write `orders.spec.ts` "a day's order end to end": manager sets today's price (Prices) and receives 10,000 L (Inventory) → the same manager (MANAGEMENT can do everything) creates a customer from the New order screen, enters 5,000 L, sees unit price and total, Save and Confirm → order detail shows CONFIRMED and the locked price → Inventory shows committed 5,000 → Mark delivered → Inventory on hand 5,000, committed 0 → dashboard stock tile matches. Unique customer name per run; the test reads stock before and asserts on differences, so it runs on a non-empty database.
- [ ] **Step 2:** Bump versions; run `./mvnw verify`, `npx ng test --watch=false`, `npx ng build` → all PASS.
- [ ] **Step 3:** Build images `0.2.0` and bring up the Compose stack per `deploy/README.md` **as an upgrade from 0.1.0** (start `0.1.0` with a fresh volume, create a user, then switch to `0.2.0`): backend starts, Flyway applies V2–V5, the user still logs in; run the smoke tests (`.sh` and `.ps1`) and `npm run e2e` (all 4 specs) against it → PASS.
- [ ] **Step 4:** Update the docs listed above; STATUS: M1 build done, awaiting the user's browser check and the one-week parallel run against Excel (07 M1 "Done when").
- [ ] **Step 5:** Commit `chore: release prep 0.2.0`. (Tagging `v0.2.0` waits for the final whole-branch review and the user's check, as in M0.)
