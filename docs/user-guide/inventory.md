# Inventory

You record the fuel that arrives and correct the stock when the tank does not match the system. You see litres and the purchase prices you enter, but not the average cost or the value of the stock.

## What the numbers mean

Open **Inventory**. At the top:

- **On hand**: litres in the tank according to the system.
- **Committed**: litres promised to confirmed orders that are not yet delivered.
- **Available**: on hand minus committed. This is what Sales can sell.

Below, the **Log** lists every movement (receipts, deliveries, adjustments, orders confirmed or cancelled). Filter it by **Type** and by date (**From**, **To**).

## Receive fuel

Press **Receive fuel** when a delivery arrives.

1. Choose how it arrived: **Delivered by supplier**, or **Picked up** (you collected it with your own transport).
2. Enter **Litres** (whole litres).
3. Enter the **Reference (delivery note)**.
4. Enter the **Purchase price per litre (₱)** as on the supplier's document.
5. For **Picked up** fuel, also enter the **Pickup cost per litre (₱)**: what your own trip cost per litre. The screen shows the **Landed cost** (purchase plus pickup).
6. Add **Notes (optional)** if useful, then press **Save**.

Receiving fuel tells Management that the base price needs a review; you do not have to do anything about that. A receipt cannot be edited afterwards. If you entered a wrong price, tell Management; they correct the average cost.

## Recount or adjust

When the physical count differs from **On hand**, press **Adjust**. Choose:

- **Counted on hand**: enter what you measured; the system works out the difference.
- **Change by (±)**: enter a plus or minus number of litres.

A **Reason** is required (for example "Dipstick count" or "Spillage"). Adjustments are logged and shown to Management on their dashboard, so use them only for real differences. An adjustment does not change the average cost.

## Oversold and Recount needed

Two warnings can appear under the totals.

- **Oversold** (with a number of litres): confirmed orders add up to more than is in the tank. The number is the litres you need to buy to cover them. It is not a counting mistake: Management allowed or approved those orders. Receive the fuel when it arrives and the warning goes away.
- **Recount needed**: the system shows **On hand** below zero. That cannot be true, so something is wrong: a delivery was recorded before its receipt, or a receipt was missed. Check the log, record the missing receipt, or count the tank and use **Adjust**.

Deliveries are always recorded, even when they take the stock below zero, because the fuel has physically left.
