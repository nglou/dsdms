# Changelog

## Unreleased

## 0.1.0

- Foundation (M0): login and logout, change password, first-start admin bootstrap, user and role management, audit log plumbing, app shell with role-based menu and version footer.
- Docker install: Compose stack (database, backend, frontend with TLS), optional nightly backup, smoke tests for bash and PowerShell.
- Upgrade path proven: a new migration applied on top of existing data keeps users, roles, audit and session rows.

Upgrade notes (template, copy for each release):
- Upgrading from: <none, first release>. Database migrations in this release: V1 (baseline).
- Steps: follow the Upgrade section of `deploy/README.md` (dump, set `DSDMS_VERSION`, pull or load images, `docker compose up -d`, smoke test).
- Changes to `.env`: none.
- Rollback: restore `pre-upgrade-<version>.dump` and set the previous `DSDMS_VERSION`.
