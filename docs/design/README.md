# DSDMS — Diesel Sales and Distribution Management System

Design package. No code yet. Each file covers one area so work can resume phase by phase. Current status and next steps: [`../STATUS.md`](../STATUS.md).

| File | What it covers |
|------|----------------|
| [README.md](README.md) | Intent, goals, constraints, approaches, decision log |
| [01-workflow.md](01-workflow.md) | Order lifecycle, statuses, pricing, payment terms rules |
| [02-roles.md](02-roles.md) | Roles and what each can do |
| [03-data-model.md](03-data-model.md) | Tables, fields, relationships, derived values |
| [04-screens.md](04-screens.md) | Screen list and text mockups |
| [05-api.md](05-api.md) | REST endpoint outline |
| [06-architecture.md](06-architecture.md) | Stack, Docker, database upgrades, security, versioning |
| [07-milestones.md](07-milestones.md) | Milestones M0–M4 with scope and exit criteria |
| [08-business-questions.md](08-business-questions.md) | Open questions for the business, batched |

Items marked **[Q-xx]** point to an open question in `08-business-questions.md`. Items marked **(builder's call)** are decisions made during design that anyone may revisit.

---

## 1. Intent

A diesel distributor takes orders by phone and tracks orders, stock, deliveries and payments in Excel files on a network share. That makes four things hard:

1. Knowing how much fuel is actually available to sell
2. Setting aside (committing) stock for confirmed orders
3. Scheduling deliveries to trucks and drivers
4. Tracking payment collection, including partial payments and payments covering several orders

DSDMS replaces those spreadsheets with one internal web application built around the **order number**. Every order moves through sales, delivery and payment, and each team sees the orders that need its attention.

## 2. Goals

- One record per order, from the phone call to full payment, with a full history of who did what and when.
- Accurate stock: on hand, committed to confirmed orders, and available to sell.
- A base price set by management, in force until changed (normally after fuel arrives; changes can be scheduled ahead, D34), used to price every order; per-customer adjustments of base ± amount.
- Delivery scheduling: assign each order to a delivery date, truck and/or driver; mark it delivered.
- Payments of any amount, on any date, under any payment term, allocated across one or more orders; balances always correct.
- A management dashboard, starting with base-price setting and growing later.
- Each milestone retires a piece of the Excel tracking.

## 3. Non-goals (for now)

- Customer self-service (portal, online ordering). Orders still come in by phone.
- Printing sales invoices or delivery receipts. The business keeps its own pre-printed invoice booklets; DSDMS records the invoice number only.
- Attaching photos/scans of signed receipts. A "Delivered" mark is enough.
- Multiple depots. One stock pool. (Path to add depots later is in `03-data-model.md` §9.)
- Truck/driver conflict checks, routing, capacity planning. The delivery team handles those outside the app.
- Accounting/general ledger, tax computation, payroll.
- Products other than diesel.
- Delivered quantity differing from ordered quantity (assumed always equal).

## 4. Anti-goals (would be a failure even if it "works")

- Two salespeople committing the same litres, or confirming more than is available. (On-hand may dip below zero only when a delivery is recorded against a wrong count — and then it is flagged loudly.)
- A payment whose allocations don't add up, or an order balance that disagrees with its payments.
- A confirmed order's price changing after confirmation.
- Any change to orders, prices, stock or payments that cannot be traced to a user and a time.
- Staff keeping a parallel Excel because the app is slower than the spreadsheet for daily work.
- A version upgrade that loses or corrupts data.

## 5. Constraints

- Stack: **Angular** front end, **Spring Boot** REST API, **PostgreSQL**.
- Deployment: Docker images for front end and back end; PostgreSQL in Docker. First launch creates the schema; later versions upgrade it automatically.
- Single developer, implementing with LLM assistance → small, well-bounded milestones; designs must be explicit enough to hand to an LLM task by task.
- Business decisions come back slowly → open questions are batched in `08-business-questions.md`, and every design choice affected by one has a stated default so work is not blocked.
- Ordering and confirmation always happen on the same day.

## 6. Approaches considered (milestone split)

| | Approach | Trade-off | |
|---|---|---|---|
| **A** | **One workflow stage per milestone**: M0 foundation → M1 taking orders + price + inventory → M2 delivery → M3 payments → M4 dashboard/reports | Usable from M1; each milestone retires a spreadsheet. Payments stay in Excel until M3. | **Chosen** |
| B | Inventory first, orders later | Earliest release, but stock commitment (a core pain) can't work without orders, and sales would double-enter. | Rejected |
| C | Thin end-to-end flow first, deepen later | Whole flow visible early but nothing replaces Excel until later; screens reworked repeatedly. | Rejected |

**Why A:** it follows the hand-offs between teams, and every later stage builds on the order record created in M1.

## 7. Decision log

| # | Decision | Source |
|---|----------|--------|
| D1 | Each order carries a **delivery status** and a **payment status** in addition to its lifecycle status; *Completed* = delivered and fully paid. | Proposed, accepted |
| D2 | Delivered quantity always equals ordered quantity. | User |
| D3 | Order and confirmation happen the same day; the order uses that day's base price. | User |
| D4 | Stock: on hand, committed, available = on hand − committed. Receipts and adjustments are manual. Confirmation commits; delivery deducts on hand. Everything logged. | User + proposal |
| D5 | Single stock pool; no depots in v1. | User |
| D6 | Delivery = assign date, truck and/or driver; mark Delivered. No conflict checks, no attachments. | User |
| D7 | Business writes invoices in its own booklets; DSDMS records the invoice number. | User |
| D8 | One payment can be split across many orders of the same customer; leftovers become customer credit. | Proposed, accepted |
| D9 | Order *Cancelled* status added; cancelling releases committed stock. | Proposed, accepted |
| D10 | Milestone approach A. | User |
| D11 | Stock log is the record of truth; database migrations via Flyway with plain SQL. | Proposed, not objected |
| D12 | Customers have one office address and many delivery addresses; default payment terms and a per-litre price adjustment. | Proposed, not objected |
| D13 | Users log in with username/password; a user can hold several roles. | Proposed, not objected |
| D14 | A bare "Mark delivered" (no truck/driver) ships in M1 so stock is correct from M1; M2 adds scheduling and the delivery board. | User (review finding) |
| D15 | M3 go-live uses a cutover date: bulk "Mark as paid before go-live" for orders fully paid in Excel; partial payments entered on the normal screen. | User (review finding) |
| D16 | Corrections: confirmed orders editable until delivered (price stays locked); Management can undo Delivered; Cancelled is final. | Builder's call (review finding) |
| D17 | Delivery is always recorded even if on-hand goes negative; flagged "recount needed". Confirmation never over-commits. **Amended by D33 (2026-11-30):** confirmation may over-commit within the oversell tolerance or with Management approval; "recount needed" means on hand < 0 only. | Builder's call (review finding) |
| D18 | Partial refunds recorded as a `refund` against customer credit, not by voiding payments. | Builder's call (review finding) |
| D19 | Opening balances are orders with `order_type = OPENING_BALANCE`, exempt from quantity/price/stock rules. | Builder's call (review finding) |
| D20 | Business time zone is Philippines (`Asia/Manila`, UTC+8); "today" for prices, orders and due dates follows it. | User, 2026-11-26 |
| D21 | Runs on an office server, OS Linux or Windows (open, Q-17), so install must work on both: Linux containers, bash + PowerShell scripts, LF-forced scripts, dumps written inside the container. Remote access (mainly Management) via the business's VPN (Tailscale or similar); nothing exposed to the internet. | User, 2026-11-26 |
| D22 | Backups: nightly `pg_dump` at 01:00 `Asia/Manila` to `./backups` on the server, kept 30 days, plus a dump before every upgrade; the business copies the folder off-site. Backup container on by default in production. Amended 2026-11-28: the backup container mounts a tmpfs at `/var/lib/postgresql` so it leaves no anonymous volume behind (06 §5). | User (accepted default), 2026-11-26 (amended 2026-11-28) |
| D23 | Stack versions: Java 25, Spring Boot 4.1.x, Angular 22.x, Node 24 LTS (build and local development, enforced by `engines` + `engine-strict` since 2026-11-28), PostgreSQL 18. Replaces the plan's Java 21 / Boot 3.5 / Angular 20 / Node 22 / PG 16, which were at or past end of support. | User (accepted recommendation), 2026-11-26 |
| D24 | Passwords: min 8, not the username, not on a common-password list, no character-class rules. Sessions end after 2 h of inactivity (configurable). Amended 2026-11-28: passwords are at most 72 bytes (bcrypt's limit); usernames are 3 to 50 characters of `a-z 0-9 . _ -`, trimmed and lower-cased, stored normalized (03 §2). | User (accepted recommendation), 2026-11-26 (amended 2026-11-28) |
| D25 | Sessions end on role change, deactivation, admin password reset, and the user's own password change (their other sessions; the current session id rotates). | User (accepted recommendation), 2026-11-28 |
| D26 | Playwright end-to-end flows (06 §2) are deferred from M0 to before M1's first feature: login → forced password change → sign out; manager creates a user; a tab left open across an upgrade. | User (accepted recommendation), 2026-11-28 |
| D27 | The compose file sets the project name `dsdms` (top-level `name:`), not the folder name `deploy`, so Docker lists the stack and its containers as `dsdms-*` on every server. Set in the file rather than `.env` so a hand-copied `.env` cannot lose it (06 §5). | User (accepted recommendation), 2026-11-28 |
| D28 | Currency is the Philippine peso (PHP, shown as ₱). Base price is quoted per litre. Money has 2 decimals, price per litre 4, quantity whole litres (matches 03 §1; Q-01). | User, 2026-11-29 |
| D29 | Pricing rules: the base price may be changed at any time, including mid-day, and the change is logged; confirmed orders keep their locked price (Q-02). Only Management sets customer price adjustments; new customers start at 0 (Q-07). Preferential pricing is only a fixed signed amount per litre; no percentage, contract or volume pricing (Q-08). | User (Q-02, Q-08 accepted defaults; Q-07), 2026-11-29 |
| D30 | A fuel receipt records litres, a reference (e.g. the delivery note number) and optional notes; no supplier or cost per litre, so no margin or stock-value reporting (Q-11). **Cost part superseded by D31 (2026-11-30).** | User (accepted default), 2026-11-29 |
| D31 | Fuel receipts record a mode (`DELIVERED` by the supplier, or `PICKED_UP` with the owner's own logistics), the purchase price per litre and, for pickups, a pickup cost per litre; landed cost = purchase + pickup. The system keeps a weighted average cost per litre: recomputed on each receipt, reset to the landed cost when on hand was ≤ 0 or the average was empty; deliveries, recounts and other movements leave it unchanged. Management can set the average directly (`COST_RESET`, reason required) for go-live and to repair a mistyped price. Average cost, stock value and margin are visible to Management only. Details: `docs/superpowers/specs/2026-11-30-fuel-cost-and-oversell-design.md` §4.1–4.3, 4.8. | User, 2026-11-30 (owner's WAC practice; reopens Q-11) |
| D32 | The selling base price stays a Management decision (D29 stands); the average cost is shown beside it as a reference with the margin. Each receipt opens a price review (Management banner) that closes when Management saves today's price or chooses "Keep current price". While a review is open, Sales may confirm at the current price only up to the **old-price litres** (stock free to sell just before the first receipt of the review); beyond that, orders go to Management. Spec §4.4–4.5. | User, 2026-11-30 |
| D33 | Overselling (orders beyond stock) is allowed up to a Management-set **oversell tolerance** in litres on the depot's total oversold position (`committed − on hand`), starting at 0. Orders beyond the tolerance or the old-price litres become `AWAITING_APPROVAL`; Management approves (at the quoted price or a typed unit price with a reason), or returns them to Sales. No base price today still blocks everyone. The dashboard shows oversold litres to procure. Spec §4.5–4.7. | User, 2026-11-30 |
| D34 | The base price is a **timeline of changes**, not one price per calendar day: each change is in force from a date and time (effective now, or scheduled ahead) until the next. No daily re-entry and no "copy to next days"; "no base price" only before the first change. No back-dating; only scheduled (future) changes can be edited or deleted; a wrong price is corrected by a new change. Orders record the change they were priced with (`base_price_id`). Replaces the per-date `daily_price` of 03 §4 and the S4 calendar. The owner's habit of setting a fresh price each morning gives way to setting it after each delivery (D32); covered in the user guide (D35). | User, 2026-11-30 |
| D35 | User training material: a short **user guide per role** (Sales, Inventory, Management, Delivery; `docs/user-guide/`, printable, written in M1's release task, words matching the screens) plus **one-line hints on screens** where behaviour isn't obvious. In-app help pages are deferred until the guide has settled through the parallel run. | User, 2026-11-30 |
| D36 | Scheduled (future) price changes are read through their own endpoint `GET /prices/scheduled` (all of them, oldest first), used by the S4 "Next" line and the dashboard's next-price tile; the dated list `/prices?from=&to=` stays a history view. A scheduled change can be edited only to another future time (never to "now": delete it and add a change effective now); several scheduled changes may coexist. "Effective now" is stored to the microsecond (PostgreSQL precision); two changes at the same instant → 409 `PRICE_TIME_TAKEN`, also when a race hits the unique index. | User, 2026-11-30 |
| D37 | The customer CSV import leaves M1 (was Task 18, droppable) and goes to "Deferred / on demand" in 07-milestones: it is go-live data work, brought back if Q-12 says yes, with M3's opening-balances import or earlier as a standalone `0.2.x`. M1 ships 18 tasks; `INVALID_CSV` is not added to the error catalogue until the import is built. | User, 2026-12-01 |
| D38 | Customer codes (`C-00042`) come from a database sequence (`customer_code_seq`), not from counting rows, so two people creating customers at once never get the same code. A create that rolls back can leave a gap in the numbers; that is accepted. | Builder (M1), 2026-12-02 |
| D39 | A price quote can go stale between the screen and the Confirm press. Confirm, create-and-confirm and approve without an own price carry `expectedUnitPrice`; if the quote has moved, the server answers 409 `PRICE_CHANGED` with the new price and the user confirms again. Nobody is ever confirmed at a price they did not see. | Builder (M1), 2026-12-02 |
| D40 | Create-and-confirm (`POST /orders` with `confirm=true`) and create-and-submit (`submit=true`) are all or nothing: if the confirmation or submission is refused (approval required, price changed, no base price), no order is saved and the screen keeps what the user typed. | Builder (M1), 2026-12-02 |
| D41 | The customer of an order cannot be changed after it is created (cancel and enter a new order instead). The price, the terms defaults and the approval checks all depend on the customer, so changing it would silently re-price or re-judge the order. | Builder (M1), 2026-12-02 |
| D42 | Undo Delivered returns the order to `CONFIRMED` with `delivery_status = UNSCHEDULED` (the litres go back to stock and the due date is forgotten), because M1 has no schedule to restore. M2 decides whether an undone delivery returns to its schedule. The `sales_order` columns that belong to M2 and M3 (`scheduled_date`, `truck_id`, `driver_id`, `completed_at`) are not in V6; those milestones add them. | Builder (M1), 2026-12-02 |
| D43 | Stock movements are not copied into `audit_log`: the stock log is the record of truth (D11) and already says who, when and why, and doubling every movement would make the audit log noisy. The audit log viewer says so in a hint; Management reads receipts, adjustments and cost resets in the Inventory log. Orders, prices, customers, settings, users and price reviews are audited as before. | Builder (M1), 2026-12-02 |
| D44 | Only future price changes can be edited or deleted; a price already in force is corrected by a new change effective now (restates D34 and D36: no back-dating, `PRICE_ALREADY_EFFECTIVE` on an attempt). | Builder (M1), 2026-12-02 |
| D45 | Management confirms a NEW order directly through `POST /orders/{id}/approve` (not only orders awaiting approval), with the same optional own unit price and reason and none of the Sales limits. One endpoint, one set of rules; the screen's Confirm button for Management opens the same approval panel. | Builder (M1), 2026-12-02 |
| D46 | Submit for approval on an order that could be confirmed now is refused with 409 `APPROVAL_NOT_NEEDED` ("This order can be confirmed now."), so an order is never parked with Management for no reason. | Builder (M1), 2026-12-02 |
| D47 | The initial-bundle warning budget is 600 kB (error stays 1 MB): the initial bundle is about 507 kB raw, about 130 kB compressed, which loads in well under a second on the office LAN, and every new screen is lazy. A 500 kB warning would print on every build and teach people to ignore warnings. | Builder (M1), 2026-12-02 |
| D48 | M1 is released as `v0.2.0` after the user's browser check, without waiting for the one-week parallel Excel run. The user demos it to the customer, who tries it and reports findings; fixes ship as `0.2.x` patch releases (branch from `main`, squash back, tag). The parallel run and the owner's average-cost check happen during that trial. | User, 2026-12-08 |
| D49 | One date format on every screen: dates `MM/DD/YYYY` (`12/21/2026`), dates with time `MM/DD/YYYY hh:mm AM/PM` (`12/21/2026 02:05 PM`), times in `Asia/Manila`. Date inputs (filters, requested delivery date, invoice date, price change date) are Material datepickers that show and accept `MM/DD/YYYY` whatever the PC's regional setting; the API still sends `yyyy-MM-dd` and ISO instants. The price change dialog's time field stays the browser's own time input. Replaces `27 Nov 2026` / `27 Nov 2026 14:05`, the Users page's `yyyy-MM-dd HH:mm`, and the browser-locale date inputs (04 "Dates and times"). | User, 2026-12-21 (trial finding, 0.2.1) |
| D50 | The New/Edit order form shows Sales how many litres can be confirmed without approval, next to **Available now**: "Confirm without approval: up to {n} L", with "fuel received, new price not set yet" while a price review is open. A ✓ while the quantity fits; amber with "This order is {x} L over, so it goes to Management for approval." when it does not, so the limit is visible before the button turns into **Submit for approval**. Litres only, no cost (D32, 4.8). For a confirmed order being edited upward the line counts the increase against the limit (the order's own litres are already committed); when over it says "This change is {x} L over, so ask Management to make this change." (matching the server's refusal; there is no Submit for approval on a confirmed order). Management, who is not limited, sees "Old-price litres left: {n} L" while a review is open. Uses the existing `confirmableLitres` and `priceReviewOpen` of `GET /stock`, and for Management `oldPriceLitresRemaining` of `GET /prices/review`; no API change. | User, 2026-12-21 (trial finding, 0.2.1) |
