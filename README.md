# DSDMS

Diesel Sales and Distribution Management System: Angular front end, Spring Boot REST API, PostgreSQL, shipped as Docker images.

Design documents: [docs/design/README.md](docs/design/README.md). Current status: [docs/STATUS.md](docs/STATUS.md).

## Building a release

Images are built on a development machine and moved to the server as one file; there is no registry. Set the version to
the release you are building (the examples show `0.2.1`, the latest release).

Git Bash:

```sh
VERSION=0.2.1
docker build -t dsdms-backend:$VERSION backend
docker build -t dsdms-frontend:$VERSION frontend
docker save -o dsdms-$VERSION.tar dsdms-backend:$VERSION dsdms-frontend:$VERSION
```

PowerShell:

```powershell
$v = '0.2.1'
docker build -t dsdms-backend:$v backend
docker build -t dsdms-frontend:$v frontend
docker save -o dsdms-$v.tar dsdms-backend:$v dsdms-frontend:$v
```

Hand over `dsdms-<version>.tar` together with the `deploy/` folder. The operator loads it with
`docker load -i dsdms-<version>.tar` (see [deploy/README.md](deploy/README.md), or the short
[deploy/QUICKSTART.md](deploy/QUICKSTART.md) for a trial install).

Release checklist:

1. Bump the version in all four places and check that they agree (the commands below print one line per place; all must
   show the same version): `backend/pom.xml` (the project `<version>`), `frontend/package.json`,
   `frontend/src/environments/version.ts` and `DSDMS_VERSION` in `deploy/.env.example`.

   ```sh
   grep -E '^    <version>' backend/pom.xml
   grep '"version"' frontend/package.json | head -1
   grep VERSION frontend/src/environments/version.ts
   grep DSDMS_VERSION deploy/.env.example
   ```
2. Write the CHANGELOG entry with its upgrade notes (template at the bottom of `CHANGELOG.md`) and set its date.
   Sweep the docs for the old version before tagging, so the tag lands on a commit with the docs right: the examples
   above, `deploy/QUICKSTART.md` (title and tar name), the version line in `docs/user-guide/README.md`, the version in
   `ApplicationSmokeIT` and the shell footer spec, `docs/STATUS.md`, and
   `git grep -n '<old version>' -- . ':!CHANGELOG.md' ':!docs/design' ':!docs/superpowers'` (those keep history).
3. Run `./mvnw verify` in `backend` and `npx ng test --watch=false` plus `npm run build` in `frontend`.
4. Build and save the images as above.
5. On a clean machine or folder: `docker load`, `docker compose up -d`, run the smoke test; for an upgrade, follow the
   Upgrade section of `deploy/README.md` on a copy of real data.
6. Tag the release (`v<version>`).

## Running the backend locally

For development, run PostgreSQL in Docker and the API with Maven. To run the full stack as in production
(Docker Compose, HTTPS on https://localhost), see [deploy/README.md](deploy/README.md).

**1. Start PostgreSQL 18** (once; afterwards `docker start dsdms-db`). Same command in Git Bash and PowerShell:

```sh
docker run -d --name dsdms-db -p 5432:5432 -v dsdms-dev-pgdata:/var/lib/postgresql -e POSTGRES_DB=dsdms -e POSTGRES_USER=dsdms -e POSTGRES_PASSWORD=dsdms postgres:18
```

The data lives in the named volume `dsdms-dev-pgdata` (kept apart from the production volume `dsdms-pgdata`), so
it survives removing and re-creating the container. Postgres 18 keeps its data under `/var/lib/postgresql/18/docker`,
so the volume is mounted at `/var/lib/postgresql`, not the older `/var/lib/postgresql/data`.

**2. Start the API** on http://localhost:8080. Flyway creates the schema on first start.

Git Bash:

```sh
cd backend
export JAVA_HOME=/d/tools/jdk-25 PATH=/d/tools/jdk-25/bin:$PATH
export DB_URL=jdbc:postgresql://localhost:5432/dsdms DB_USER=dsdms DB_PASSWORD=dsdms \
       DSDMS_COOKIE_SECURE=false \
       DSDMS_ADMIN_USERNAME=admin DSDMS_ADMIN_PASSWORD='Change-me-now-1'
./mvnw spring-boot:run
```

PowerShell:

```powershell
cd backend
$env:JAVA_HOME = 'D:\tools\jdk-25'; $env:Path = "$env:JAVA_HOME\bin;$env:Path"
$env:DB_URL = 'jdbc:postgresql://localhost:5432/dsdms'; $env:DB_USER = 'dsdms'; $env:DB_PASSWORD = 'dsdms'
$env:DSDMS_COOKIE_SECURE = 'false'
$env:DSDMS_ADMIN_USERNAME = 'admin'; $env:DSDMS_ADMIN_PASSWORD = 'Change-me-now-1'
.\mvnw.cmd spring-boot:run
```

Maven needs `JAVA_HOME` pointing at JDK 25; change `D:\tools\jdk-25` to wherever JDK 25 is installed on your
machine. The settings last only for that terminal. To set `JAVA_HOME` once for your Windows user instead (new
terminals only; affects every tool that reads `JAVA_HOME`):
`[Environment]::SetEnvironmentVariable('JAVA_HOME', 'D:\tools\jdk-25', 'User')`.

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | yes | — | PostgreSQL connection |
| `DSDMS_ADMIN_USERNAME`, `DSDMS_ADMIN_PASSWORD` | on first start | — | Creates the first Management user when the database has no users; ignored afterwards. Startup fails if they are missing on an empty database. |
| `DSDMS_COOKIE_SECURE` | no | `true` | Set `false` for plain-HTTP local runs, otherwise cookies are marked Secure |
| `APP_TIMEZONE` | no | `Asia/Manila` | Business time zone |
| `DSDMS_SESSION_TIMEOUT` | no | `2h` | Session inactivity timeout |

**3. Try it.** `GET /actuator/health` and `GET /actuator/info` are public. The API uses a session cookie plus a
CSRF token: get the `XSRF-TOKEN` cookie from `GET /api/v1/auth/csrf`, then send it back in the `X-XSRF-TOKEN` header
on every POST/PUT. Login rotates the token, so re-read the cookie after logging in. The bootstrap admin must change
password before any other call works (`403 PASSWORD_CHANGE_REQUIRED`).

```sh
J=cookies.txt; tok() { grep XSRF-TOKEN $J | awk '{print $7}'; }
curl -s -c $J -b $J localhost:8080/api/v1/auth/csrf
curl -s -c $J -b $J -H "X-XSRF-TOKEN: $(tok)" -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"Change-me-now-1"}' localhost:8080/api/v1/auth/login
curl -s -c $J -b $J -H "X-XSRF-TOKEN: $(tok)" -H 'Content-Type: application/json' \
  -d '{"currentPassword":"Change-me-now-1","newPassword":"Another-pass-22"}' localhost:8080/api/v1/auth/change-password
curl -s -c $J -b $J localhost:8080/api/v1/users
```

Endpoint groups under `/api/v1`: `auth`, `users`, `prices`, `customers`, `stock`, `settings`, `orders`, `dashboard`
and `audit`. Every endpoint, its roles and its error codes are in [docs/design/05-api.md](docs/design/05-api.md).

To start over with an empty database (this deletes all local data): `docker rm -f dsdms-db`, then
`docker volume rm dsdms-dev-pgdata`, and repeat step 1.

**Run the tests** with `./mvnw verify` (PowerShell: `.\mvnw.cmd verify`) in `backend`, in a terminal where
`JAVA_HOME` is set as in step 2. It runs the unit tests and the integration tests (`*IT`) and packages the jar. Docker
must be running: Testcontainers starts its own PostgreSQL for the integration tests, so the `dsdms-db` container from
step 1 is not needed.

## Running the front end

Needs the backend running (see the section above) and Node 24 (`^24.15.0`). `frontend/.npmrc` sets
`engine-strict=true`, so `npm ci` refuses to run on any other Node version.

Git Bash:

```sh
cd frontend
export PATH=/d/PortableApps/node-v24.22.3-win-x64:$PATH
npm ci
npm start        # http://localhost:4200, proxies /api to localhost:8080
npx ng test --watch=false
```

PowerShell:

```powershell
cd frontend
$env:Path = "D:\PortableApps\node-v24.22.3-win-x64;$env:Path"
npm ci
npm start        # http://localhost:4200, proxies /api to localhost:8080
npx ng test --watch=false
```

Change `D:\PortableApps\node-v24.22.3-win-x64` to wherever Node 24 is installed on your machine; check with
`node -v`. The setting lasts only for that terminal.

End-to-end tests (Playwright) run against the dev server by default; how to run them, and why only against a test
database, is in [frontend/e2e/README.md](frontend/e2e/README.md).
