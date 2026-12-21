# DSDMS 0.2.1 — quick install for a trial

This page gets DSDMS running on one computer in about 15 minutes. The full manual, covering upgrades, restores and
certificates, is [README.md](README.md) in this folder.

## What you need

- A computer that stays on during office hours, reachable by the other PCs on the office network.
  - **Linux** (Ubuntu LTS recommended): Docker Engine with the Compose plugin.
  - **Windows 10/11 Pro**: Docker Desktop (WSL 2), set to start when Windows starts. Docker Desktop is not free for
    companies with more than 250 staff or more than USD 10M yearly revenue.
- This `deploy/` folder and the file `dsdms-0.2.1.tar`, copied onto that computer.

Run every command below in a terminal opened **in this `deploy/` folder**. Each command works in both bash and
PowerShell unless two versions are given.

## Install

1. **Load the application.**

   ```
   docker load -i dsdms-0.2.1.tar
   ```

2. **Create the settings file.**

   bash: `cp .env.example .env`   PowerShell: `Copy-Item .env.example .env`

   Open `.env` in a text editor and change two lines:
   - `POSTGRES_PASSWORD`: any long password. Nobody types it; keep a copy.
   - `DSDMS_ADMIN_PASSWORD`: the first admin password. You change it at the first login.

3. **Start it.**

   ```
   docker compose up -d
   ```

   Wait about a minute, then run `docker compose ps`. All services should show `healthy` or `running`.

4. **Check it.** Use the admin password you set in `.env`.

   bash:
   ```bash
   ./smoke-test.sh https://localhost admin 'your-admin-password'
   ```
   PowerShell:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\smoke-test.ps1 -BaseUrl https://localhost -User admin -Password 'your-admin-password'
   ```

   It ends with `SMOKE TEST PASSED`.

## First use

1. On any office PC, open `https://<this computer's name or IP>/`. The browser warns about the certificate the first
   time; accept it. The certificate is made on this computer, so the connection is still encrypted.
2. Sign in as `admin` and choose a new password.
3. Open **Users** and create one account per person, with their roles: Sales, Inventory, Management and Delivery.
   A person can hold several roles.
4. Before taking real orders, do the go-live steps in the user guide (`docs/user-guide/README.md`). In order:
   1. Count the opening stock.
   2. Set the average cost.
   3. Set the base price.
   4. Record receipts as fuel arrives.

Each role has a one-page guide in `docs/user-guide/` (`sales.md`, `inventory.md`, `management.md`, `delivery.md`).

## During the trial

- **Keep Excel going alongside DSDMS.** Each day, compare stock on hand, the average cost and order totals. Note any
  difference, any screen that confuses someone and any error message (a screenshot helps), and send them to the
  project owner. Fixes arrive as small updates (0.2.2, 0.2.3, and so on) that keep your data. To install one over a running trial, follow the **Upgrade** section of [README.md](README.md) (take a backup first).
- **Backups** run every night at 01:00 into `deploy/backups/`. Copy that folder somewhere else now and then.
- **Stop and start:** `docker compose down` and `docker compose up -d`. Your data is kept.

## Starting over after a demo

To wipe the demo data and begin again with an empty system:

```
docker compose down -v
docker compose up -d
```

**`-v` deletes all data permanently.** Use it only to clear demo data, never once real orders are in the system.
