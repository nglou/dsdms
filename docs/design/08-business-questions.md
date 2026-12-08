# 08 — Questions for the Business

Grouped so each group can be taken to the right person in one sitting. Each question has a **default** the design uses until answered, so work is not blocked. Record answers in the **Answer** line and update the affected design file.

Status key: ☐ open · ◐ partly answered · ☑ answered

---

## Batch A — Owner / Management (needed before M1)

**Q-01 ☑ Currency and number formats.**
Which currency and symbol? Is the base price quoted per litre? How many decimals do they quote prices to?
*Default:* local currency, 2 decimals for money, 4 for price per litre, whole litres.
*Affects:* data model precision, all screens.
Answer: Time zone = **Philippines, `Asia/Manila` (UTC+8, no daylight saving)**, set by the user on 2026-11-26 (D20). Currency = **Philippine peso (PHP, ₱)**; base price quoted **per litre**; **2 decimals for money, 4 for price per litre, whole litres** (user, 2026-11-29, D28).

**Q-02 ☑ Changing today's base price after orders are confirmed.**
Can the owner change today's price mid-day (e.g. supplier price change)? If so, do already-confirmed orders keep their price?
*Default:* allowed and logged; confirmed orders keep their locked price.
Answer: **Default accepted** (user, 2026-11-29, D29): mid-day changes allowed and logged; confirmed orders keep their locked price.

**Q-03 ☐ Orders left in New at end of day.**
What happens to orders entered but not confirmed by close of business? Cancel automatically, keep them, or re-price next day?
*Default:* stay NEW; if confirmed later, priced at the base price in force at confirmation (D34).
Answer: Left open by the user on 2026-11-29; M1 builds to the default.

**Q-07 ☑ Who sets a customer's price adjustment?**
Can Sales set or change it, or only Management?
*Default:* Management only; new customers start at 0.
Answer: **Management only**; new customers start at 0 (user, 2026-11-29, D29).

**Q-08 ☑ Form of preferential pricing.**
Is it always base ± a fixed amount per litre? Any customers on a percentage, a fixed contract price, or volume-based discounts?
*Default:* fixed amount per litre only.
Answer: **Default accepted** (user, 2026-11-29, D29): a fixed signed amount per litre only; no percentage, contract or volume pricing.

**Q-13 ☐ Dashboard contents (for M4).**
What does the owner want to see every morning besides the price? (sales volume, stock, receivables ageing, top customers, …)
*Default:* decided in M4.
Answer:

## Batch B — Payments team / Accounting (needed before M3)

**Q-04 ☐ When does a cheque count as paid?**
On receipt, or when it clears? How are post-dated cheques handled?
*Default:* counts on receipt; bounced cheques are voided, re-opening the balance. Post-dated cheques recorded with cheque date, counted on receipt.
Answer:

**Q-06 ☐ Cancelled orders that were already (partly) paid.**
Refund the customer, or keep it as credit for future orders?
*Default:* becomes customer credit; if cash is handed back, Payments records a refund against the customer's credit.
Answer:

**Q-09 ☐ Credit limits for postpaid customers.**
Should the system block or warn when a customer's unpaid balance exceeds a limit, or when they have overdue orders?
*Default:* no limits, overdue shown as a warning on the order screen.
Answer:

**Q-10 ☐ Approvals for sensitive actions.**
Do voiding a payment or adjusting stock need a second person's approval?
*Default:* no approval; reason required, logged, shown on management dashboard.
Answer:

## Batch C — Delivery and Inventory teams (needed before M1/M2)

**Q-05 ☐ Prepaid orders not fully paid on delivery day.**
Should delivery be blocked, or just warned?
*Default:* warning only.
Answer:

**Q-11 ☑ What to record when fuel is received.**
Just litres and a delivery note number, or also supplier and cost per litre?
*Default:* litres, reference, notes.
Answer: **Default accepted** (user, 2026-11-29, D30): litres and a reference (e.g. the supplier's delivery note number), plus optional free-text notes. No supplier or cost per litre.
**Revised 2026-11-30 (owner, via the user; D31):** receipts also record whether the supplier delivered or the owner picked the fuel up, the purchase price per litre and, for pickups, a pickup cost per litre (₱1–2 typically); the system keeps a weighted average cost. Still no supplier record.

**Q-19 ☐ Pickup cost: always known per litre at receipt?**
Is the pickup cost always known as an amount per litre when the fuel is received, or sometimes only later, as a trip total?
*Default:* per litre, entered with the receipt; a wrong figure is repaired by Management with Set average cost.
Answer:

**Q-20 ☐ May Inventory see the average cost?**
Inventory enters purchase prices. Should they also see the average cost and stock value, or only Management?
*Default:* Management only.
Answer:

## Batch D — IT / setup (Q-14, Q-17 before M0 release; Q-12 before M1; Q-16 any time)

**Q-12 ☐ Bringing data over from Excel.**
Import existing customers (and delivery addresses)? Open orders and unpaid balances at go-live?
*Default:* customer import via CSV in M1; opening balances in M3 if needed.
Answer: Left open by the user on 2026-11-29, who noted the import **may turn out unnecessary**. M1 keeps the customer CSV import as a separate, last task that can be dropped without touching the rest. **2026-12-01 (D37):** the import moved out of M1 to "Deferred / on demand" (07-milestones); if the answer is yes, it comes with M3's go-live data import or as a small standalone release before go-live.

**Q-14 ◐ Where will it run?** (location and remote access answered; OS open)
Office server, cloud VM, or other? Access from outside the office needed? Who provides the HTTPS certificate / domain?
*Default:* single server with Docker in the office, accessed over LAN.
Answer: **Office server machine** (user, 2026-11-26, D21). OS **not yet decided: Linux or Windows**; the app must install on either. **Outside access via a VPN (Tailscale or similar)**, mainly the Management user; nothing exposed to the internet. Still open: the OS, see Q-17. Certificate: self-signed by default; a Tailscale certificate (`tailscale cert`) can be dropped into `./certs` if wanted.

**Q-17 ☐ If the server is Windows: which edition, and Docker Desktop licence.**
Docker Desktop (needed to run the Linux containers on Windows) supports Windows 10/11 Pro/Enterprise but not Windows Server, and needs a paid subscription for companies with more than 250 employees or more than USD 10M yearly revenue. It also has to be set to start when the machine boots, without anyone logging in.
*Default:* Linux (e.g. Ubuntu LTS) with Docker Engine, which is free and starts at boot. If Windows: Windows 11 Pro + Docker Desktop (WSL 2), licence checked by the business, set to start on boot.
*Affects:* install guide, licensing cost; not the application.
Answer:

**Q-15 ☑ Backups.**
Where should database backups go, how often, and how long kept?
*Default:* nightly dump to a mounted folder, keep 30 days; business copies it off-site.
Answer: **Default accepted** (user, 2026-11-26, D22): nightly dump at 01:00 (`Asia/Manila`) to `./backups` on the server, kept 30 days; the business copies that folder off-site. Plus a manual dump before every upgrade.

**Q-16 ☐ Will separate stock per depot be needed later?**
v1 is decided as one stock pool (D5). Do they expect to need per-depot stock in future, and roughly when?
*Default:* one pool; data-model path to add depots exists (03-data-model §9).
Answer:

**Q-18 ☐ Login lockout and rate limiting.**
Should repeated wrong passwords lock an account (or slow logins down)? A lockout stops guessing but lets anyone lock a colleague out, and the manager would have to unlock.
*Default:* no lockout; every failed login is logged at WARN with the username and the remote address (never the password), so a manager or IT can look at the log.
Answer:
