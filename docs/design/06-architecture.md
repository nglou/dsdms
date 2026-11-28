# 06 — Architecture and Deployment

## 1. Components

```
 Browser ──HTTPS──▶ [ frontend container: nginx ]
                        ├─ serves Angular build (/)
                        └─ proxies /api/* ─▶ [ backend container: Spring Boot ]
                                                   └─ JDBC ─▶ [ db container: PostgreSQL ]
                                                                 └─ named volume (data)
```

Same origin for UI and API (nginx proxy) → no CORS, session cookie works simply.

## 2. Stack choices (builder's call unless noted)

| Area | Choice |
|---|---|
| Front end | Angular (current LTS), standalone components, Angular Material for tables/forms/dialogs |
| Back end | Spring Boot 4.1.x, Java 25, Spring Web MVC, Spring Data JPA, Spring Security, Bean Validation, Actuator (D23) |
| DB | PostgreSQL 18 (user's choice of Postgres; version D23) |
| Migrations | **Flyway**, plain SQL scripts `V<n>__<desc>.sql` in the backend image |
| Build | Maven; multi-stage Dockerfiles |
| Tests | JUnit 5 + Testcontainers (real Postgres) for service/repository tests; Angular unit tests for key components; a few Playwright end-to-end flows per milestone |

## 3. Back-end structure

Package by feature: `auth`, `user`, `price`, `customer`, `order`, `stock`, `fleet`, `payment`, `dashboard`, `audit`, `common`.

Rules:
- Every state change goes through a service method that runs in one transaction and writes the audit log.
- Stock-changing operations lock `stock_level` (`SELECT … FOR UPDATE`).
- Payment allocation locks the payment and affected orders.
- Order status recomputation (`payment_status`, `COMPLETED`) lives in one place (`OrderStatusService`) called after delivery and after any allocation change.
- Business date = `LocalDate.now(ZoneId.of(app.timezone))`; never the server's default zone. `app.timezone` defaults to `Asia/Manila` (D20). Postgres and container clocks may stay UTC; `timestamptz` values are displayed in `Asia/Manila` by the UI.

## 4. Security

- Username/password, bcrypt hashes. Password rule (D24): at least 8 characters, not the username, not on a bundled common-password list; no symbol/digit rules.
- Server-side session (Spring Session JDBC so sessions survive backend restarts), HttpOnly + Secure + SameSite=Strict cookie; CSRF token for state-changing requests. Logged out after 2 hours of inactivity by default (`DSDMS_SESSION_TIMEOUT`, D24).
- Role checks with `@PreAuthorize` on service/controller methods.
- First launch: if no users exist, create a Management user from env vars `DSDMS_ADMIN_USERNAME` / `DSDMS_ADMIN_PASSWORD`, forced to change password at first login.
- HTTPS: terminate at nginx with a certificate supplied by the business, or at their existing reverse proxy. Hosted on an office server (D21). If no certificate is available (the default), nginx uses a self-signed certificate generated on first start; the cookie `Secure` flag is controlled by config (`DSDMS_COOKIE_SECURE`, default true) so a plain-HTTP LAN install can still log in if the business accepts that risk.

## 5. Docker and deployment

Host OS: Linux or Windows, not yet decided (D21, **[Q-17]**). Everything runs as Linux containers, so the application is identical on both; on Windows they run under Docker Desktop (WSL 2). To keep both working:
- Operator scripts ship in two forms: bash (`.sh`) and PowerShell (`.ps1`). Install/upgrade docs give both.
- Shell scripts copied into images (e.g. `entrypoint-certs.sh`) are forced to LF line endings by `.gitattributes`, so a Windows checkout doesn't break the image.
- Database data lives in a named volume (not a host folder). Host folders are used only for `certs/` and `backups/`, with relative paths.
- Database dumps are written by `pg_dump -f` **inside** the container to the mounted `/backups` folder, never via shell redirection (PowerShell 5.1 `>` corrupts binary output).

Remote access (D21): the business's VPN (Tailscale or similar) puts the server on a private network for remote users. The app needs no change: nginx listens on all interfaces, and no router port is opened to the internet.

Images: `dsdms-frontend:<version>`, `dsdms-backend:<version>`, plus official `postgres:18`.

`docker-compose.yml` (shipped with each release):
- `db`: postgres:18, named volume `dsdms-pgdata` (mounted at `/var/lib/postgresql`, as the 18 image expects), folder `./backups` mounted at `/backups`, healthcheck `pg_isready`.
- `backend`: depends on healthy `db`; env `DB_URL`, `DB_USER`, `DB_PASSWORD`, `APP_TIMEZONE`, admin bootstrap vars; healthcheck `/actuator/health`.
- `frontend`: depends on `backend`; ports 80/443.
- Project name fixed as `name: dsdms` in the file (D27), so containers are `dsdms-<service>-1` and the network `dsdms_default` whatever folder the file sits in.
- Secrets via `.env` file (not in the image).

### First launch
Postgres creates an empty database → backend starts → Flyway sees no history → applies `V1…Vn` → bootstrap admin created → app ready.

### Upgrade
Operator pulls new image tags, `docker compose up -d` → backend starts → Flyway applies only new scripts → app ready. Rules:
- Migration scripts are never edited after release; fixes go in new scripts.
- Migrations must be forward-compatible with existing data (backfill before NOT NULL).
- **Backup before upgrade**: release notes include a `docker compose exec db pg_dump … -f /backups/…` step; the compose file includes a nightly backup container (D22): `pg_dump` at 01:00 `Asia/Manila` to `./backups`, files older than 30 days deleted (`BACKUP_RETENTION_DAYS`); the business copies `./backups` off-site. The backup container reuses the `postgres:18` image for `pg_dump` only, so it mounts a tmpfs at `/var/lib/postgresql` to stop Docker creating an empty anonymous volume (the image declares a `VOLUME` there).
- If a migration fails, the backend refuses to start (Flyway default); restore from the pre-upgrade dump and roll back the image tag.

## 6. Versioning

- Semantic versions per milestone: M0 → `0.1.0`, M1 → `0.2.0`, M2 → `0.3.0`, M3 → `0.4.0`, M4 → `1.0.0`. Fixes bump patch.
- Front end and back end share the version number; the UI footer shows it; `/actuator/info` returns it.
- `CHANGELOG.md` per release, with upgrade notes.

## 7. Environments

- **Dev**: compose with hot-reload backend/frontend run locally, db in Docker.
- **Production**: the business's office server (D21; Linux or Windows, **[Q-17]**), compose stack as above; remote users reach it over the business's VPN.
- A staging copy (same compose, separate volume) is recommended for trying an upgrade on a restored copy of production data before the real upgrade.
