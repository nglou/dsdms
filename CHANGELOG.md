# Changelog

## Unreleased

## 0.2.1 (2026-12-21)

Image file for the office server: `dsdms-0.2.1.tar` (both images, `dsdms-backend:0.2.1` and `dsdms-frontend:0.2.1`); load it with `docker load -i dsdms-0.2.1.tar`.

Fixes from the customer trial of 0.2.0.

Changed:

- One date format on every screen: MM/DD/YYYY, and MM/DD/YYYY hh:mm AM/PM with a time, in Manila time. Date fields are datepickers with a calendar button that show and accept MM/DD/YYYY the same way on every PC (D49).
- The order form shows how many litres can be confirmed without approval, and why when it is lower (fuel received, new price not set yet), and by how many litres an order is over before it goes to Management; Management sees the old-price litres left there while a price review is open (D50).

Fixed:

- On the order form, a long error under Quantity overlapped the line below. Long field errors (the date fields on the lists, the price dialog, the oversell tolerance) now push the content down. On a phone, the order form no longer leaves a large gap under Customer and Delivery to.
- In Microsoft Edge, password fields with the show/hide button (New user, Reset password, Change password) also showed Edge's own reveal eye, so two eyes appeared; Edge's is now hidden there (the login page keeps it).

Upgrade notes:

- Upgrading from: 0.2.0. Database migrations in this release: none (front-end changes only; the backend image only changes its version).
- Steps: follow the Upgrade section of `deploy/README.md` (dump `pre-upgrade-0.2.1.dump`, set `DSDMS_VERSION=0.2.1`, `docker load -i dsdms-0.2.1.tar`, `docker compose up -d`, smoke test). Tabs left open reload themselves.
- Changes to `.env`: only `DSDMS_VERSION`.
- Rollback: set `DSDMS_VERSION=0.2.0` and `docker compose up -d`; no data change to undo, so the dump is a precaution.
- If users see errors after the upgrade: `TRUNCATE spring_session CASCADE` in the database (command in `deploy/README.md`); this signs everyone out.

## 0.2.0 (2026-12-08)

Image file for the office server: `dsdms-0.2.0.tar` (both images, `dsdms-backend:0.2.0` and `dsdms-frontend:0.2.0`); load it with `docker load -i dsdms-0.2.0.tar`.

Orders, prices and stock (M1):

- Base price as a timeline of changes (effective now or scheduled ahead; no daily entry), with the margin against the average cost.
- Customers with delivery addresses, payment terms and a per-litre price adjustment (set by Management); customer codes are generated.
- Fuel stock: receipts (delivered or picked up, purchase price and pickup cost), recounts and adjustments, the movement log, and a weighted average cost with Set average cost for go-live and corrections. Average cost, stock value and margin are visible to Management only.
- Price review after each receipt (banner, Keep current price, old-price litres) and an oversell tolerance set by Management.
- Orders: create, edit, confirm with the price locked, cancel, invoice number, Submit for approval when Sales is beyond the selling limits, Management approval with an optional own unit price, return and withdraw, Mark delivered, Undo delivered, order timeline.
- Dashboard with price, cost, stock, approvals and alerts; audit log viewer; user guide per role in `docs/user-guide/`.
- Playwright end-to-end flows for login, users, stale tab, a day's order and oversell approval.
- Fonts and icons are bundled (no requests to other hosts); tabs left open across an upgrade reload themselves.

Fixed after the final review:

- Cost text no longer leaks through the stock log: a cost reset's reason is shown to Management only and receipt notes to Inventory and Management.
- Confirm, submit for approval and approve refuse an inactive customer, and a unit price of 0 or less; base price and customer adjustment are capped at 9,999.9999. Confirm now reads the price under the review lock.
- The order screen no longer sends Inventory users to the dashboard from the customer name; the Playwright default target is the dev server, not the office server.

Changed after the first browser test:

- The price review banner shows how many receipts came in since the review opened and the latest one, not only the first.
- Password fields (Change password, New user, Reset password) have a show/hide button; the login page does not.
- Long hints no longer overlap the field or error line below them (New user, Reset password, Change password, price adjustment).
- On a phone the top bar folds the user name, Change password and Log out into an account menu; on a tablet a long name is shortened with "…".
- The stock log columns "On hand Δ" and "Committed Δ" are now "On hand change" and "Committed change".
- The dashboard banner button ("Review price", "Set the price") keeps its label on one line; on a narrow screen it moves below the text.

Not in this version: customer CSV import (moved out of M1, D37), delivery scheduling with trucks and drivers (M2), payments and receivables (M3).

Upgrade notes:

- Upgrading from: 0.1.0. Database migrations in this release: V2 base price, V3 customer, V4 stock, V5 price review and settings, V6 sales order. They run automatically when the backend starts; existing users, roles, audit and session rows are kept.
- Steps: take a dump first (`pre-upgrade-0.2.0.dump`), then follow the Upgrade section of `deploy/README.md` (set `DSDMS_VERSION=0.2.0`, `docker load -i dsdms-0.2.0.tar`, `docker compose up -d`, smoke test).
- Changes to `.env`: none.
- At go-live, in this order: count the opening stock (Inventory, Adjust, Counted on hand), then Set average cost, then set the base price, then record receipts as fuel arrives (see `docs/user-guide/README.md`).
- Rollback: restore `pre-upgrade-0.2.0.dump` and set `DSDMS_VERSION=0.1.0` (see `deploy/README.md`). Do this before real orders are entered; after that, a rollback loses them.

## 0.1.0 (2026-11-28)

Image file for the office server: `dsdms-0.1.0.tar` (both images, `dsdms-backend:0.1.0` and `dsdms-frontend:0.1.0`); load it with `docker load -i dsdms-0.1.0.tar`.

- Foundation (M0): login and logout, change password, first-start admin bootstrap, user and role management, audit log plumbing, app shell with role-based menu and version footer.
- Docker install: Compose stack (database, backend, frontend with TLS), nightly backup (on by default through `COMPOSE_PROFILES=backup` in `.env`), smoke tests for bash and PowerShell.
- Upgrade path proven: a new migration applied on top of existing data keeps users, roles, audit and session rows.
- Changing your own password signs out your other sessions; a user who must change their password can sign out from that page.

## Upgrade notes template (copy for each release)

- Upgrading from: <previous version>. Database migrations in this release: <list>.
- Steps: follow the Upgrade section of `deploy/README.md` (dump, set `DSDMS_VERSION`, `docker load -i dsdms-<version>.tar`, `docker compose up -d`, smoke test).
- Changes to `.env`: <none, or what to add or change>.
- Rollback: restore `pre-upgrade-<version>.dump` and set the previous `DSDMS_VERSION` (see `deploy/README.md`).
- If users see errors after the upgrade: `TRUNCATE spring_session CASCADE` in the database (command in `deploy/README.md`); this signs everyone out.
