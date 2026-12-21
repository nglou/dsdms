# 04 — Screens

Layout (builder's call): top bar with user and logout; left menu showing only what the user's roles allow. Desktop browser first; usable on a tablet. Mockups are rough; look and feel is left to the builder.

## Screen list

| # | Screen | Roles | Milestone |
|---|--------|-------|-----------|
| S1 | Login | all | M0 |
| S2 | Users | Management | M0 |
| S3 | Dashboard | all (tiles per role) | M1 (price + stock), grows to M4 |
| S4 | Base price | Management (edit), others view | M1 |
| S5 | Customers list | Sales, Mgmt (+ view: Delivery, Payments) | M1 |
| S6 | Customer detail / edit | same | M1 (credit + statement in M3) |
| S7 | Orders list | all | M1 |
| S8 | New / edit order | Sales, Mgmt | M1 |
| S9 | Order detail | all | M1 (incl. bare Mark delivered; schedule M2, payments M3) |
| S10 | Inventory | all view; Inventory, Mgmt edit | M1 |
| S11 | Delivery board | Delivery, Mgmt | M2 |
| S12 | Trucks & drivers | Delivery, Mgmt | M2 |
| S13 | Collections (receivables) | Payments, Mgmt | M3 |
| S14 | Record payment + allocate | Payments, Mgmt | M3 |
| S15 | Payments list | Payments, Mgmt | M3 |
| S16 | Audit log | Mgmt | M1 (basic) |

---

## Dates and times (D49)

Every screen shows dates as `MM/DD/YYYY` (`12/21/2026`) and dates with a time as `MM/DD/YYYY hh:mm AM/PM` (`12/21/2026 02:05 PM`), in Manila time (D20). There is no other date format on any screen.

Date inputs are datepickers: a text box that shows and accepts `MM/DD/YYYY` (typed, or picked from the calendar button), the same on every PC whatever its regional setting; "today" in the calendar is today in Manila. A date that cannot be read shows "Enter the date as MM/DD/YYYY." The price change dialog's time field stays the browser's own time input.

---

## Screen hints (D35)

Screens carry a one-line hint (ⓘ) where behaviour isn't obvious; the exact texts are in the M1 plan's Global Constraints and must match the user guide (`docs/user-guide/`).

## S3 Dashboard (Management view, M1)

```
┌───────────────────────────────────────────────────────────────────────┐
│ DSDMS                                          Today: Thu 11/26/2026  │
├───────────────────────────────────────────────────────────────────────┤
│ ⚠ No base price has been set yet.  [ Set the price ]                  │  ← red banner when none yet
│ ⚠ Fuel received 30 Nov 10:15 (DN 55120). Average cost now 58.0714/L   │  ← price review open (Mgmt, D32)
│   (was 57.0000). Review the base price.  [ Review price ]             │
├──────────────────────────┬────────────────────────────────────────────┤
│ BASE PRICE               │ STOCK (litres)                             │
│ Now       62.5000 /L     │ On hand     48,000                         │
│ Tomorrow  62.7500 /L     │ Committed   12,500                         │
│ Fri 28    — not set —    │ Available   35,500                         │
│ [ Open prices ]          │ [ Open inventory ]                         │
├──────────────────────────┴────────────────────────────────────────────┤
│ ORDERS TODAY   New 3 · Confirmed 7 · Delivered 4 · Cancelled 0        │
│ DELIVERIES     Unscheduled 5 · Scheduled for today 6                  │  (M2)
│ COLLECTIONS    Due today 4 (210,000) · Overdue 2 (95,500)         │  (M3)
│ APPROVALS      2 orders awaiting approval                [ Open ]     │  (Mgmt, D33)
│ OVERSOLD       4,000 L to procure                                     │  (D33)
│ ALERTS         1 stock adjustment today · 0 voided payments           │
└───────────────────────────────────────────────────────────────────────┘
```
Management also sees the average cost and margin under the base price (D31). Other roles see the tiles for their own work (Sales: price + available stock + their open NEW orders; Delivery: deliveries; Payments: collections; Inventory: stock). More dashboard content is decided in M4 **[Q-13]**. Money is shown in Philippine pesos with the ₱ symbol (Q-01, D28).

## S4 Base price

A timeline of price changes (D34): each is in force from its date and time until the next.

```
┌ Base price ─────────────────────────────────────────────────────────┐
│ Current   62.5000 /L   since 30 Nov 07:02 · set by M. Cruz           │
│ Next      64.0000 /L   from 1 Dec 00:00 (scheduled)   [Edit][Delete] │
│ ⓘ A price stays in force until you change it. Change it after fuel  │
│   arrives, or schedule a change ahead.                               │
│                                         [ Change price ]  (Mgmt)     │
│ Changes   From [ 1 Nov ] To [ 30 Nov ]                               │
│ From              Price     Notes                 Set by             │
│ 30 Nov 14:15      63.0000   after DN 55120        M. Cruz            │
│ 30 Nov 07:02      62.5000                         M. Cruz            │
│ 27 Nov 08:00      62.7500                         M. Cruz            │
└──────────────────────────────────────────────────────────────────────┘
```
Change price dialog: price per litre, **Effective now** (default) or **From** a date and time, notes.

Management additions (D31–D33; screen renamed "Base price and cost"):

```
┌ Cost and review (Management) ──────────────────────────────────────┐
│ ⚠ Fuel received 30 Nov 10:15 (DN 55120). Review price.              │
│ Average cost now   58.0714 /L   (was 57.0000)                       │
│ Base price now     62.5000 /L   margin 4.4286 /L                    │
│ Old-price litres left  9,000 L                                      │
│ [ Keep current price ]   (or change the price effective now)        │
│ Oversell tolerance [ 0 ] L  [ Save ]                                │
│ Cost history: receipts and cost resets, avg after each              │
└─────────────────────────────────────────────────────────────────────┘
```

## S5 Customers list / S6 Customer detail

```
┌ Customers ─────────────────────────────── [ + New customer ] ──┐
│ Search [ acme            ]   Terms [All ▾]  Active [✓]         │
│ Code     Name              Terms        Adj/L    Balance  Credit│
│ C-00042  Acme Construction POSTPAID 30  -0.5000  120,000    0   │
│ C-00051  Bayview Farms     COD          +0.0000        0  1,500 │
└────────────────────────────────────────────────────────────────┘

┌ Customer C-00042 Acme Construction ───────────────── [ Edit ] ──┐
│ Contact: J. Reyes 0917…   Email: …   Tax ID: …                  │
│ Office: 12 Main St, …                                           │
│ Default terms: POSTPAID 30 days    Price adjustment: -0.5000 /L │
│ Delivery addresses:  Plant 1 – …   Plant 2 – …   [ + Add ]      │
│ Tabs:  Orders | Payments (M3) | Statement (M3)                  │
└─────────────────────────────────────────────────────────────────┘
```

## S7 Orders list

```
┌ Orders ───────────────────────────────────────── [ + New order ] ┐
│ Stage [For Delivery Schedule ▾]  Customer [     ]  Date [ … ]    │
│ Order no        Customer          Litres  Req. date  Stage   Bal.│
│ SO-261126-0003  Acme Construction  5,000  27 Nov  Scheduled 312k │
│ SO-261126-0002  Bayview Farms      2,000  26 Nov  Unscheduled 0  │
└──────────────────────────────────────────────────────────────────┘
```
Stage filter uses the business names from `01-workflow.md` §1.

## S8 New order

```
┌ New order ──────────────────────────────────────────────────────┐
│ Customer      [ Acme Construction        ▾ ]  [ + New customer ] │
│ Delivery to   [ Plant 2 – Km 14, …       ▾ ]  [ + Add address ]  │
│ Quantity (L)  [ 5000 ]                Available now: 35,500 L ✓  │
│ Delivery date [ 27/11/2026 ]                                     │
│ Payment terms [ POSTPAID ▾ ] days [ 30 ]   Method [ Cheque ▾ ]   │
│ Invoice requested [✓]                                            │
│ Notes [                                                   ]      │
│ ─────────────────────────────────────────────────────────────    │
│ Base price now     62.5000                                       │
│ Customer adj.      -0.5000                                       │
│ Unit price         62.0000 /L     Total   310,000.00             │
│                                                                  │
│ [ Save as New ]                         [ Save and Confirm ]     │
└──────────────────────────────────────────────────────────────────┘
```
"Save and Confirm" is disabled with a reason if no base price has been set yet. If Sales may not confirm alone (beyond the oversell tolerance, or beyond the old-price litres while a price review is open — D32, D33), the button becomes **"Submit for approval"** and the reason is shown in words (no cost figures).

Next to **Available now**, Sales sees the limit before pressing anything (D50): "Confirm without approval: up to {n} L" (from `GET /stock` `confirmableLitres`), followed by "— fuel received, new price not set yet" while a price review is open. A ✓ while the quantity fits; when it does not, the line turns amber and adds "This order is {x} L over, so it goes to Management for approval." Editing a confirmed order upward compares the increase, not the whole quantity; when over: "This change is {x} L over, so ask Management to make this change." Management sees "Old-price litres left: {n} L" (from `GET /prices/review`) while a review is open, as information only.

## S9 Order detail

```
┌ SO-261126-0003 · Acme Construction ── CONFIRMED · SCHEDULED · PARTIAL ┐
│ 5,000 L @ 62.0000 = 310,000.00     Paid 100,000.00   Balance 210,000  │
│ Terms POSTPAID 30   Due 12/27/2026                                     │
│ Deliver to Plant 2 · Requested 27 Nov · Scheduled 27 Nov               │
│ Truck ABC-1234 · Driver P. Santos                                      │
│ Invoice: requested · No. [ 004512 ] Date [ 27/11 ] [Save]              │
│                                                                        │
│ Payments                                                               │
│  PY-261126-0001  26 Nov  Cheque 778812  allocated 100,000.00           │
│                                                                        │
│ Timeline                                                               │
│  26 Nov 09:14  Created (NEW) by A. Lim                                 │
│  26 Nov 09:15  Confirmed @ 62.0000 by A. Lim                           │
│  26 Nov 13:40  Scheduled 27 Nov, ABC-1234 / P. Santos by R. Tan        │
│                                                                        │
│ [ Cancel order ]  [ Mark delivered ]  [ Record payment ]               │
└────────────────────────────────────────────────────────────────────────┘
```
Buttons shown per role and state. An order awaiting approval shows Management an approval panel (quantity, available, shortfall, old-price litres left, average cost, base price, adjustment, quote; optional unit price + reason; **Approve** / **Return to Sales**) and Sales a **Withdraw** button (D33).

## S10 Inventory

```
┌ Inventory ──────────────────────────────────────────────────────┐
│ On hand 48,000 L   Committed 12,500 L   Available 35,500 L      │
│ [ + Receive fuel ]   [ ± Adjust ]                               │
│                                                                 │
│ Log   Type [All ▾]  From [ ] To [ ]                             │
│ When          Type        On hand chg  Committed chg  On hand  Ref/Order/Reason      By   │
│ 26 Nov 13:02  DELIVERY     -2,000     -2,000      48,000   SO-261125-0007        R.Tan│
│ 26 Nov 09:15  COMMIT            0     +5,000      50,000   SO-261126-0003        A.Lim│
│ 26 Nov 07:30  RECEIPT     +20,000          0      50,000   DN 55120 (supplier)   K.Go │
│ 25 Nov 17:00  ADJUSTMENT     -150          0      30,000   Dip check recount     K.Go │
└─────────────────────────────────────────────────────────────────┘
```
Receive dialog: litres, reference, notes, mode (**Delivered by supplier** / **Picked up**), purchase price per litre, pickup cost per litre (only for Picked up), and a live landed-cost line (D31). Adjust dialog: new counted on-hand **or** ± litres, mandatory reason. The totals bar adds **Oversold** (litres to procure) when committed > on hand; Management also sees average cost and stock value and has **Set average cost** (value + reason). The log shows receipt cost columns to Inventory and Management.

## S11 Delivery board (M2)

```
┌ Deliveries ───────────── Date [ 27/11/2026 ] [◀ ▶]  Show unscheduled [✓] ┐
│ Order           Customer / Address           Litres  Truck       Driver      │
│ SO-261126-0003  Acme – Plant 2, Km 14         5,000  [ABC-1234▾] [P.Santos▾] [Delivered] │
│ SO-261126-0005  Bayview – Farm gate           2,000  [   —    ▾] [   —    ▾] [Save]      │
│ ⚠ SO-261126-0006 PREPAID, unpaid balance 80,000                                         │
└──────────────────────────────────────────────────────────────────────────────┘
```

## S13 Collections (M3)

```
┌ Collections ──────── Show [Due & overdue ▾]  Customer [     ] ──┐
│ Order           Customer          Terms      Due      Balance  │
│ SO-261020-0011  Acme Construction POSTPAID30 19 Nov ⚠ 95,500   │
│ SO-261126-0005  Bayview Farms     COD        27 Nov   124,000  │
│ [ Record payment for selected customer ]                       │
└────────────────────────────────────────────────────────────────┘
```

## S14 Record payment + allocate (M3)

```
┌ Record payment ─────────────────────────────────────────────────┐
│ Customer  [ Acme Construction ▾ ]      Available credit: 0.00    │
│ Amount [ 300,000.00 ]  Method [ Cheque ▾ ] No. [778812] Bank [XYZ]│
│ Received [ 26/11/2026 ]                                          │
│ ─ Allocate ─────────────────────────────  [ Auto: oldest first ] │
│ Order           Due      Balance     Apply                       │
│ SO-261020-0011  19 Nov    95,500.00  [  95,500.00 ]              │
│ SO-261126-0003  27 Dec   310,000.00  [ 204,500.00 ]              │
│ Allocated 300,000.00   Left as credit 0.00                       │
│ [ Save ]                                                         │
└──────────────────────────────────────────────────────────────────┘
```
