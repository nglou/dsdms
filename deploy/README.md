# DSDMS production install

DSDMS runs as Docker containers (Linux containers; on Windows use Docker Desktop with WSL 2). Every command below is given for bash (Linux, macOS, Git Bash) and for Windows PowerShell 5.1, or as one command that works in both. Run them from this `deploy/` folder.

For a quick trial or demo install, [QUICKSTART.md](QUICKSTART.md) is the short version of this page.

## Install

1. Get the release: this `deploy/` folder plus the image file `dsdms-<version>.tar` (both images, `dsdms-backend:<version>` and `dsdms-frontend:<version>`). Copy both to the server and load the images (same command in bash and PowerShell):

   ```
   docker load -i dsdms-<version>.tar
   ```

   If your images come from a registry instead, `docker compose pull` fetches them in step 3. See "Building a release" in the root `README.md` for how the file is made.
2. Create your settings file and edit it (database password, admin user, time zone):

   bash:
   ```bash
   cp .env.example .env
   ```
   PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```

   Set `DSDMS_VERSION` to the release you are installing. `DSDMS_ADMIN_USERNAME` and `DSDMS_ADMIN_PASSWORD` are used only on the very first start, when no users exist yet. Change `POSTGRES_PASSWORD` from the placeholder.
3. Start everything, including the nightly backup (`COMPOSE_PROFILES=backup` in `.env` switches it on):

   ```
   docker compose up -d
   ```
   (same command in bash and PowerShell)
4. Check that all services are healthy and that a `backup` container is running (the first start takes about a minute):

   ```
   docker compose ps
   ```
5. Run the smoke test (use the admin password from `.env`; if you already changed it, use the new one):

   bash:
   ```bash
   ./smoke-test.sh https://localhost admin 'the-admin-password'
   ```
   PowerShell:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\smoke-test.ps1 -BaseUrl https://localhost -User admin -Password 'the-admin-password'
   ```

## First login

Open `https://<server-name-or-ip>/`. Sign in with the admin user from `.env`; you are asked to choose a new password at once (at least 8 characters, not your username, not a common password). Then open **Users** to create the other accounts. The footer shows the version.

The certificate is self-signed by default, so the browser shows a warning the first time; accept it. To use your own certificate, put `tls.crt` and `tls.key` in `deploy/certs/` before the first start (or replace them and run `docker compose restart frontend`); the frontend refuses to start if only one of the two files is present. The self-signed pair is generated into `certs/` on first start. It is valid for 825 days and has no host name in it, so browsers warn about it. To renew it, delete both `certs/tls.crt` and `certs/tls.key`, then run `docker compose restart frontend`.

The web server always redirects port 80 to HTTPS and serves the application only on port 443. A plain-HTTP mode is not offered; keep `DSDMS_COOKIE_SECURE=true`. If the business already has a reverse proxy, point it at port 443 of this server (HTTPS to the upstream), not at port 80.

## Remote access over VPN

Do not open or forward any router port. Remote users join the business VPN (for example Tailscale) and browse to the server's VPN name or IP, `https://<vpn-name-or-ip>/`. Optionally, with Tailscale, `tailscale cert <vpn-name>` produces a certificate; save the files as `certs/tls.crt` and `certs/tls.key` and run `docker compose restart frontend`.

## Backups

The `backup` service writes a dump every day at 01:00 in the `APP_TIMEZONE` time zone (default `Asia/Manila`) to `deploy/backups/dsdms-YYYYMMDD-HHMM.dump`, and deletes dumps older than `BACKUP_RETENTION_DAYS` (default 30); only files named `dsdms-*.dump` are removed, so manual dumps with other names (such as `manual-*.dump` and `pre-upgrade-*.dump`) are never deleted automatically. Set `BACKUP_ON_START=true` in `.env` to also take one dump whenever the backup container starts. It is on because `.env` contains `COMPOSE_PROFILES=backup`, so plain `docker compose up -d` and `docker compose down` include it. Check now and then that it is running (`docker compose ps`) and that new files appear in `deploy/backups/` (`docker compose logs backup` shows each run).

To turn backups off, remove the `COMPOSE_PROFILES=backup` line from `.env` (or leave it empty), then run `docker compose rm -sf backup`.

**The backups live on the same machine as the database. The business must copy `deploy/backups/` to another place (another computer, external drive or cloud storage) regularly.**

Take a manual dump (for example before an upgrade). The same command works in bash and PowerShell; the database user is read inside the container:

```
docker compose exec db sh -c 'pg_dump -U $POSTGRES_USER -d dsdms -Fc -f /backups/manual-YYYYMMDD.dump'
```

List the dumps:

bash: `ls -l backups`    PowerShell: `Get-ChildItem backups`

Restore a dump (this replaces the current data; stop the app first). The restore first drops and recreates the `public` schema, so tables that a newer version added do not stay behind:

bash:
```bash
docker compose stop frontend backend
docker compose exec db sh -c 'psql -U $POSTGRES_USER -d dsdms -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'
docker compose exec db sh -c 'pg_restore -U $POSTGRES_USER -d dsdms /backups/dsdms-YYYYMMDD-HHMM.dump'
docker compose start backend frontend
```
PowerShell:
```powershell
docker compose stop frontend backend
docker compose exec db sh -c 'psql -U $POSTGRES_USER -d dsdms -c \"DROP SCHEMA public CASCADE; CREATE SCHEMA public;\"'
docker compose exec db sh -c 'pg_restore -U $POSTGRES_USER -d dsdms /backups/dsdms-YYYYMMDD-HHMM.dump'
docker compose start backend frontend
```

Note for Git Bash on Windows: if a `/backups/...` path is rewritten into a Windows path, prefix the `docker compose exec` command with `MSYS_NO_PATHCONV=1`, or use PowerShell.

## Day-to-day commands

| Task | Command (bash and PowerShell) |
| --- | --- |
| Status | `docker compose ps` |
| Logs | `docker compose logs -f backend` |
| Restart the app | `docker compose restart backend` |
| Stop everything | `docker compose down` (keeps data) |

Never add `-v` to `down`: it deletes the database volume. Container logs are rotated automatically (3 files of 10 MB per service).

## Upgrade

An upgrade replaces the application images; the database volume is kept, and the backend applies any new database migrations on start. Always take a dump first. Replace `<version>` with the version you are upgrading to and `<old-version>` with the version you are running now.

1. Take a dump before changing anything (it is written into `deploy/backups/`; same command in bash and PowerShell):

   ```
   docker compose exec db sh -c 'pg_dump -U $POSTGRES_USER -d dsdms -Fc -f /backups/pre-upgrade-<version>.dump'
   ```
2. Set `DSDMS_VERSION=<version>` in `.env` (edit the file with any text editor; remember the old value for a rollback).
3. Load the new images from the file supplied with the release (same command in bash and PowerShell):

   ```
   docker load -i dsdms-<version>.tar
   ```

   Only if your images come from a registry, run `docker compose pull` instead.
4. Recreate the containers with the new images:

   ```
   docker compose up -d
   ```
5. Run the smoke test (see Install, step 5):

   bash:
   ```bash
   ./smoke-test.sh https://localhost admin 'the-admin-password'
   ```
   PowerShell:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\smoke-test.ps1 -BaseUrl https://localhost -User admin -Password 'the-admin-password'
   ```
6. If the backend does not start (see `docker compose logs backend`), roll back: restore the dump, set the previous version and start again. The restore drops and recreates the `public` schema first.

   bash:
   ```bash
   docker compose stop frontend backend
   docker compose exec db sh -c 'psql -U $POSTGRES_USER -d dsdms -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'
   docker compose exec db sh -c 'pg_restore -U $POSTGRES_USER -d dsdms /backups/pre-upgrade-<version>.dump'
   # edit .env: set DSDMS_VERSION=<old-version>
   docker compose up -d
   ```
   PowerShell:
   ```powershell
   docker compose stop frontend backend
   docker compose exec db sh -c 'psql -U $POSTGRES_USER -d dsdms -c \"DROP SCHEMA public CASCADE; CREATE SCHEMA public;\"'
   docker compose exec db sh -c 'pg_restore -U $POSTGRES_USER -d dsdms /backups/pre-upgrade-<version>.dump'
   # edit .env: set DSDMS_VERSION=<old-version>
   docker compose up -d
   ```

Note for Git Bash on Windows: if a `/backups/...` path is rewritten into a Windows path, prefix the `docker compose exec` command with `MSYS_NO_PATHCONV=1`, or use PowerShell.

Never add `-v` to any `down` during an upgrade: it deletes the database volume.

If users see errors after an upgrade (for example a blank page or "something went wrong" on every screen even after signing in again), the stored sessions may not suit the new version. Clear them; this signs everyone out:

bash:
```bash
docker compose exec db sh -c 'psql -U $POSTGRES_USER -d dsdms -c "TRUNCATE spring_session CASCADE"'
```
PowerShell:
```powershell
docker compose exec db sh -c 'psql -U $POSTGRES_USER -d dsdms -c \"TRUNCATE spring_session CASCADE\"'
```
