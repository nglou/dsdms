# DSDMS user guide

Short pages, one per role. Each is written to be printed. The words in **bold** are the labels you see on the screen.

| If you are... | Read | What it covers |
|---|---|---|
| Sales | [sales.md](sales.md) | Customers, taking an order, the price you are quoted, **Save and Confirm** or **Submit for approval**, changing or cancelling an order, the invoice number |
| Inventory | [inventory.md](inventory.md) | **Receive fuel**, **Adjust** (recounts and corrections), what "Oversold" and "Recount needed" mean |
| Management | [management.md](management.md) | The base price and the price review, the oversell tolerance, approving or returning orders, **Set average cost**, **Undo delivered**, users, the audit log. Management can also do everything the other roles do |
| Delivery | [delivery.md](delivery.md) | **Mark delivered** and the stock warning |

A person can hold several roles; read the page for each one.

This is version 0.2.0 (orders, prices and stock). Delivery scheduling with trucks and drivers, payments and receivables come in later versions; until then, delivery is recorded with **Mark delivered** and payments stay in your current records.

## Going live

Do these once, in this order, on the day you start using DSDMS for real orders. Management and Inventory do steps 1 to 3 together; Sales can start entering orders after step 3.

1. **Count the opening stock.** Measure what is in the tank. Inventory opens **Inventory**, presses **Adjust**, chooses **Counted on hand**, enters the litres and writes a reason such as "Opening count".
2. **Set the average cost.** Management opens **Inventory**, presses **Set average cost**, enters what a litre of this stock cost you (your own figure from the Excel sheet) and a reason such as "Go-live". Do this after the count: the average cost is the cost of the stock you counted.
3. **Set the base price.** Management opens **Prices** (the screen is titled **Base price and cost**), presses **Change price** and chooses **Effective now**. Until a base price exists nobody can confirm an order.
4. **Record receipts from then on.** Each time fuel arrives, Inventory presses **Receive fuel** with the price on the supplier's document. Do not enter again the fuel you counted in step 1.

Then compare the screens with your Excel sheet for a week: stock on hand, the average cost and order totals should agree. Tell the project owner about any difference.

## Good to know

- Money is in pesos (₱). Prices are per litre with 4 decimals, totals have 2. Quantities are whole litres.
- Dates and times are Philippine time (Manila). Dates are shown and typed as MM/DD/YYYY (for example 12/21/2026) and times as hh:mm AM/PM (for example 12/21/2026 02:05 PM). Every date field has a calendar button, and works the same on every PC. If a typed date cannot be read, the field says "Enter the date as MM/DD/YYYY."
- A hint line under a screen's title explains behaviour that is not obvious. If a hint and this guide ever differ, follow the screen and tell the project owner.
- After an upgrade you normally stay signed in. If a page looks stuck or shows an error, reload it (F5); if that does not help, sign out and sign in again.
