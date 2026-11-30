# Fuel cost (weighted average), price review and overselling — design

_Date: 2026-11-30. Status: **approved by the user 2026-11-30**; recorded as D31–D33. **Amended the same day by D34:** the base price is a timeline of changes (each in force until the next), not one price per date; below, "today's base price" means the price in force now, and "saving today's price" means a change effective now. Changes M1 (`docs/design/07-milestones.md`) before Task 3._

## 1. Why

The owner prices diesel by looking at what his stock cost him: a **weighted average cost (WAC)** per litre over the
fuel in the depot, recomputed whenever fuel is bought. The approved design (D30, answer to Q-11) recorded no cost at
all, so the system could not give him that figure. He still sets the selling base price himself; the average cost is
his reference.

The business also takes orders beyond the stock in the depot, at the current price, and buys more fuel to cover them.
That is normal for them, but an unlimited oversell at today's price is a risk (1,000 L in stock, 50,000 L ordered),
so the owner wants to decide on those orders himself.

Success: Management sees the true average cost of the stock and the margin of the current base price; every fuel
receipt prompts a price review; Sales is never blocked by routine orders, and the risky ones (no stock behind them,
or old-price fuel used up) go to Management.

## 2. Goals, non-goals, anti-goals

Goals
- Record the cost of each fuel receipt and keep a running weighted average cost.
- Keep the selling base price a Management decision, with the cost and margin shown next to it.
- After each receipt, ask Management to review the price; limit how much is still sold at the old price meanwhile.
- Allow overselling under a Management-set tolerance (starting at 0); anything beyond it needs Management approval.

Non-goals (for now)
- Margin, stock-value or cost-of-goods **reports** (M4 may add them; this design keeps the data they need).
- Suppliers as records, purchase orders, supplier invoices or payables.
- Automatic price suggestions (cost + markup formulas). The owner decides the price.
- Email/SMS notifications. Alerts live on the dashboard and the price screen.
- FIFO or lot costing. Fuel mixes in the tank; only the average is meaningful.

Anti-goals (would be a failure even if it works)
- Sales cannot take an order because Management is unreachable for a routine order that has stock behind it.
- Sales or Delivery users see the cost or margin.
- The average cost becomes nonsense after negative stock, a typo, or a recount, with no way to repair it.

## 3. Approaches considered

**Base price source.**
(a) Base price = WAC, set automatically. (b) WAC is a reference; Management keeps setting the base price, prompted
after each receipt. **Picked (b)** — the owner wants to set the selling price himself.

**Selling while a price review is pending.**
(A) Sales may confirm at the current price only up to the "old-price litres" (stock that was free to sell when the
fuel arrived); beyond that, orders wait for Management. (B) Keep confirming at the old price with an escalating
warning. **Picked (A)** — it is the only one that protects the margin, and the old-price litres usually buy hours.

**Overselling.**
(1) Orders not covered by stock go to Management for approval, who approves at the base price or sets the order's
price. (2) A tolerance in litres within which Sales may oversell alone. (3) Split the order: stocked part now, rest
priced when fuel arrives. **Picked (1) with (2) on top, tolerance starting at 0** — matches how they sell today
(whole order, firm price), puts the big decisions with the owner, and lets him loosen it as trust builds. (3) was
dropped: the customer doesn't get one firm price, which isn't how the owner sells.

## 4. The design

### 4.1 Receiving fuel (Inventory, Management)

A receipt records:
- litres (whole, > 0), reference (e.g. delivery note no.), notes (optional) — as today;
- **mode**: `DELIVERED` (supplier delivered to the depot) or `PICKED_UP` (the owner's own logistics collected it);
- **purchase price per litre** (4 decimals, > 0);
- **pickup cost per litre** (4 decimals, ≥ 0; required, and shown, only for `PICKED_UP`; typically ₱1–2).

**Landed cost per litre** = purchase price + pickup cost (0 for `DELIVERED`).

### 4.2 Weighted average cost

The system keeps one **average cost per litre** (`avg_cost`, 4 decimals) beside on-hand and committed stock. Only
these events change it:

| Event | New average |
|---|---|
| RECEIPT, on hand before > 0 | `round_half_up((on_hand × avg_cost + litres × landed) / (on_hand + litres), 4)` |
| RECEIPT, on hand before ≤ 0 | `landed` (reset — avoids a meaningless average after negative stock) |
| RECEIPT, average still empty (stock entered but never costed) | `landed` (reset), and Management sees a warning on S4 that the opening stock was valued at this receipt's cost — fix with Set average cost if wrong |
| COST_RESET (Management) | the value entered (see 4.3) |

DELIVERY, ADJUSTMENT, COMMIT, RELEASE and DELIVERY_REVERSAL leave the average unchanged. Litres found or lost in a
recount are valued at the current average. **Stock value** is derived: `on_hand × avg_cost` (not stored).

Every movement row records `avg_cost_after`; a DELIVERY row's `avg_cost_after` is the cost per litre of the fuel that
left (kept for future margin reports). A RECEIPT row also stores mode, purchase price, pickup cost and landed cost.

Worked example (from the conversation):

| Event | Litres | Landed/L | On hand | Avg cost/L |
|---|---|---|---|---|
| Opening | | | 10,000 | 55.0000 |
| Receive (delivered) | +20,000 | 58.00 | 30,000 | 57.0000 |
| Deliver | −12,000 | | 18,000 | 57.0000 |
| Receive (picked up, 58.50 + 1.50) | +10,000 | 60.00 | 28,000 | 58.0714 |

### 4.3 Opening cost and corrections (Management)

Receipts stay immutable, like every stock movement. Two Management actions keep the average repairable:
- **Set average cost** (`COST_RESET` movement, on-hand and committed deltas 0, reason required): sets `avg_cost`
  directly. Used once at go-live (opening stock is entered with the existing recount/adjustment, then its cost with
  this), and to repair a mistyped receipt price.
- A wrong receipt **quantity** is corrected with an ADJUSTMENT, as today.

Until the first costed receipt or a COST_RESET, `avg_cost` is empty; cost and margin show as "—". Receiving fuel is never blocked by a missing cost (see 4.2).

Go-live order (recommended, not enforced): enter opening stock (recount), then Set average cost, then record receipts.

### 4.4 Base price and price review (Management)

The base price stays a Management decision (D29); since D34 it is a timeline of changes, each in force until the
next, effective now or scheduled ahead; confirmed orders keep their locked price. What changes:

- The price screen (S4) shows **average cost**, **the base price in force now** and **margin per litre** (base − average).
- Each RECEIPT opens a **price review** if none is open. The review records when it opened, the receipt that opened
  it, the base price in force then, and the **old-price litres**:
  `max(0, on_hand − committed)` just **before** that receipt.
- While a review is open, Management sees a banner on the dashboard and S4: *"Fuel received {date time} ({ref}).
  Average cost now ₱X/L (was ₱Y). Review the base price."*
- A second receipt while a review is open updates the average and the banner, but **not** the old-price litres
  (those are still the only litres bought before any unpriced fuel).
- The review closes when Management **sets a price effective now** (any value, same or new) or presses **Keep current
  price**. Both are logged. Scheduling a future change does not close it.
- A review stays open across midnight; only a Management action closes it.

### 4.5 Confirming orders — what Sales can do alone

`available = on_hand − committed` (may be negative). An order of `q` litres can be confirmed **by Sales** only if all
of these hold:

1. A base price is in force (unchanged rule). This is a hard block for **everyone**, Management included, and is not an
   approval reason: set a price first, then confirm or approve.
2. **Oversell tolerance:** `committed + q ≤ on_hand + tolerance`, where `tolerance` is a single Management setting in
   litres (default **0**). It bounds the **total** oversold position of the depot, not each order — so several orders
   can't stack past it.
3. **Old-price litres:** if a price review is open, `q ≤ old-price litres remaining`. The tolerance does not extend
   this.

A confirmation (by anyone) while a review is open reduces the old-price litres by `min(q, remaining)`. Cancelling or
reducing an order confirmed during the same open review gives those litres back (capped at the starting figure).

If any check fails, the order can still be saved; **Submit for approval** moves it to a new order status
**`AWAITING_APPROVAL`**, with the reasons recorded (`OVERSELL`, `PRICE_REVIEW`, or both). It commits no stock and has
no price yet. Sales sees the reason in plain words but no cost figures (e.g. *"Needs Management approval: 4,000 L
beyond stock"* / *"…: fuel received, new price not set"*).

### 4.6 Management approval

On an `AWAITING_APPROVAL` order, Management sees: quantity, available stock, the shortfall, old-price litres left,
average cost, the current base price, the customer's adjustment and the resulting quoted unit price, and the reasons.

- **Approve** — confirms the order exactly like a normal confirmation (price lock, COMMIT, status `CONFIRMED`), with
  none of the limits 2–3 in 4.5 (a base price must still be in force). The unit price is the quoted one (base + adjustment) or a **unit price Management types for
  this order**, with a mandatory reason; the order then records `price_overridden = true` and the reason.
  Base price and adjustment are still snapshotted for reference.
- **Return to Sales** — back to `NEW` with a reason (e.g. reduce quantity, wait for the truck).
- Management may also confirm a `NEW` order directly; limits 2–3 don't apply to Management, and the same price
  override is available.
- Sales may **withdraw** an order awaiting approval (back to `NEW`) to edit it; it can be cancelled like a NEW order.

Status flow: `NEW → AWAITING_APPROVAL → CONFIRMED`, plus `AWAITING_APPROVAL → NEW` (returned/withdrawn) and
`AWAITING_APPROVAL → CANCELLED`. Everything after `CONFIRMED` is unchanged.

Editing a confirmed order's quantity upward applies the same checks for Sales; if they fail, the edit is refused with
*"Ask Management to make this change"*. Management's edits are not limited.

### 4.7 Stock rules that change

- COMMIT may now take committed above on hand (via tolerance or Management). The old rule "COMMIT refused if
  committed > on hand" is replaced by 4.5/4.6.
- **Oversold litres** = `max(0, committed − on_hand)`. Shown on the dashboard (Management, Inventory) and S10 as
  *"Oversold — litres to procure"*. It is no longer a "recount needed" signal.
- **Recount needed** is flagged only when on hand < 0.
- DELIVERY is still always recorded, even if it takes on hand below 0 (the fuel physically left). The UI warns the
  Delivery user when on hand is below the order quantity.

### 4.8 Who sees what

| | Sales | Delivery | Payments | Inventory | Management |
|---|---|---|---|---|---|
| Enter purchase price / pickup cost on a receipt | | | | ✓ | ✓ |
| See receipt prices in the stock log | | | | ✓ | ✓ |
| See average cost, stock value, margin | | | | | ✓ |
| Set average cost (COST_RESET) | | | | | ✓ |
| See price-review banner | | | | | ✓ |
| Keep current price / set base price | | | | | ✓ |
| Set oversell tolerance | | | | | ✓ |
| Approve / return orders awaiting approval | | | | | ✓ |
| Submit / withdraw for approval | ✓ | | | | ✓ |
| See oversold litres | ✓ | | | ✓ | ✓ |

The API enforces this: cost fields are left out of responses for roles that may not see them.

### 4.9 Data (changes to `03-data-model.md`)

- `stock_level`: add `avg_cost numeric(12,4) null`.
- `stock_movement`: add `avg_cost_after numeric(12,4) null`; for RECEIPT also `receipt_mode`, `purchase_price`,
  `pickup_cost`, `landed_cost` (numeric(12,4)); new movement type `COST_RESET` (deltas 0, reason required).
- `price_review` (new; at most one open): `id`, `opened_at`, `opened_by_movement_id`, `base_price_at_open`,
  `old_price_litres_start`, `old_price_litres_remaining`, `closed_at`, `closed_by`, `close_action`
  (`PRICE_SET` / `KEPT`).
- `app_setting` (new, key/value, audited): `oversell_tolerance_litres` = 0.
- `sales_order`: status `AWAITING_APPROVAL`; `approval_reasons text[] null`, `submitted_at/by`,
  `approved_at/by` (or reuse `confirmed_at/by` + `approved = true`), `price_overridden bool default false`,
  `price_override_reason text null`, `review_id bigint null` (the open review it drew old-price litres from, for
  give-backs). Constraint `unit_price = base_price + price_adjustment` holds unless `price_overridden`.

### 4.10 API (changes to `05-api.md`)

- `POST /stock/receipts`: add `mode`, `purchasePrice`, `pickupCost`.
- `POST /stock/cost-reset`: `avgCost`, `reason` (Mgmt).
- `GET /stock`: adds `oversold`, and for Management `avgCost`, `stockValue`.
- `GET /prices/review` (Mgmt): open review or 204; `POST /prices/review/keep` (Mgmt).
- `POST /prices` effective now closes an open review (D34).
- `GET/PUT /settings/oversell-tolerance` (Mgmt).
- `POST /orders/{id}/submit`, `/approve` (`unitPrice?`, `reason?`), `/return` (`reason`), `/withdraw`.
- `POST /orders/{id}/confirm`: on a failed check returns 409 `APPROVAL_REQUIRED` with the reasons.
- `GET /orders?stage=awaiting-approval`.

### 4.11 Screens (changes to `04-screens.md`)

- **S3 Dashboard:** price-review banner (Mgmt); tile *Orders awaiting approval (n)* (Mgmt); *Oversold — litres to
  procure*; average cost and margin beside the base price tile (Mgmt).
- **S4 Base price** (renamed "Base price and cost"): average cost, margin, review banner, *Keep current price*,
  oversell tolerance setting, cost history (each receipt and cost reset with the average before/after) for Mgmt.
- **S7 Orders list:** stage *Awaiting approval*.
- **S8 New order:** if Sales can't confirm, the button reads *Submit for approval* with the reason shown.
- **S9 Order detail:** approval panel for Mgmt (figures, optional unit price + reason, Approve / Return); *Withdraw*
  for Sales.
- **S10 Inventory:** receive dialog gains mode, purchase price, pickup cost (shown for *Picked up*), and a live
  "landed cost" line; log shows receipt cost columns to Inventory/Mgmt; *Set average cost* (Mgmt); oversold figure.

## 5. Decisions to record

- **D31** — Fuel receipts record mode (delivered / picked up), purchase price and pickup cost per litre; the system
  keeps a weighted average cost per litre (rules in 4.2–4.3). Supersedes the cost part of D30; reopens Q-11's answer.
- **D32** — The base price stays a Management decision (D29 stands). Each receipt opens a price review; while open,
  Sales may sell at the old price only up to the old-price litres (4.4–4.5).
- **D33** — Overselling is allowed up to a Management tolerance (default 0 L, total position); beyond it, or beyond
  the old-price litres, orders go to Management for approval, who may set the order's unit price (4.5–4.6).
  Replaces "COMMIT refused if committed > on hand"; "recount needed" now means on hand < 0 only.

New business questions (defaults apply until answered):
- Is pickup cost always known per litre at receipt time, or sometimes only as a trip total later? *Default: per
  litre, entered at receipt; a wrong figure is repaired with Set average cost.*
- Should Inventory see the average cost? *Default: no, Management only.*

## 6. Effect on the M1 plan

Tasks 1–2 are unaffected. Task 3 (base prices backend) and Task 4 (S4) gain cost/margin display and the price
review; Task 7 (stock backend) gains costed receipts, the average, COST_RESET and the oversold figure; Task 8 (S10)
the receive dialog changes; Tasks 9–12 (orders) gain `AWAITING_APPROVAL`, the confirm checks, approval and price
override; Task 13 (dashboard) the new tiles and banner. Since price review depends on stock receipts, the plan
should build stock (Task 7) before the price review part of Task 3, or split Task 3. The plan is revised (Opus)
after this design is approved.

## 7. Left to the builder

- Exact wording of banners and messages, layout within the screens above.
- Whether approval uses separate `approved_at/by` columns or `confirmed_at/by` plus a flag.
- How the old-price litres give-back is bookkept, provided it is exact and capped at the starting figure.
- Where the tolerance setting sits on S4.
- Migration numbering and whether `app_setting` is a generic table or a single-row table.
