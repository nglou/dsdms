# 02 — Roles and Permissions

A user can hold several roles. Permissions are the union of their roles. **Management** can do everything, including user administration.

| Action | Sales | Delivery | Payments | Inventory | Management |
|--------|:-----:|:--------:|:--------:|:---------:|:----------:|
| View dashboard | ✓ (limited) | ✓ (limited) | ✓ (limited) | ✓ (limited) | ✓ |
| Set / edit base price | | | | | ✓ |
| View base price | ✓ | ✓ | ✓ | ✓ | ✓ |
| View / create / edit customers | ✓ | view | view | | ✓ |
| Set customer price adjustment | | | | | ✓ |
| Create / edit NEW orders | ✓ | | | | ✓ |
| Confirm order (Sales within the selling limits, D32/D33) | ✓ | | | | ✓ |
| Submit / withdraw an order for approval | ✓ | | | | ✓ |
| Approve or return orders awaiting approval; set an order's unit price | | | | | ✓ |
| Cancel order | ✓ | | | | ✓ |
| View orders | ✓ | ✓ | ✓ | ✓ | ✓ |
| Schedule / assign truck & driver | | ✓ | | | ✓ |
| Mark delivered | | ✓ | | | ✓ |
| Undo delivered | | | | | ✓ |
| Edit confirmed (undelivered) order | ✓ | | | | ✓ |
| Record refund from customer credit | | | ✓ | | ✓ |
| Bulk "paid before go-live" (M3 cutover) | | | ✓ | | ✓ |
| Record invoice number | ✓ | | ✓ | | ✓ |
| Record / allocate / void payment | | | ✓ | | ✓ |
| View stock | ✓ | ✓ | ✓ | ✓ | ✓ |
| Record fuel receipt (incl. purchase price, pickup cost) / adjustment | | | | ✓ | ✓ |
| See receipt prices in the stock log | | | | ✓ | ✓ |
| See average cost, stock value, margin; set average cost | | | | | ✓ |
| Price review (banner, keep current price); set oversell tolerance | | | | | ✓ |
| Manage trucks & drivers | | ✓ | | | ✓ |
| Manage users | | | | | ✓ |
| View audit log | | | | | ✓ |

"Limited" dashboard: each role sees the tiles relevant to it (see `04-screens.md`).

Voiding a payment and adjusting stock are sensitive: both require a reason, are logged, and are shown on the management dashboard. **[Q-10]** whether they also need a second person's approval. Default: no approval.

Enforcement: on the API (Spring Security method checks); the UI hides what a role can't do, but the API is the authority.
