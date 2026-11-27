# DSDMS

Diesel Sales and Distribution Management System: Angular front end, Spring Boot REST API, PostgreSQL, shipped as Docker images.

Design documents: [docs/design/README.md](docs/design/README.md). Current status: [docs/STATUS.md](docs/STATUS.md).

## Development quick start

Requirements: JDK 25, Docker (Testcontainers starts PostgreSQL for the tests).

```sh
cd backend
./mvnw verify    # unit tests, integration tests (*IT), package
```

## Running the backend locally

Until the Compose stack exists (M0 Task 10), run PostgreSQL in Docker and the API with Maven.

**1. Start PostgreSQL 18** (once; afterwards `docker start dsdms-db`):

```sh
docker run -d --name dsdms-db -p 5432:5432 \
  -e POSTGRES_DB=dsdms -e POSTGRES_USER=dsdms -e POSTGRES_PASSWORD=dsdms postgres:18
```

**2. Start the API** on http://localhost:8080. Flyway creates the schema on first start.

Git Bash:

```sh
cd backend
export DB_URL=jdbc:postgresql://localhost:5432/dsdms DB_USER=dsdms DB_PASSWORD=dsdms \
       DSDMS_COOKIE_SECURE=false \
       DSDMS_ADMIN_USERNAME=admin DSDMS_ADMIN_PASSWORD='Change-me-now-1'
./mvnw spring-boot:run
```

PowerShell:

```powershell
cd backend
$env:DB_URL = 'jdbc:postgresql://localhost:5432/dsdms'; $env:DB_USER = 'dsdms'; $env:DB_PASSWORD = 'dsdms'
$env:DSDMS_COOKIE_SECURE = 'false'
$env:DSDMS_ADMIN_USERNAME = 'admin'; $env:DSDMS_ADMIN_PASSWORD = 'Change-me-now-1'
.\mvnw.cmd spring-boot:run
```

Maven needs `JAVA_HOME` pointing at JDK 25. On a machine whose default Java is older, set it first,
e.g. `export JAVA_HOME=/d/tools/jdk-25 PATH=/d/tools/jdk-25/bin:$PATH`.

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

Endpoints so far: `/api/v1/auth/{csrf,login,logout,me,change-password}` and `/api/v1/users` (list, create,
`PUT /{id}`, `POST /{id}/reset-password`). See [docs/design/05-api.md](docs/design/05-api.md).

To start over with an empty database: `docker rm -f dsdms-db` and repeat step 1.

## Running the front end

Needs the backend running (see the section above).

```
cd frontend
npm ci
npm start        # http://localhost:4200, proxies /api to localhost:8080
npx ng test --watch=false
```
