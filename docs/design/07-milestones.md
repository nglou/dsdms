# 07 — Milestones

Approach A: one workflow stage per milestone. Each milestone is released as a versioned Docker deployment and retires a piece of the Excel tracking.

## M0 — Foundation (`0.1.0`)
**Scope**
- Repo layout (`frontend/`, `backend/`, `deploy/`, `docs/`), Maven + Angular builds, Dockerfiles, `docker-compose.yml`.
- Flyway set up with `V1` (users, roles, audit_log, number_sequence, Spring Session tables).
- Login/logout, change password, admin bootstrap, user management (S1, S2).
- App shell: menu by role, version in footer, error handling.
- Audit log plumbing.

**Done when** a fresh `docker compose up` on a clean machine gives a working login; a second image version with a dummy migration upgrades it without data loss.

**Business inputs needed before release:** Q-14 (hosting; mostly answered, D21), Q-15 (backups; answered, D22), Q-17 (server OS, only affects the install guide).

## M1 — Taking orders, price, inventory (`0.2.0`)
**Scope**
- Base price as a timeline of changes (effective now or scheduled) + dashboard price tile and "no price yet" banner (S3, S4; D34).
- User guide per role and screen hints (D35).
- Customers with delivery addresses (S5, S6). (The customer CSV import moved out of M1 to "Deferred / on demand", D37.)
- Inventory: stock level, receive (with purchase price and pickup cost), adjust, log, verify (S10); weighted average cost, Set average cost (D31).
- Price review after each receipt, old-price litres, oversell tolerance, orders awaiting Management approval with optional unit-price override (D32, D33).
- Orders: create NEW, edit, confirm (price lock + stock commit), cancel (release), invoice no. entry, list with stage filter, detail with timeline (S7–S9).
- **Bare "Mark delivered"** button on the order detail (Delivery, Mgmt): no truck/driver; writes the `DELIVERY` stock movement so stock is right from M1. Undo Delivered (Mgmt). (Decision D14.)
- Basic audit log viewer (S16).

**Done when** Sales can take and confirm a day's orders with correct prices and committed stock; Inventory can record receipts and recounts; the average cost matches the owner's own calculation; numbers match a parallel Excel run for one week.
*Amended 2026-12-08 (D48):* M1 is released as `v0.2.0` before the parallel run; the customer's own trial takes its place, and findings ship as `0.2.x` patch releases.

**Retires:** stock spreadsheet, order intake spreadsheet.

**Business inputs:** Q-01, Q-02, Q-03, Q-07, Q-08, Q-11, Q-12.

## M2 — Delivery (`0.3.0`)
**Scope**
- Trucks and drivers (S12).
- Delivery board: schedule date, assign truck/driver, mark delivered from the board (S11). (Mark delivered and its stock deduction already exist from M1.)
- Prepaid-unpaid warning on the board.
- Dashboard delivery tiles.

**Done when** every delivery in a week is scheduled and closed in the app; on-hand stock matches the physical dip check within the business's tolerance.

**Retires:** delivery schedule spreadsheet.

**Business inputs:** Q-05.

## M3 — Payments (`0.4.0`)
**Scope**
- Record payment, allocate to many orders, customer credit, apply credit, reverse allocation, void payment (S14, S15).
- Collections / receivables list with due dates and overdue (S13).
- Automatic `PAID` → `COMPLETED`.
- Customer statement and credit on customer detail.
- Opening balances import if Q-12 says so.
- **Payment cutover** (Decision D15): a go-live (cutover) date is configured. Orders created in M1–M2 are caught up as follows:
  - Orders fully paid before cutover: bulk action **"Mark as paid before go-live"** on the Collections screen (Mgmt/Payments) — select orders, confirm; the system creates one payment per customer with method `PRE_GO_LIVE`, received date = cutover date, allocated in full to the selected orders. Keeps every balance rule intact; no special-case statuses.
  - Orders partly paid before cutover: Payments team enters those payments on the normal Record payment screen.
  - From cutover on, payments are recorded only in DSDMS.

**Release checklist item:** business agrees the cutover date and the Payments team blocks time for the catch-up.
- Dashboard collection tiles.
- **Revisit from M1:** the orders list "Customer Received" stage filter will also match COMPLETED orders once payments drive that status, and the dashboard counts COMPLETED as delivered. Decide in M3 whether each should split them or keep them together.

**Done when** all payments for a month are recorded in the app and every customer's balance agrees with the business's own records.

**Retires:** collections spreadsheet.

**Business inputs:** Q-04, Q-06, Q-09, Q-10.

## M4 — Dashboard and reports (`1.0.0`)
**Scope** to be agreed with the business (Q-13). Likely candidates: daily sales volume and value, stock trend, receivables ageing (0–30/31–60/61–90/90+), top customers, export to Excel/CSV.

**Done when** the owner uses the dashboard daily instead of asking staff for spreadsheet summaries.

## Deferred / on demand

Work taken out of a milestone, each with what brings it back. Not a milestone of its own.

- **Customer CSV import** (was M1 Task 18; D37). Comes back if Q-12 says the existing customers must be imported. It is go-live data work: it lands with M3's go-live data import (opening balances, same question), or earlier as a small standalone release (e.g. `0.2.1`) if the business goes live on M1 with a long customer list. Useful only before customers are entered by hand. Spec kept in the M1 plan, Task 18; the code is independent of the rest.
