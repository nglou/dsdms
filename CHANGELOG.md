# Changelog

## Unreleased

## 0.1.0 (unreleased)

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
