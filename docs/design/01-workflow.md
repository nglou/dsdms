# 01 — Order Workflow

## 1. Why three statuses instead of one

The business describes one line: New → Confirmed → For Delivery Schedule → Customer Received → For Payment Collection → Payment Received → Completed.

Payment does not happen in one fixed place on that line. Prepaid orders are paid before delivery, COD during, postpaid after, and any of them can be paid in parts. So each order carries three statuses:

| Status | Values | Owned by |
|--------|--------|----------|
| `order_status` (lifecycle) | `NEW`, `AWAITING_APPROVAL`, `CONFIRMED`, `CANCELLED`, `COMPLETED` | Sales (Management approves; system sets COMPLETED) |
| `delivery_status` | `UNSCHEDULED`, `SCHEDULED`, `DELIVERED` | Delivery |
| `payment_status` | `UNPAID`, `PARTIAL`, `PAID` | Derived from payment allocations |

### Mapping to the business's names

| Business name | How it shows in DSDMS |
|---------------|------------------------|
| New | `order_status = NEW` |
| Awaiting approval (D33) | `order_status = AWAITING_APPROVAL` |
| Confirmed | `order_status = CONFIRMED` |
| For Delivery Schedule | `CONFIRMED` and `delivery_status` in (`UNSCHEDULED`, `SCHEDULED`) |
| Customer Received | `delivery_status = DELIVERED` |
| For Payment Collection | `CONFIRMED`, balance > 0, and *collectible* (see §5) |
| Payment Received | `payment_status` in (`PARTIAL`, `PAID`) |
| Completed | `order_status = COMPLETED` (set automatically when `DELIVERED` and `PAID`) |

Screens and filters use the business names; the three fields drive them.

## 2. Lifecycle

```mermaid
stateDiagram-v2
    [*] --> NEW : Sales records the call
    NEW --> CONFIRMED : Sales confirms (same day)\nprice locked, stock committed
    NEW --> CANCELLED : Customer declines / no stock
    NEW --> AWAITING_APPROVAL : beyond oversell tolerance or\nold-price litres (D32, D33)
    AWAITING_APPROVAL --> CONFIRMED : Management approves
    AWAITING_APPROVAL --> NEW : returned / withdrawn
    AWAITING_APPROVAL --> CANCELLED : cancelled
    CONFIRMED --> CANCELLED : Cancel before delivery\ncommitted stock released
    CONFIRMED --> COMPLETED : DELIVERED and PAID (automatic)
    COMPLETED --> CONFIRMED : payment voided / allocation reversed\n(balance reopens)
    COMPLETED --> [*]
    CANCELLED --> [*]
```

```mermaid
stateDiagram-v2
    direction LR
    [*] --> UNSCHEDULED : on confirm
    UNSCHEDULED --> SCHEDULED : date + truck/driver assigned
    SCHEDULED --> UNSCHEDULED : unassign
    SCHEDULED --> SCHEDULED : reassign
    SCHEDULED --> DELIVERED : mark delivered
```

```mermaid
stateDiagram-v2
    direction LR
    [*] --> UNPAID
    UNPAID --> PARTIAL : allocation < total
    UNPAID --> PAID : allocation = total
    PARTIAL --> PAID
    PARTIAL --> UNPAID : allocation removed / payment voided
    PAID --> PARTIAL : allocation removed / payment voided
```

## 3. Step by step

### 3.1 New — Sales takes the call
Sales records:
- Customer (search existing; or add a new one — see 3.2)
- Quantity in litres
- Requested delivery date
- Delivery address (one of the customer's delivery addresses, or add one)
- Payment terms (defaults from customer; may be overridden per order) and expected payment method (cash, cheque, bank transfer, …)
- Whether the customer wants a sales invoice
- Notes

The screen shows live: **available stock** and **quoted unit price** (the base price in force now + customer adjustment). If no base price has been set yet, the order can be saved as NEW but cannot be confirmed. If Sales may not confirm it alone (§3.3a), the screen offers **Submit for approval** instead and says why.

An order number is assigned when the order is first saved (format in `03-data-model.md`).

### 3.2 New customers
Sales can create a customer inline: name, contact person, phone, email, office address, at least one delivery address, default payment terms. A new customer gets a price adjustment of 0 unless Management sets one. Only Management sets or changes adjustments (Q-07, D29).

### 3.3 Confirmed — price and stock locked
On confirm, in one database transaction:
1. Re-read the base price in force now (D34) and the customer's adjustment; set `unit_price = base + adjustment` and `total_amount = unit_price × quantity`. These never change afterwards.
2. Check the selling limits (§3.3a) unless the user is Management. If they fail, refuse with the reasons; Sales can submit the order for approval.
3. Add the quantity to **committed** stock and write a `COMMIT` entry to the stock log.
4. Set `order_status = CONFIRMED`, `delivery_status = UNSCHEDULED`. For PREPAID, set `payment_due_date` now (§5); COD and POSTPAID get theirs later.

The rule (D3) is that orders are confirmed the same day they are taken. Exceptions (an order left NEW overnight) are **[Q-03]**. Default: it stays NEW; if confirmed on a later day it is priced at the base price in force at confirmation and the screen warns that the quote has changed.

### 3.3a Selling limits and Management approval (D32, D33)
Sales may confirm alone only if: a base price is in force (this one blocks everyone); `committed + quantity ≤ on hand + oversell tolerance` (a Management setting in litres, default 0, on the depot's total); and, while a price review is open (§4), `quantity ≤ old-price litres remaining`. Otherwise the order goes to `AWAITING_APPROVAL` with the reasons (`OVERSELL`, `PRICE_REVIEW`); no stock is committed and no price is set. Management sees the shortfall, average cost and quote, then **approves** (confirmation as in §3.3, limits skipped; unit price = the quote or a price Management types with a reason, recorded as an override) or **returns** it to NEW with a reason. Sales may withdraw it to NEW to edit it. Any confirmation during an open review uses up old-price litres; cancelling or reducing such an order gives them back. Full rules: `docs/superpowers/specs/2026-11-30-fuel-cost-and-oversell-design.md` §4.5–4.6.

### 3.4 For Delivery Schedule — Delivery team
The delivery board lists confirmed, undelivered orders by requested date. The team sets a scheduled date and a truck and/or driver. No conflict checks. Requested vs scheduled date may differ; both are kept.

### 3.5 Customer Received
When the customer signs the delivery receipt, Delivery marks the order **Delivered** (user and time recorded automatically). In one transaction:
- `delivery_status = DELIVERED`, `delivered_at = now`
- Committed stock decreases and on-hand stock decreases by the quantity (`DELIVERY` stock log entry)
- If the customer asked for an invoice, the invoice number and date can be entered now or later by Sales/Payments.

Prepaid orders not fully paid at delivery time: **[Q-05]**. Default: allowed, with a visible warning on the delivery board.

### 3.6 Payment collection and receipt — Payments team
See §5 and `03-data-model.md` §6. A payment is recorded once and allocated to one or more orders of the same customer. `payment_status` and balance update immediately.

Stock below the order quantity at delivery (builder's call): the fuel has physically left, so delivery is **always recorded**, even if it takes on-hand below zero. A negative on-hand is flagged on the dashboard and Inventory as "recount needed". Committed may exceed on hand only through the oversell tolerance or a Management approval (D33); `committed − on hand` is shown as **oversold litres to procure**, not as a recount signal.

### 3.6a Corrections after confirmation (builder's call)
- **Edit a confirmed, undelivered order** (Sales, Management): quantity, delivery address, requested date, payment terms, notes. Price stays locked. A quantity change writes a `COMMIT`/`RELEASE` movement for the difference; an increase by Sales must pass the selling limits (§3.3a) or is refused with "Ask Management to make this change". Not allowed once delivered.
- **Undo Delivered** (Management only, reason required): `delivery_status` back to `SCHEDULED`, a `DELIVERY_REVERSAL` movement restores on-hand and committed; due dates recomputed.
- **Cancelled is final.** Re-enter the order if it was cancelled by mistake.

### 3.7 Completed
When an order is both `DELIVERED` and `PAID`, the system sets `order_status = COMPLETED`. If a payment is later voided (e.g. bounced cheque), the order returns to `CONFIRMED`.

### 3.8 Cancelled
Allowed from NEW or CONFIRMED while not DELIVERED. Requires a reason. If CONFIRMED, committed stock is released (`RELEASE` log entry). Any payments allocated to the order are un-allocated and become customer credit. If the money is handed back, Payments records a **refund** against the customer's credit (amount, date, method, reference), which reduces the credit. Whether the business refunds or keeps it as credit is **[Q-06]**. Roles allowed: Sales, Management.

## 4. Pricing

- **Base price** (D34): set by Management as a timeline of changes; each change is in force from its date and time until the next one. A change is effective now or scheduled ahead (e.g. "64.00 from 1 Dec 00:00"). It carries over days; there is no daily re-entry. No back-dating; scheduled changes can be edited or deleted until they take effect.
- **Average cost** (D31): the weighted average cost per litre of the fuel in stock, kept by the system from fuel receipts (purchase price + pickup cost for pickups). Shown to Management beside the base price with the margin (base − average); it never sets the price itself.
- **Price review** (D32): every fuel receipt asks Management to review the base price. While the review is open, Sales may sell at the current price only up to the old-price litres (§3.3a). Saving today's price or choosing "Keep current price" closes it.
- **Customer adjustment**: a signed amount per litre (e.g. −0.50, +0.25). This is the only form of preferential pricing: no percentage, contract or volume pricing (Q-08, D29).
- **Unit price** = base price in force at confirmation + customer adjustment, locked at confirmation; the order records which price change it used. Exception: Management may type an order's unit price when approving it (reason required, recorded as an override; D33).
- Changing the base price at any time, including several times a day, is allowed (each change is kept), and does **not** change confirmed orders (Q-02, D29, D34).
- No base price set yet → dashboard shows a red banner; nobody can confirm.
- Currency and precision (Q-01, D28): Philippine peso (PHP, shown as ₱); prices per litre stored to 4 decimals, money to 2 decimals, quantity in whole litres. Rounding: `total = round_half_up(unit_price × quantity, 2)`.

## 5. Payment terms and when an order is "collectible"

| Term | Collectible from | Due date |
|------|------------------|----------|
| `PREPAID` | Confirmation | Requested delivery date — set at confirmation |
| `COD` | Scheduled delivery date | Scheduled date — set when scheduled, updated on reschedule, fixed to the actual date on delivery |
| `POSTPAID` (N days) | Delivery | `delivered_at` date + N days — set on delivery |

- Every term allows partial payments.
- **Overdue**: balance > 0 and today > due date. Postpaid orders get a due date only once delivered.
- The payments screen lists collectible orders sorted by due date, with overdue highlighted.
- Credit limits for postpaid customers: **[Q-09]**. Default: none.

## 6. Payments covering several orders

1. Payments records the payment: customer, amount, method, reference (cheque number, bank, transfer ref), date received.
2. The screen lists that customer's orders with a balance, oldest due first, and pre-fills an allocation oldest-first. The user can change the amounts.
3. Rules: each allocation > 0; allocation to an order ≤ its balance; total allocated ≤ payment amount.
4. Any unallocated amount stays as **customer credit** and can be allocated to future orders later (same screen, "apply credit").
5. Payments are never deleted. A wrong or bounced payment is **voided** with a reason; its allocations are reversed and the affected orders' statuses recomputed.

Cheques: count as paid when received or when cleared? **[Q-04]**. Default: when received; bounced cheques are voided.

## 7. History

Every change to an order (status, schedule, assignment, invoice number, cancellation), payment, allocation, price, customer and stock is written to an audit log with user, timestamp, and before/after values. The order detail screen shows its own timeline.
