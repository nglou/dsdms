# Management

You set the selling price, decide the orders Sales may not confirm alone, look after the cost of the fuel and manage users. You see everything the other roles see, and you can do what they do.

## The base price

Open **Prices** (the screen is titled **Base price and cost**). The big figure is the price per litre in force now, with the time it started and who set it.

**A price stays in force until you change it.** There is no daily entry: you set a price when it should change, for example after fuel arrives, and it applies until the next change.

- **Change price**: enter the **Price per litre (₱)**, choose **Effective now** or **From a date and time** (Manila time), add **Notes (optional)** and **Save**.
- A change scheduled ahead appears as **Next** with the chip **Scheduled**. Only scheduled changes can be edited (**Edit**) or removed (**Delete**). To correct a price already in force, make a new change effective now; the old one stays in the history.
- Under **Changes**, filter the history by **From** and **To** and press **Apply**.

Before the first change there is no base price, and nobody can confirm an order.

Orders are priced when they are confirmed and keep that price. A new price affects only orders confirmed after it.

## The price review after each receipt

Every time Inventory records a receipt, a banner appears on your **Dashboard** and on the **Prices** screen: "Fuel received ... Review the base price." It shows the average cost now and what it was before. The hint says: until you review the price, Sales can sell only the litres that were in stock before the delivery at the current price.

If more receipts come in before you review, they are added to the same review. The banner then says how many receipts came in since it opened and names the latest one. The average cost includes all of them.

Close the review in one of two ways:

- **Change price** with **Effective now**, to a new price or the same price again.
- Press **Keep current price** if the price should not change.

Scheduling a price for later does not close the review. A review stays open overnight until you act.

The screen also shows **Average cost**, **Base price** and **Margin per litre** (price minus average cost). The average cost is the weighted average of what your stock cost: each receipt blends in at its landed cost (purchase price, plus pickup cost for picked-up fuel); deliveries and recounts leave it unchanged. If stock was empty or below zero when fuel arrived, the average restarts at the new receipt's cost.

## Old-price litres

While a price review is open, the panel (and the New/Edit order form, under the quantity) shows **Old-price litres left**: the litres that were free to sell just before the first receipt of the review. Sales may confirm at the current price only up to this figure; beyond it, their orders come to you. Each confirmation uses some of it, and a cancellation gives it back.

## Oversell tolerance

**Oversell tolerance (litres)** on the **Prices** screen is how far confirmed orders may exceed the fuel on hand, in total across all orders, before Sales must ask you. It starts at 0. Set a figure and press **Save**. Orders beyond the tolerance (or beyond the old-price litres) show as **Awaiting approval**. The litres sold beyond stock appear as **Oversold** on **Inventory** and on your **Dashboard**: they are the litres to buy.

## Approve or return orders

Your **Dashboard** shows "N orders awaiting approval"; select it to open the list. Open an order. The **Approval** panel shows the quantity, **Available**, the **Shortfall**, **Old-price litres left**, **Average cost**, **Base price**, **Adjustment**, **Quoted unit price** and **Margin per litre**, and the order lists why approval was needed.

- **Approve** confirms the order at the quoted price. To sell at a different price, enter **Set unit price (optional)** and a **Reason for this price** (required with your own price). The order then shows **Price set by Management** and the reason.
- **Return to Sales** sends it back to **New** with a reason that Sales can read.

You can also confirm a **New** order yourself: open it and press **Confirm**; the same panel appears, with the same optional price. You are never held back by the tolerance or the old-price litres. A base price must still exist.

## Set average cost

On **Inventory**, **Set average cost** sets the average directly: enter the **Average cost per litre (₱)** and a **Reason**. Use it at go-live, or to correct a wrong receipt price. It is logged, and the **Cost history** on the **Prices** screen lists it. The average cost and the stock value are shown to Management only.

**Check against log** on **Inventory** recomputes the stock from the movement log and tells you whether it matches.

## Undo delivered

If a delivery was recorded by mistake, open the order and press **Undo delivered**; a reason is required. The litres go back into stock and the order returns to confirmed, not yet delivered. Cancelled is final and cannot be undone.

## Customer price adjustment

On a customer's page, **Change adjustment** sets the discount (negative) or surcharge (positive) per litre, for example -0.50. It applies to orders quoted after the change. New customers start at 0.

## Users

**Users** lists the accounts. **New user** takes a **Username**, **Full name**, an **Initial password** and the roles (**SALES**, **DELIVERY**, **PAYMENTS**, **INVENTORY**, **MANAGEMENT**); the person must change the password at first sign-in. You can change roles, deactivate a user, or press **Reset password**. Role changes, deactivation and resets sign that person out. The system always keeps at least one active Management user.

## Audit log

**Audit log** shows who changed what and when. Filter by **Entity type**, **Entity id** and dates; open a row to see the values before and after. Stock changes, receipts and cost resets are in the **Inventory** log, not here.
