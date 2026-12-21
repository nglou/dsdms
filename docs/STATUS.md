# DSDMS — Project Status

_Last updated: 2026-12-21_

## Where things stand

| Phase | State | Location |
|---|---|---|
| Design (all milestones) | ✅ Approved 2026-11-26 | `docs/design/` (start at `docs/design/README.md`) |
| Business questions | ⏳ 20 total; Q-01, Q-02, Q-07, Q-08, Q-11 (revised 2026-11-30), Q-15 answered; Q-14 partly answered; rest open (new: Q-19 pickup cost, Q-20 who sees average cost) | `docs/design/08-business-questions.md` |
| M0 Foundation plan | ✅ Choices confirmed 2026-11-26 | `docs/superpowers/plans/2026-11-26-m0-foundation.md` |
| M0 build | ✅ **Released `v0.1.0`** (2026-11-28): browser-checked by the user, squash-merged into `main`, tag `v0.1.0` on that commit | `main` — see "M0 build progress" below |
| Fuel cost / oversell design | ✅ Approved by the user 2026-11-30 (D31–D33: weighted average cost, price review, oversell tolerance + Management approval); same day D34 (base price as a timeline of changes, no daily price) and D35 (per-role user guide + screen hints) | `docs/superpowers/specs/2026-11-30-fuel-cost-and-oversell-design.md` |
| M1 plan | ✅ Approved 2026-11-29; **revised 2026-11-30** for D31–D35 (now 19 tasks; Task 18 CSV import moved out of M1 on 2026-12-01, D37); revision approved by the user 2026-11-30 with D36 (`GET /prices/scheduled`) added | `docs/superpowers/plans/2026-11-29-m1-orders-price-inventory.md` |
| M1 build | ✅ **Released `v0.2.0`** (2026-12-08): squash-merged into `main`, tag `v0.2.0` on that commit, image file `dsdms-0.2.0.tar`. Released before the one-week Excel parallel run (D48): the user demos it to the customer, who tries it and reports findings; fixes ship as `0.2.x` patch releases. History before the release: **Task 19 done and reviewed** (2026-12-02); **Opus final whole-branch review done** (2026-12-02): 0 Critical, 1 Important (cost text in stock movements), 4 Minor, all fixed in one wave (`17f8bb6..96da1bf`: cost text blanked by role, price read after locks, price caps ±9,999.9999 and unit price > 0, inactive customer refused on confirm/submit/approve, Playwright default URL = dev server, initial-bundle warning 600 kB = D47) and confirmed by a scoped re-review. Then a `/simplify` cleanup (2026-12-02/03, `903dc8a..58a763c`, refactor only: shared helpers for paging, LIKE, versions, roles, errors, formatting, validators, dialog styles, test fixtures; net −212 lines) checked by a review, Playwright 5/5 + smoke on a fresh 0.2.0 stack and dialog screenshots; its fixes: the optional own price on the approval panel no longer turns red, the panel's hints no longer overlap its buttons (not yet re-checked in a browser), Receive fuel says "Enter the litres.". Then a bug from the user's first browser test (2026-12-07, `556ca9c..6db68d4`): with several receipts in one open price review, the banner named only the first; it now shows the receipt count and the latest receipt (spec 4.4), reviewed. Same day, two more from that test (`4cb6ebe..a2b9ff3`, reviewed, screenshots checked at 1100 and 340 px): the long password hints in the New user / Reset password dialogs and on Change password no longer overlap the next field (dynamic subscript), and a shared show/hide password toggle (`app-password-toggle`) sits on every password field there (not on the login page, user's choice). Then (`919863d..`, reviewed, screenshots at 320/340/600/768/1100 px): the customer adjustment hint no longer overlaps the error line, and on phone widths (< 600 px) the top bar folds the user name, Change password and Log out into an account menu (name as a header); at tablet widths a long name is cut with an ellipsis. The stock log headers "On hand Δ" / "Committed Δ" became "On hand change" / "Committed change" (`d27c9ec`; the user mistook Δ for a sort arrow). The dashboard banner button no longer wraps its label when the banner text is long (flex-shrink 0, wraps below the text on narrow screens; screenshots at 380/768/1100 px). All browser-check changes are listed in CHANGELOG 0.2.0 under "Changed after the first browser test". Backend 259 tests (13 unit + 246 IT), Vitest 278, no budget warning. The user's browser check ended 2026-12-08 with the release. Tasks 1–17 and 19 built; Task 18 (customer CSV import) moved out of M1 (D37). The two app bugs found by Task 19's end-to-end run are fixed (see "Task 19 findings"). | `main` (tag `v0.2.0`); branch `m1-orders` kept on `origin` for its history — see "M1 build progress" below |
| Patch 0.2.1 | ✅ **Released `v0.2.1`** (2026-12-21): trial fixes D49 (dates MM/DD/YYYY), D50 (confirm-without-approval limit on the order form), field-error layout, Edge password eye; front end only | `main` (tag `v0.2.1`); branch `fix/0.2.1` kept on `origin` |
| M2–M4 plans | ⛔ Not written | written one milestone at a time, after the previous one is built |
| Code / git repo | ✅ `main` = approved docs + M0 as one squashed commit (tag `v0.1.0`) + M1 as one squashed commit (tag `v0.2.0`) + patch 0.2.1 as one squashed commit (tag `v0.2.1`); branch `m0-foundation` kept for its 43-commit history (the commit hashes in this file refer to it, and to `m1-orders` for M1); both on GitHub `nglou/dsdms` (private, SSH alias `github-personal`) | — |

## M1 build progress

Executed subagent-driven (skill `superpowers:subagent-driven-development`), same model split as M0 (CLAUDE.md):
Sonnet implementers and per-task reviewers, Opus final whole-branch review. **The branch `m1-orders` is pushed to
`origin` after every task that passes its review** (user, 2026-11-29); release still squash-merges to `main` and tags
`v0.2.0` after the final review and the user's browser check.

The SDD ledger (task-by-task record, rulings, parked minor findings, local dev credentials) is
`.superpowers/sdd/2026-11-29-m1-orders-price-inventory/progress.md` (git-ignored, local only). To resume: read it,
then dispatch the next task it names (now Task 19).

| # | Task | State | Commits |
|---|---|---|---|
| 1 | Bundle fonts and icons; reload old tabs after an upgrade | ✅ reviewed | `644d682..4022dab` |
| 2 | Playwright end-to-end flows (D26) | ✅ reviewed | `4022dab..d8cae6c` |
| 3 | Base price timeline backend (D34, D36) | ✅ reviewed | `9e6fdff..fdbbb66` |
| 4 | Base price screen (S4), shared formatting, screen hints | ✅ reviewed | `0b179ed..35ed873` |
| 5 | Customers backend (S5/S6 API) | ✅ reviewed | `1e49147..5155cf5` |
| 6 | Customers front end (S5/S6) | ✅ reviewed | `c8e4eb3..a7e3de4` |
| 7 | Stock backend with weighted average cost (S10 API) | ✅ reviewed | `e984f6c..9a79782`, fixes `2c1b59f` |
| 8 | Price review, oversell tolerance and selling limits (backend) | ✅ reviewed | `3711501..7102bfc` |
| 9 | Inventory screen (S10) | ✅ reviewed | `8e78e26..963a208`, fix `9214b8e` |
| 10 | Base price and cost screen (S4 Management additions: cost panel, price review, tolerance) | ✅ reviewed | `91e9840..a0ab211` |
| 11 | Orders backend core (create, edit NEW, confirm within selling limits, cancel, invoice, list) | ✅ reviewed | `61cb7aa..bebf464` |
| 12 | Orders backend approval (submit, approve with optional price, return, withdraw) | ✅ reviewed | `2a9db42..9e81edf`, tests `08bb905` |
| 13 | Orders backend corrections, Mark delivered, undo, history | ✅ reviewed | `f9aa47b..9a87459` |
| 14 | Orders list and New/edit order screens (S7, S8) | ✅ reviewed | `ae7f565..2ce6968`, fixes `4ec1bfe`, `7cd74b6` |
| 15 | Order detail screen (S9) with approval panel, actions and timeline | ✅ reviewed | `c3970eb..5cc680b`, fix `f35f9d9` |
| 16 | Dashboard (S3, M1 tiles) | ✅ reviewed | `75b743f..6b7585e` |
| 17 | Audit log viewer (S16, basic) | ✅ reviewed | `1642035..cb4e08e` |
| 18 | Customer CSV import | ➖ moved out of M1 (D37): "Deferred / on demand" in 07-milestones | — |
| 19 | End-to-end flows, docs, user guide, version 0.2.0 | ✅ reviewed; version 0.2.0, `orders` and `approval` e2e specs, user guide `docs/user-guide/`, 05-api / 03-data-model / decision log D38–D46, CHANGELOG 0.2.0 | `e68e833..dfbb087` + doc fix (see `git log`) |

Results after Task 19: backend `./mvnw verify` green, 252 tests (13 unit + 239 IT); front end 256 Vitest tests green, `ng build` ok, initial bundle 507.63 kB (version bump, e2e specs, and two front-end bug fixes with 3 regression specs — see "Task 19 findings"); Compose stack upgraded from `0.1.0` to `0.2.0` on a fresh volume (Flyway V2–V6 applied, the pre-existing user still logs in), smoke tests (`.sh` and `.ps1`) pass; Playwright 5/5 against a fresh 0.2.0 stack. Results after Task 17: backend 252 tests (13 unit + 239 IT; `AuditApiIT` added); front end 253 Vitest tests green, `ng build` ok, initial bundle 507.63 kB. After Task 16: backend `./mvnw verify` green, 249 tests (13 unit + 236 IT; `DashboardIT` added); front end 250 Vitest tests green, `ng build` ok, initial bundle 507.50 kB (Home page removed). After Task 15 and its fix — approval panel and Confirm dialog recover from a stale version): front end 242 Vitest tests green, `ng build` ok, initial bundle 509.48 kB. After Task 14 and its fixes — quote/stock errors shown inline and kept, Submit resets when the quantity changes): front end 198 Vitest tests green, `ng build` ok, initial bundle 508.21 kB (MatAutocomplete keeps more of `@angular/cdk/a11y` in `main`; still the warning-only budget left for the final review). After Task 13: backend `./mvnw verify` green, 224 tests (13 unit + 211 IT; `OrderCorrectionIT`, `OrderDeliveryIT` added). After Task 12: backend 13 unit + 202 IT green (`OrderApprovalIT` added, plus tests for submit/approve/cancel during an open price review). After Task 11: backend `./mvnw clean verify` green, 193 tests (13 unit + 180 IT; Task 11 added V6 `sales_order`, `OrderIT`, `OrderConcurrencyIT`, `NumberSequenceIT`). After Task 10: front end 173 Vitest tests green, `ng build` ok, initial bundle 503.76 kB. After Task 9 and its fix — cost columns in the stock log shown by role, not by page content): front end 158 Vitest tests green, `ng build` ok, initial bundle 503.75 kB (still over the 500 kB warning, left for the final review); inventory page is a lazy chunk. After Task 8: backend `./mvnw clean verify` green, 139 tests (Task 8: V5 `price_review` + `app_setting`, `PriceReviewIT`, `SettingIT`, `SellingLimitIT`). After Task 7: 114 tests (Task 7 added V4 stock tables, `StockIT`, `StockConcurrencyIT`, `WeightedAverageTest`; a fix round then capped litres at 10,000,000 per request, rejected landed cost ≥ 100,000,000 with `INVALID_RECEIPT`, and guarded non-positive litres in the internal stock operations — Task 11 (orders backend) must cap order litres in its DTO). After Task 6: front end 126 Vitest tests green, `ng build` ok but warns the initial bundle is 502.76 kB (> 500 kB warning budget, Angular's default; the user chose 2026-11-30 to leave it for the final review, which either trims `main` or raises the warning to ~600 kB); backend `./mvnw clean verify` green (90 tests; run `clean` once — stale `target` keeps the old V2 probe). Before Task 3: front end 71 Vitest tests green, `ng build` ok, no external font/icon requests; Playwright 3/3 green
against the dev server (`E2E_BASE_URL=http://localhost:4200`). Backend untouched so far (M0's 76 tests).

### Task 19 findings (fixed in Task 19)

The new e2e flows found two real app bugs, both fixed in `fix(ui): order detail with no delivery status; reason dialog submits`:

1. Order detail broke for orders not yet confirmed: the API sends `deliveryStatus: null` and `humanize()` threw. The field is
   now typed `DeliveryStatus | null` and the status line shows a dash.
2. The reason dialog (Cancel order, Return to Sales, Undo delivered) never submitted in a real browser: `<form (ngSubmit)>`
   needs `FormsModule`. Added.

Regression specs: `order-detail.page.spec.ts` (null delivery status on NEW and AWAITING_APPROVAL) and
`reason-dialog.component.spec.ts` (form submit closes with the trimmed reason). Lesson: unit-test fixtures that never use
the API's null values, and tests that call `submit()` instead of submitting the form, hide this kind of bug; the e2e flows
caught both.

Parked minor findings for the final review: `chunk-reload.ts` doesn't guard against blocked `sessionStorage`;
e2e "new user appears" assumes the user is on the first page of 50 (test users accumulate — search instead; did not break the Task 19 run); no
assertion that a chunk was actually 404'd in the stale-tab flow; `roles` typed `string[]` in `e2e/support.ts`;
`e2e/` is not type-checked.

Local dev state (2026-11-30: Docker Desktop was started for Tasks 3–6 and left running; `dsdms-db` still stopped, Testcontainers needs no dev DB) (2026-11-29): Docker container `dsdms-db` (volume `dsdms-dev-pgdata`) exists, **stopped**; start it
with `docker start dsdms-db`. Its bootstrap `admin` password was changed for the e2e runs (value in the SDD ledger,
not in git); it holds a few `e2e-*` test users. Docker Desktop was not running at session start; start it before
backend tests or the dev stack.

## M0 build progress

Executed subagent-driven (skill `superpowers:subagent-driven-development`): one implementer + one task reviewer per
task, then a final whole-branch review. **Models (user's choice): Sonnet for implementers and task reviewers; Opus
for the final whole-branch review.**

| # | Task | State | Commits |
|---|---|---|---|
| 1 | Repository and backend skeleton | ✅ reviewed | `22e9f47..bc3e1be` |
| 2 | Baseline schema (V1) | ✅ reviewed | `bc3e1be..e264ab5` |
| 3 | Errors, business clock, audit service | ✅ reviewed | `e264ab5..6aeded1` |
| 4 | User domain and admin bootstrap | ✅ reviewed | `6aeded1..6aee488` |
| 5 | Authentication (login, sessions, CSRF, change password) | ✅ reviewed | `6aee488..de850e1` |
| 6 | User management API | ✅ reviewed | `de850e1..fbdd950` |
| 7 | Angular skeleton, login and change-password screens | ✅ reviewed | `c02e87a..77c8ff7` |
| 8 | App shell (role menu, footer version) | ✅ reviewed | `84ef981..e540f2b` |
| 9 | Users screen (S2) | ✅ reviewed | `e540f2b..9400ba8` |
| 10 | Docker images and Compose stack | ✅ reviewed | `0fdd2a5..adb1739` |
| 11 | Upgrade path proven | ✅ reviewed | `adb1739..9ba407a` |
| — | Final whole-branch review (Opus) → fix wave (Sonnet) → scoped re-review | ✅ done 2026-11-28 | `3d504cc..b898206` |
| — | Compose fixes: backup tmpfs (no anonymous volume), project name `dsdms`; README tidy | ✅ done 2026-11-28 | `fbb20b8..89d8919` |
| — | User browser check → squash-merge to `main` → tag `v0.1.0` | ✅ done 2026-11-28 | `main` |

Tests before the merge (2026-11-28, at `89d8919`): backend `./mvnw verify` green — 76 tests, unit + integration
(Testcontainers, PostgreSQL 18); frontend `npx ng test --watch=false` green — 67 tests (Vitest); `ng build` ok. Images
`dsdms-backend:0.1.0` and `dsdms-frontend:0.1.0` rebuilt from `b898206`; a fresh `docker compose up -d` on an empty
Docker (no volumes) came up healthy with the backup service on by default; bash and PowerShell 5.1 smoke tests passed;
nginx returns `Cache-Control: no-cache` on app pages, 404 for missing assets, and the security headers. Earlier (Tasks
10–11): session survived a backend restart, backup dump written, image-level upgrade probe kept data.

### Release (2026-11-28)

The user browser-checked the Compose stack (sign-in and forced password change, Users screen, sign out from the
change-password page, session kept across a backend restart, sign out and back in). `m0-foundation` was squash-merged
into `main` as one commit, tagged `v0.1.0` (annotated) and pushed; the branch is kept on GitHub for its history.

Cleanup done the same day: the SDD workspace `.superpowers/sdd/2026-11-26-m0-foundation/` was deleted (this file and
git history are the record), and the local Compose test stack, its volume `dsdms-pgdata` and `deploy/.env` were
removed. To run the stack again, follow `deploy/README.md` from a fresh `.env`.

Node: use Node 24 everywhere (D23). `frontend/package.json` engines `^24.15.0` with `engine-strict=true` in
`frontend/.npmrc`, so npm refuses other versions. Portable Node 24 is at `D:\PortableApps\node-v24.22.3-win-x64`.

### How to run what exists

- Dev: root `README.md` — backend (Postgres in Docker + `./mvnw spring-boot:run`) and front end (`npm start`, port 4200).
- Production-style: `deploy/README.md` — Compose stack on `https://localhost`, smoke tests (`.sh` / `.ps1`),
  backups, upgrade and rollback. Images `0.1.0` are already built locally.

### Environment needed on this machine

- **JDK 25** portable at `D:\tools\jdk-25` (Temurin 25.0.5.1). System Java is 8 — never use it. Prefix Java/Maven
  commands with `export JAVA_HOME=/d/tools/jdk-25 PATH=/d/tools/jdk-25/bin:$PATH;` (Git Bash). Maven via `./mvnw`.
- **Docker Desktop running** (backend tests use Testcontainers; Task 10 builds images).
- **Node 24.22.3 / npm 11.19.1** portable at `D:\PortableApps\node-v24.22.3-win-x64`. The Node on PATH is 22.23 (and
  18.20 is also installed) — npm refuses both. Prefix front-end commands with
  `export PATH=/d/PortableApps/node-v24.22.3-win-x64:$PATH;` (Git Bash). Docker images build with `node:24-alpine`.
- git `core.autocrlf=true`; `.gitattributes` keeps `*.sh` and `mvnw` on LF.
- **Git identity and GitHub (2026-11-28):** the repo commits as `nglou <48078676+nglou@users.noreply.github.com>` via
  repo-local `git config`. The machine's global identity is the user's work account — never change it, and never
  commit here under it. Check `git config user.email` before the first commit of a session.
  Remote `origin` = `git@github-personal:nglou/dsdms.git` (private). `github-personal` is a host alias in
  `~/.ssh/config` that uses the key `~/.ssh/id_ed25519_github_personal`; plain `git push` / `git pull` work.
  History before 2026-11-28 was rewritten to this identity before the first push, so hashes in older notes or
  plans (outside this file) may not exist anymore.

### Rulings made during the M0 build (beyond the plan)

- Security and Spring Session starters added in Task 5, not Task 1 (otherwise Tasks 1–3 would be locked down).
- Integration tests truncate the user/audit/session tables before each test; tests seed their own users.
- `/users` route gets a stub page in Task 8, replaced in Task 9.
- Task 7: `version.ts` is generated from `package.json` by `frontend/scripts/write-version.mjs` (npm pre-hooks) and committed;
  `returnUrl` honoured only for same-site paths; 400s shown inline (`VALIDATION_FAILED`, `WEAK_PASSWORD`,
  `BAD_CURRENT_PASSWORD`) skip the global snackbar; `/change-password` is not behind `authGuard` (401 → `/login`).
- Task 9: `USERNAME_TAKEN`, `LAST_MANAGER`, `STALE_VERSION` also shown inline (no snackbar); no paging UI in M0
  (first 50 + "refine the search" note); last login shown in `+0800` (Asia/Manila).
- Task 10: backup retention deletes only `deploy/backups/dsdms-*.dump`; manual and `pre-upgrade-*` dumps are kept.
  Backup on container start via `BACKUP_ON_START=true`. Volume has an explicit name `dsdms-pgdata`.
  Frontend healthcheck uses `127.0.0.1` (nginx IPv4 only); Git Bash users set `MSYS_NO_PATHCONV=1` for `/backups/...`.
- Task 11: upgrade proof uses a test-only V999 under `src/test/resources/db/upgrade-test/` (never shipped; checked in the image).
- Task 10's browser check is done by the **user**; agents run smoke tests instead.
- After the final review: the backup container mounts a tmpfs at `/var/lib/postgresql` (the postgres image declares a
  `VOLUME` there, which left an empty anonymous volume); the Compose project is named `dsdms` in the file (D27).
- Released as one squashed commit on `main`; the `v0.1.0` tag is on that commit, not on `m0-foundation`.
- `v0.1.0` is tagged only after the final review passes.
- Every framework error (bad JSON, 404, 405, invalid params) returns the problem format with a `code`.
- Login failures of every kind return the same 401 `BAD_CREDENTIALS`; session id and CSRF token rotate on login.
- Passwords are capped at 72 UTF-8 bytes (bcrypt limit) → 400 `WEAK_PASSWORD`, never a 500.
- A user's sessions end on deactivation, password reset **and any role change**; deletion runs **after commit**
  (Spring Session JDBC commits its own writes in a separate transaction).
- `number_sequence` is a counter table without audit columns (per `03-data-model.md` §8) — note to add to the
  data-model conventions at the docs sweep.

### Final review outcome (2026-11-28)

- Opus whole-branch review: 0 Critical, 6 Important, 21 Minor; all 6 Important and 17 Minor fixed in one wave
  (`3d504cc..b898206`), confirmed by a scoped re-review. Highlights: a Sign out on the forced change-password page and
  login allowed while a change is pending; password change ends the user's other sessions (D25); nginx no-cache on
  `index.html` and real 404s for missing assets; release built and shipped as `dsdms-<version>.tar` (no registry);
  backups on by default via `COMPOSE_PROFILES=backup`; failed logins logged at WARN; M0 rules recorded in the design docs.
- Deferred by ruling: bundling fonts/icons locally (M1; icons show as words on an offline LAN), rare session edge cases
  (a manager editing their own roles is logged out without warning), Playwright flows (D26: before M1's first feature),
  the Users page's fixed `+0800` display zone.
- Before M1's first real migration: nothing left open from the review (rollback restore now drops and recreates the schema).
- Not yet executed: the PowerShell upgrade/rollback commands in `deploy/README.md` (syntax reviewed only).
- Recorded in the design docs: Q-18 (login lockout, default none + WARN log), D25 (session endings), D26 (Playwright
  flows deferred), the D24 amendment, the error-code catalogue and `/auth/csrf` in 05-api.md, the username rule and
  `number_sequence` exemption in 03-data-model.md.

## Key decisions so far

- Milestone approach A: M0 Foundation → M1 Taking orders + price + inventory (incl. bare "Mark delivered") → M2 Delivery board → M3 Payments (with cutover date) → M4 Dashboard/reports. See `docs/design/07-milestones.md`.
- Full decision log D1–D27: `docs/design/README.md` §7.
- M0 stack (D23): Java 25, Spring Boot 4.1.x (resolved 4.1.3), Angular 22.x, Node 24, PostgreSQL 18; base package `com.dsdms`.
- Passwords and sessions (D24): min 8, ≤ 72 bytes, not the username, not on the bundled common-password list; 2 h inactivity logout.
- Time zone: Philippines, `Asia/Manila` (D20). Currency PHP (₱); money 2 decimals, price per litre 4, whole litres (D28).
- Pricing (D29): base price editable any time (logged), confirmed orders keep their price; adjustments Management-only; fixed per-litre adjustments only.
- Fuel cost (D31, supersedes D30's "no cost"): receipts record delivered/picked up, purchase price and pickup cost per litre; weighted average cost kept by the system, Management-only.
- Base price (D34): a timeline of changes, each in force until the next (effective now or scheduled); no daily re-entry.
- Training (D35): a per-role user guide in `docs/user-guide/` plus one-line screen hints, written in M1's release task.
- Price review and selling limits (D32, D33): each receipt asks Management to review the base price; Sales sells at the old price only up to the old-price litres; overselling up to a tolerance (starts at 0), beyond that Management approves and may set the order's price.
- Hosting (D21): office server, OS Linux or Windows not yet decided (Q-17), so install must work on both; remote access via VPN (Tailscale or similar), mainly Management.
- Backups (D22): nightly 01:00 dump to `./backups`, kept 30 days, business copies off-site.

## Next steps

1. **M0 is done** (`v0.1.0`).
2. **User → business:** take the question batches in `docs/design/08-business-questions.md` to the business. Answers needed first:
   - Before M0 release: Q-17 (server OS / Docker Desktop licence if Windows)
   - Before M1: Q-03, Q-12 still open (Q-01, Q-02, Q-07, Q-08, Q-11 answered 2026-11-29). Q-03 and Q-12 left open by the user; M1 builds to their defaults; the customer CSV import moved out of M1 (D37, deferred until Q-12 is answered).
   - Record answers in that file, then update the affected design files and the decision log.
3. **M1 is released** (`v0.2.0`, 2026-12-08, D48). **`v0.2.1` released 2026-12-21** (fixes from the trial: one date format, MM/DD/YYYY and MM/DD/YYYY hh:mm AM/PM, with datepickers (D49); the order form shows the confirm-without-approval limit and, for Management, the old-price litres left (D50); field errors push content down; even phone spacing on the order form; one password eye in Edge). Front end only, no migration; built and reviewed on branch `fix/0.2.1` (kept on `origin` for its history, `aa15997..`), Vitest 325; Opus final whole-branch review: ready to release, 0 Critical/Important, 6 Minor all fixed; browser-checked by the user; squash-merged into `main`, tag `v0.2.1`, image file `dsdms-0.2.1.tar`. **Now:** the customer trials 0.2.1 and the user reports findings here. Each batch of fixes is a patch release: branch `fix/0.2.x` from `main`, fix and review as usual, bump the version (root `README.md` release checklist, including the docs sweep), CHANGELOG entry, squash-merge to `main`, tag `v0.2.x`, build `dsdms-0.2.x.tar`. During the trial, also check the average cost against the owner's own figure and the numbers against Excel (07 M1 "Done when").
4. **After the trial settles:** write the M2 plan (Delivery board) on Opus.
5. The M1 SDD workspace `.superpowers/sdd/2026-11-29-m1-orders-price-inventory/` is kept during the 0.2.x trial (rulings and local dev credentials); delete it when M2 starts.

## Notes for an agent picking this up

- Read in this order: this file → `docs/design/README.md` → the design file(s) for the milestone at hand → the milestone's plan.
- Don't block on open business questions. Each has a stated default; build to the default and keep the code easy to change there.
- New questions for the business go into `08-business-questions.md` in the right batch, with a default. Don't scatter them in other files.
- Design changes go into the relevant `docs/design/*.md` file and the decision log in `docs/design/README.md` (next number: D49).
- Update this file whenever a phase changes state.
