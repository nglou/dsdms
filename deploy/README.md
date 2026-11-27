# DSDMS production install

DSDMS runs as Docker containers (Linux containers; on Windows use Docker Desktop with WSL 2). Every command below is given for bash (Linux, macOS, Git Bash) and for Windows PowerShell 5.1. Run them from this `deploy/` folder.

## Install

1. Get the release: this folder plus the images `dsdms-backend:<version>` and `dsdms-frontend:<version>` (see the release notes for how to load or pull them).
2. Create your settings file and edit it (database password, admin user, time zone):

   bash:
   ```bash
   cp .env.example .env
   ```
   PowerShell:
   ```powershell
   Copy-Item .env.example .env
   ```

   Set `DSDMS_VERSION` to the release you are installing. `DSDMS_ADMIN_USERNAME` and `DSDMS_ADMIN_PASSWORD` are used only on the very first start, when no users exist yet.
3. Start everything, including the nightly backup:

   ```
   docker compose --profile backup up -d
   ```
   (same command in bash and PowerShell)
4. Check that all services are healthy (the first start takes about a minute):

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

The certificate is self-signed by default, so the browser shows a warning the first time; accept it. To use your own certificate, put `tls.crt` and `tls.key` in `deploy/certs/` before the first start (or replace them and run `docker compose restart frontend`). The self-signed pair is generated into `certs/` on first start.

Over plain HTTP (no certificate, LAN only), set `DSDMS_COOKIE_SECURE=false` in `.env`; this lowers security and is accepted at the business's own risk.

## Remote access over VPN

Do not open or forward any router port. Remote users join the business VPN (for example Tailscale) and browse to the server's VPN name or IP, `https://<vpn-name-or-ip>/`. Optionally, with Tailscale, `tailscale cert <vpn-name>` produces a certificate; save the files as `certs/tls.crt` and `certs/tls.key` and run `docker compose restart frontend`.

## Backups

The `backup` service (started by `--profile backup`) writes a dump every day at 01:00 in the `APP_TIMEZONE` time zone (default `Asia/Manila`) to `deploy/backups/dsdms-YYYYMMDD-HHMM.dump`, and deletes dumps older than `BACKUP_RETENTION_DAYS` (default 30); only files named `dsdms-*.dump` are removed, so manual dumps with other names (such as `pre-upgrade-*.dump`) are never deleted automatically. Set `BACKUP_ON_START=true` in `.env` to also take one dump whenever the backup container starts.

**The backups live on the same machine as the database. The business must copy `deploy/backups/` to another place (another computer, external drive or cloud storage) regularly.**

Take a manual dump (for example before an upgrade):

bash:
```bash
docker compose exec db pg_dump -U "$(grep ^POSTGRES_USER .env | cut -d= -f2)" -d dsdms -Fc -f /backups/dsdms-manual.dump
```
PowerShell:
```powershell
$u = (Select-String -Path .env -Pattern '^POSTGRES_USER=(.*)$').Matches[0].Groups[1].Value
docker compose exec db pg_dump -U $u -d dsdms -Fc -f /backups/dsdms-manual.dump
```

List the dumps:

bash: `ls -l backups`    PowerShell: `Get-ChildItem backups`

Restore a dump (this replaces the current data; stop the app first):

bash:
```bash
docker compose stop frontend backend
docker compose exec db pg_restore -U "$(grep ^POSTGRES_USER .env | cut -d= -f2)" -d dsdms --clean --if-exists /backups/dsdms-YYYYMMDD-HHMM.dump
docker compose start backend frontend
```
PowerShell:
```powershell
docker compose stop frontend backend
$u = (Select-String -Path .env -Pattern '^POSTGRES_USER=(.*)$').Matches[0].Groups[1].Value
docker compose exec db pg_restore -U $u -d dsdms --clean --if-exists /backups/dsdms-YYYYMMDD-HHMM.dump
docker compose start backend frontend
```

Note for Git Bash on Windows: prefix `docker compose exec` commands that use `/backups/...` paths with `MSYS_NO_PATHCONV=1`, or use PowerShell.

## Day-to-day commands

| Task | Command (bash and PowerShell) |
| --- | --- |
| Status | `docker compose ps` |
| Logs | `docker compose logs -f backend` |
| Restart the app | `docker compose restart backend` |
| Stop everything | `docker compose --profile backup down` (keeps data) |

Never add `-v` to `down`: it deletes the database volume.

## Upgrade

(Written in a later step of the M0 build.)
