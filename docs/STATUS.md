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
| Code / git repo | ✅ `main` = approved docs only (`22e9f47`); `m0-foundation` = M0 work; both on GitHub `nglou/dsdms` (private, SSH alias `github-personal`) | — |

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
| — | User browser check → tag `v0.1.0` → merge to `main` | ⏳ next | — |

Tests after the fix wave (2026-11-28): backend `./mvnw verify` green — 10 unit + 65 integration tests (Testcontainers,
PostgreSQL 18); frontend `npx ng test --watch=false` green — 67 tests (Vitest); `ng build` ok. Images
`dsdms-backend:0.1.0` and `dsdms-frontend:0.1.0` rebuilt from `b898206`; a fresh `docker compose up -d` on an empty
Docker (no volumes) came up healthy with the backup service on by default; bash and PowerShell 5.1 smoke tests passed;
nginx returns `Cache-Control: no-cache` on app pages, 404 for missing assets, and the security headers. Earlier (Tasks
10–11): session survived a backend restart, backup dump written, image-level upgrade probe kept data.

### Browser check (next step — the user; may happen in a later session)

State left on 2026-11-28: the Compose stack runs from `deploy/` (project `deploy`, volume `dsdms-pgdata`) with a local,
git-ignored `deploy/.env` made from `.env.example` for testing. The admin login is `DSDMS_ADMIN_USERNAME` /
`DSDMS_ADMIN_PASSWORD` in that file. The dev database (`dsdms-db`, volume `dsdms-dev-pgdata`) is separate and untouched.

If the stack is not running: `cd deploy; docker compose up -d` (images `dsdms-*:0.1.0` must exist: `docker images`;
if not, build them as in the root README "Building a release"). If `.env` is missing, copy `.env.example` and set the
two passwords. To start the check from an empty database: `docker compose down`, `docker volume rm dsdms-pgdata`, `up -d`.

Open `https://localhost` (accept the self-signed certificate warning), then:

1. Sign in as the admin → forced to the change-password page → change it → home page; footer shows `v0.1.0`.
2. **Users** screen: list, search, create a user, edit roles, reset a password.
3. In a second browser (or private window) sign in as the new user → forced change-password page → **Sign out**
   works → sign in as someone else in that browser (final-review I1).
4. `docker compose restart backend` → refresh → still signed in.
5. Sign out and sign in again → works on the first click (CSRF fix `66d0c40`).

If a step fails: debug it on `m0-foundation` (`superpowers:systematic-debugging`), add a test, run both test suites,
rebuild the images, rerun the smoke tests, then repeat the check.

### To resume (after the browser check passes)

1. `CHANGELOG.md`: change `## 0.1.0 (unreleased)` to the release date; commit.
2. Tag `v0.1.0` on `m0-foundation` (annotated tag); push it (`git push origin v0.1.0`).
3. Ask the user how to merge `m0-foundation` into `main`: local merge then `git push`, or a pull request on GitHub
   (skill `superpowers:finishing-a-development-branch`). The `gh` CLI is not installed, so a PR is opened in the
   browser unless the user installs it. Do not merge without that answer.
4. Delete the SDD workspace `.superpowers/sdd/2026-11-26-m0-foundation/` (git-ignored scratch; this file and git
   history are the record). Its decisions are already listed below under "Rulings made during the M0 build" and
   "Final review outcome".
5. Ask the user whether to stop the test stack (`cd deploy; docker compose down`) and remove its test volume
   (`docker volume rm dsdms-pgdata`) and `deploy/.env`. Never remove `dsdms-dev-pgdata`.
6. Update this file (M0 ✅, `main` contents) and the project memory; next is the M1 plan.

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
- Full decision log D1–D26: `docs/design/README.md` §7.
- M0 stack (D23): Java 25, Spring Boot 4.1.x (resolved 4.1.3), Angular 22.x, Node 24, PostgreSQL 18; base package `com.dsdms`.
- Passwords and sessions (D24): min 8, ≤ 72 bytes, not the username, not on the bundled common-password list; 2 h inactivity logout.
- Time zone: Philippines, `Asia/Manila` (D20). Q-01 otherwise still open (currency, decimals).
- Hosting (D21): office server, OS Linux or Windows not yet decided (Q-17), so install must work on both; remote access via VPN (Tailscale or similar), mainly Management.
- Backups (D22): nightly 01:00 dump to `./backups`, kept 30 days, business copies off-site.

## Next steps

1. **Finish M0:** the user does the browser check ("Browser check" above); then "To resume" steps 1–6.
2. **User → business:** take the question batches in `docs/design/08-business-questions.md` to the business. Answers needed first:
   - Before M0 release: Q-17 (server OS / Docker Desktop licence if Windows)
   - Before M1: Batch A (Q-01, Q-02, Q-03, Q-07, Q-08), Q-11, Q-12
   - Record answers in that file, then update the affected design files and the decision log.
3. **After M0 is tagged `v0.1.0` and merged:** write the M1 plan with `superpowers:writing-plans` (include D26: 2–3 Playwright flows before M1's first feature).

## Notes for an agent picking this up

- Read in this order: this file → `docs/design/README.md` → the design file(s) for the milestone at hand → the milestone's plan.
- Don't block on open business questions. Each has a stated default; build to the default and keep the code easy to change there.
- New questions for the business go into `08-business-questions.md` in the right batch, with a default. Don't scatter them in other files.
- Design changes go into the relevant `docs/design/*.md` file and the decision log in `docs/design/README.md` (next number: D27).
- Update this file whenever a phase changes state.
