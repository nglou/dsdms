# 03 — Data Model (PostgreSQL)

Conventions (builder's call):
- Table names singular snake_case; `id bigint generated always as identity` primary keys.
- Every table has `created_at timestamptz`, `created_by bigint → app_user`, `updated_at`, `updated_by`, and `version int` (optimistic locking).
- Money `numeric(14,2)`; unit prices `numeric(12,4)`; litres `integer`.
- Business dates (delivery dates, due dates) are `date` in the business's time zone: `Asia/Manila` (config setting `APP_TIMEZONE`, D20).
- Enums stored as `text` with `CHECK` constraints (easier to migrate than PG enum types).
- Exemptions from the audit columns above: join and log tables (`user_role`, `audit_log`), the Spring Session tables, and `number_sequence` (a counter row updated inside the transaction that uses it; the owning order or payment carries the audit columns).

## 1. Overview

```mermaid
erDiagram
    APP_USER ||--o{ USER_ROLE : has
    CUSTOMER ||--o{ CUSTOMER_ADDRESS : has
    CUSTOMER ||--o{ SALES_ORDER : places
    CUSTOMER ||--o{ PAYMENT : makes
    CUSTOMER_ADDRESS ||--o{ SALES_ORDER : "delivered to"
    BASE_PRICE ||--o{ SALES_ORDER : "priced by"
    TRUCK ||--o{ SALES_ORDER : carries
    DRIVER ||--o{ SALES_ORDER : drives
    SALES_ORDER ||--o{ PAYMENT_ALLOCATION : "paid by"
    PAYMENT ||--o{ PAYMENT_ALLOCATION : "split into"
    SALES_ORDER ||--o{ STOCK_MOVEMENT : causes
```

## 2. Users and roles

**app_user**: `id`, `username` (unique), `password_hash` (bcrypt), `full_name`, `active bool`, `last_login_at`.

Username rule (D24): 3 to 50 characters from `a-z 0-9 . _ -`; the app trims and lower-cases what is typed, so `" Admin "` and `admin` are the same user, and only the normalized form is stored (a `CHECK` enforces it). Passwords are at most 72 bytes (bcrypt's limit) as well as at least 8 characters.

**user_role**: `user_id`, `role` ∈ {`SALES`, `DELIVERY`, `PAYMENTS`, `INVENTORY`, `MANAGEMENT`}; PK (`user_id`, `role`).

Users are deactivated, never deleted (they are referenced by audit columns).

## 3. Customers

**customer**
| Field | Type | Notes |
|---|---|---|
| id | bigint | |
| code | text unique | e.g. `C-00042`, generated from the database sequence `customer_code_seq` (D38); gaps are possible after a rolled-back create |
| name | text | company or person |
| contact_person, phone, email | text | |
| office_address | text | free text (multi-line) |
| tax_id | text null | for invoices, optional |
| default_payment_term | text | `PREPAID` / `COD` / `POSTPAID` |
| default_postpaid_days | int null | required if POSTPAID |
| price_adjustment | numeric(12,4) | signed, per litre, default 0 |
| active | bool | |
| notes | text | |

**customer_address** (delivery addresses): `id`, `customer_id`, `label` (e.g. "Plant 2"), `address` text, `contact_person`, `phone`, `active`.

**Customer credit** is not stored; it is derived: `Σ payment.amount (ACTIVE) − Σ active allocations of those payments − Σ refund.amount (ACTIVE)`.

## 4. Pricing

**base_price** (D34, replaces the per-date `daily_price`): `id`, `effective_from timestamptz unique`, `base_price numeric(12,4)`, `notes`. The price in force at time *t* is the row with the latest `effective_from ≤ t`. Rows in the past are never changed; future rows may be edited or deleted. Changes go to the audit log.

**price_review** (D32; at most one open): `id`, `opened_at`, `opened_by_movement_id` (the first RECEIPT), `base_price_at_open`, `avg_cost_before`, `old_price_litres_start`, `old_price_litres_remaining`, `closed_at`, `closed_by`, `close_action` (`PRICE_SET` / `KEPT`). A partial unique index `price_review_one_open` (on `(true) WHERE closed_at IS NULL`) lets the database itself refuse a second open review.

**app_setting** (D33): key/value, audited; `oversell_tolerance_litres` (default 0).

## 5. Orders

**sales_order**
| Field | Type | Notes |
|---|---|---|
| id | bigint | |
| order_no | text unique | `SO-YYMMDD-NNNN`, sequence resets daily (builder's call) |
| order_type | text | `STANDARD` / `OPENING_BALANCE` (see §10) |
| customer_id | bigint | |
| delivery_address_id | bigint | |
| quantity_litres | int | > 0 |
| requested_delivery_date | date | |
| payment_term | text | copied from customer, editable before confirm |
| postpaid_days | int null | |
| expected_payment_method | text | `CASH` / `CHEQUE` / `BANK_TRANSFER` / `OTHER` |
| invoice_requested | bool | |
| invoice_no | text null | from the business's booklet |
| invoice_date | date null | |
| order_status | text | `NEW` / `AWAITING_APPROVAL` / `CONFIRMED` / `CANCELLED` / `COMPLETED` |
| delivery_status | text | `UNSCHEDULED` / `SCHEDULED` / `DELIVERED` (null while NEW) |
| payment_status | text | `UNPAID` / `PARTIAL` / `PAID` (stored, recomputed on every allocation change) |
| base_price_id | bigint null | the `base_price` change in force at confirmation (D34) |
| base_price | numeric(12,4) null | snapshot on confirm |
| price_adjustment | numeric(12,4) null | snapshot on confirm |
| unit_price | numeric(12,4) null | base + adjustment, unless `price_overridden` |
| price_overridden / price_override_reason | bool / text null | Management typed the unit price on approval (D33) |
| approval_reasons | text[] null | `OVERSELL`, `PRICE_REVIEW`; set on submit |
| submitted_at / submitted_by, approved_at / approved_by | | approval trail |
| review_id / old_price_litres_taken | bigint null / int | the open price review this order drew old-price litres from, and how many (for give-backs) |
| total_amount | numeric(14,2) null | |
| amount_paid | numeric(14,2) | Σ active allocations, maintained with payment_status |
| payment_due_date | date null | see 01-workflow §5 |
| confirmed_at / confirmed_by | | |
| scheduled_date | date null | **M2** (not in V6) |
| truck_id, driver_id | bigint null | **M2** (not in V6) |
| delivered_at / delivered_by | | |
| cancelled_at / cancelled_by / cancel_reason | | |
| completed_at | | **M3** (not in V6); `order_status = COMPLETED` is allowed by the check but nothing sets it yet |
| notes | text | |

V6 (M1) creates `sales_order` without the M2 and M3 columns above (`scheduled_date`, `truck_id`, `driver_id`, `completed_at`); those milestones add them with their own migrations (D42).

Balance = `total_amount − amount_paid` (computed, not stored).

Constraints worth enforcing in the database:
- `unit_price`, `total_amount`, `base_price_id` not null once confirmed.
- `amount_paid ≤ total_amount`.
- `delivered_at` not null ⇔ `delivery_status = DELIVERED`.

## 6. Payments

**payment**
| Field | Type | Notes |
|---|---|---|
| id | bigint | |
| payment_no | text unique | `PY-YYMMDD-NNNN` |
| customer_id | bigint | |
| amount | numeric(14,2) | > 0 |
| method | text | `CASH` / `CHEQUE` / `BANK_TRANSFER` / `OTHER` / `PRE_GO_LIVE` (M3 cutover catch-up only) |
| reference | text null | cheque no., transfer ref |
| bank | text null | |
| cheque_date | date null | |
| received_date | date | |
| status | text | `ACTIVE` / `VOIDED` |
| voided_at / voided_by / void_reason | | |
| notes | text | |

**payment_allocation**: `id`, `payment_id`, `order_id`, `amount numeric(14,2) > 0`, `active bool`, `reversed_at`, `reversed_by`.
- Allocations are never edited in place. Changing an allocation = reverse the old row (active=false) + insert a new one. Gives a full trail.
- Order and payment must belong to the same customer.
- Σ active allocations per payment ≤ payment.amount; per order ≤ order.total_amount. Enforced in the service layer inside a transaction that locks the payment row and the affected order rows (`SELECT … FOR UPDATE`).

**refund** (builder's call): `id`, `customer_id`, `amount > 0`, `method`, `reference`, `refund_date`, `status` (`ACTIVE`/`VOIDED`), `reason`. Paid out of customer credit; amount ≤ current credit. Lets a partial refund be recorded without voiding the original payment.

## 7. Stock

**stock_movement** (the log; record of truth)
| Field | Type | Notes |
|---|---|---|
| id | bigint | |
| movement_type | text | see below |
| on_hand_delta | int | litres, signed |
| committed_delta | int | litres, signed |
| order_id | bigint null | |
| reference | text null | supplier delivery note no., etc. |
| reason | text null | required for ADJUSTMENT |
| on_hand_after, committed_after | int | running totals, for easy reading |
| created_at, created_by | | |

| movement_type | on_hand_delta | committed_delta | Trigger |
|---|---|---|---|
| `RECEIPT` | +q | 0 | Inventory records fuel received |
| `ADJUSTMENT` | ±q | 0 | Inventory recount / correction (reason required) |
| `COMMIT` | 0 | +q | Order confirmed |
| `RELEASE` | 0 | −q | Confirmed order cancelled |
| `DELIVERY` | −q | −q | Order marked delivered |
| `DELIVERY_REVERSAL` | +q | +q | Management undoes a Delivered mark |
| `COST_RESET` | 0 | 0 | Management sets the average cost (go-live, repair); reason required (D31) |
| `COMMIT` / `RELEASE` on edit | 0 | ±diff | Quantity of a confirmed order edited |

Cost columns (D31): every movement records `avg_cost_after numeric(12,4) null`; a RECEIPT also `receipt_mode` (`DELIVERED`/`PICKED_UP`), `purchase_price`, `pickup_cost`, `landed_cost` (numeric(12,4)).

**stock_level** (single row, cache + lock; the primary key is `id smallint CHECK (id = 1)`, so a second row cannot exist until M4 adds depots): `on_hand int`, `committed int`, `avg_cost numeric(12,4) null` (D31), `version`. Every stock change runs in a transaction that `SELECT … FOR UPDATE`s this row, validates, inserts the movement, and updates the row. This prevents two people committing the same litres. A management check ("recompute from log") verifies `stock_level` equals the sums of `stock_movement`.

Rules: `committed ≥ 0`; committed may exceed on hand only through the oversell tolerance or a Management approval, checked by the order service (D33); RECEIPT and ADJUSTMENT may not take on hand below 0. DELIVERY is always accepted, even if on hand goes below 0, because the fuel has physically left; negative on hand is flagged on the dashboard as "recount needed"; `committed − on hand` > 0 is shown as oversold litres to procure (D33). No database CHECK on `on_hand ≥ 0` for that reason.

A RECEIPT records litres, a reference, optional notes, its mode and its cost (D31; supersedes the cost part of D30). Average cost: on a RECEIPT, `round_half_up((on_hand × avg + litres × landed) / (on_hand + litres), 4)` if on hand before > 0 and the average is set, else `landed`; COST_RESET sets it; nothing else changes it. Stock value = `on_hand × avg_cost`, derived. No supplier record.

## 8. Trucks, drivers, audit

**truck**: `id`, `plate_no unique`, `description`, `capacity_litres int null` (informational only), `active`.

**driver**: `id`, `name`, `phone`, `license_no`, `active`. (Drivers are not app users in v1.)

**audit_log**: `id`, `entity_type`, `entity_id`, `action`, `changed_by`, `changed_at`, `before jsonb`, `after jsonb`. Written by the service layer for every create/update/status change of the entities above.

**number_sequence**: `prefix`, `seq_date`, `last_value` — used to generate `SO-` and `PY-` numbers inside the same transaction.

## 9. Adding depots later (not in v1)

1. Add `depot` table; insert one row for the existing depot.
2. Add `depot_id` to `stock_movement`, `stock_level` (one row per depot), `sales_order`, `truck`; backfill with the existing depot id; set NOT NULL.
3. Stock checks become per depot; order confirm chooses a depot.
One Flyway migration plus service changes; no data loss.

## 10. Data import from Excel

Whether existing customers (and open orders / balances) are imported is **[Q-12]** (open; the user expects it may be unnecessary). If yes: a one-off CSV import for customers + delivery addresses in M1, and opening balances in M3.

Opening balances (builder's call): stored as `sales_order` rows with `order_type = OPENING_BALANCE` (normal orders are `order_type = STANDARD`). They carry `total_amount` and a `payment_due_date` only; quantity, price and stock rules don't apply (CHECK constraints are conditional on `order_type`); `delivery_status = DELIVERED`, no stock movement. This lets the normal payment-allocation screens settle them.
