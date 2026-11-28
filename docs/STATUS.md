# DSDMS — Project Status

_Last updated: 2026-11-28_

## Where things stand

| Phase | State | Location |
|---|---|---|
| Design (all milestones) | ✅ Approved 2026-11-26 | `docs/design/` (start at `docs/design/README.md`) |
| Business questions | ⏳ 18 total; Q-15 answered; Q-01, Q-14 partly answered; rest open | `docs/design/08-business-questions.md` |
| M0 Foundation plan | ✅ Choices confirmed 2026-11-26 | `docs/superpowers/plans/2026-11-26-m0-foundation.md` |
| M0 build | ⏸ **Built, final-reviewed and fixed** (2026-11-28). Waiting for the user's browser check, then tag `v0.1.0` and merge. | branch `m0-foundation` — see "M0 build progress" below |
| M1–M4 plans | ⛔ Not written | written one milestone at a time, after the previous one is built |
| Code / git repo | ✅ `main` = approved docs only (`2e50985`); `m0-foundation` = M0 work | — |

## M0 build progress

Executed subagent-driven (skill `superpowers:subagent-driven-development`): one implementer + one task reviewer per
task, then a final whole-branch review. **Models (user's choice): Sonnet for implementers and task reviewers; Opus
for the final whole-branch review.**

| # | Task | State | Commits |
|---|---|---|---|
| 1 | Repository and backend skeleton | ✅ reviewed | `2e50985..03b6618` |
| 2 | Baseline schema (V1) | ✅ reviewed | `03b6618..f23bc4e` |
| 3 | Errors, business clock, audit service | ✅ reviewed | `f23bc4e..a77635f` |
| 4 | User domain and admin bootstrap | ✅ reviewed | `a77635f..0fd4079` |
| 5 | Authentication (login, sessions, CSRF, change password) | ✅ reviewed | `0fd4079..7d275bc` |
| 6 | User management API | ✅ reviewed | `7d275bc..9e4493e` |
| 7 | Angular skeleton, login and change-password screens | ✅ reviewed | `2f5162c..62265e7` |
| 8 | App shell (role menu, footer version) | ✅ reviewed | `636c830..c95a356` |
| 9 | Users screen (S2) | ✅ reviewed | `c95a356..81e5ec2` |
| 10 | Docker images and Compose stack | ✅ reviewed | `f534bd0..c49b324` |
| 11 | Upgrade path proven | ✅ reviewed | `c49b324..52bda26` |
| — | Final whole-branch review (Opus) → fix wave (Sonnet) → scoped re-review | ✅ done 2026-11-28 | `5f8f02d..8c43051` |
| — | User browser check → tag `v0.1.0` → merge to `main` | ⏳ next | — |

Tests after the fix wave (2026-11-28): backend `./mvnw verify` green — 10 unit + 65 integration tests (Testcontainers, PostgreSQL 18);
frontend `npx ng test --watch=false` green — 67 tests (Vitest); `ng build` ok. Auth and user-management API flows
smoke-tested through the `ng serve` proxy against the live backend. Compose stack (Task 10) came up healthy; bash and
PowerShell 5.1 smoke tests passed over HTTPS; session survived a backend restart; backup dump written. Image-level upgrade
probe (Task 11) kept data. Images `dsdms-backend:0.1.0` and `dsdms-frontend:0.1.0` rebuilt after the fix wave; fresh `docker compose up -d` on an empty
Docker (no volumes) came up healthy with the backup service on by default; bash and PowerShell 5.1 smoke tests passed;
nginx returns `Cache-Control: no-cache` on app pages, 404 for missing assets, and the security headers.
**Browser check not yet done (user):** follow `deploy/README.md`, open `https://localhost`, log in, change password,
see the Users screen and footer `v0.1.0`, refresh after `docker compose restart backend`. Also: create a user, sign in as
them in another browser, use **Sign out** on the forced change-password page, then sign in as someone else (I1).

### To resume

1. After the user's browser check: set the `0.1.0` date in `CHANGELOG.md`, tag `v0.1.0`, then merge `m0-foundation`
   into `main` (user decides how: local merge or pull request). The SDD workspace `.superpowers/sdd/2026-11-26-m0-foundation/`
   is deleted after the merge; its final review (`final-review.md`), fix report and re-review are summarised here.
2. Node: use Node 24 everywhere (D23). `frontend/package.json` engines `^24.15.0` with `engine-strict=true` in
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
- Task 11: upgrade proof uses a test-only V2 under `src/test/resources/db/upgrade-test/` (never shipped; checked in the image).
- Task 10's browser check is done by the **user**; agents run smoke tests instead.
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
  (`5f8f02d..8c43051`), confirmed by a scoped re-review. Highlights: a Sign out on the forced change-password page and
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
- Full decision log D1–D26: `docs/design/README.md` §7.
- M0 stack (D23): Java 25, Spring Boot 4.1.x (resolved 4.1.3), Angular 22.x, Node 24, PostgreSQL 18; base package `com.dsdms`.
- Passwords and sessions (D24): min 8, ≤ 72 bytes, not the username, not on the bundled common-password list; 2 h inactivity logout.
- Time zone: Philippines, `Asia/Manila` (D20). Q-01 otherwise still open (currency, decimals).
- Hosting (D21): office server, OS Linux or Windows not yet decided (Q-17), so install must work on both; remote access via VPN (Tailscale or similar), mainly Management.
- Backups (D22): nightly 01:00 dump to `./backups`, kept 30 days, business copies off-site.

## Next steps

1. **Finish M0:** the user does the browser check (see above); then tag `v0.1.0` and merge to `main`.
2. **User → business:** take the question batches in `docs/design/08-business-questions.md` to the business. Answers needed first:
   - Before M0 release: Q-17 (server OS / Docker Desktop licence if Windows)
   - Before M1: Batch A (Q-01, Q-02, Q-03, Q-07, Q-08), Q-11, Q-12
   - Record answers in that file, then update the affected design files and the decision log.
3. **After M0 is built, reviewed and tagged `v0.1.0`:** user does the browser check; then write the M1 plan with `superpowers:writing-plans`.

## Notes for an agent picking this up

- Read in this order: this file → `docs/design/README.md` → the design file(s) for the milestone at hand → the milestone's plan.
- Don't block on open business questions. Each has a stated default; build to the default and keep the code easy to change there.
- New questions for the business go into `08-business-questions.md` in the right batch, with a default. Don't scatter them in other files.
- Design changes go into the relevant `docs/design/*.md` file and the decision log in `docs/design/README.md` (next number: D25).
- Update this file whenever a phase changes state.
