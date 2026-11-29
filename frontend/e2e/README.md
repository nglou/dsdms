# End-to-end tests (Playwright)

Browser flows against a running stack: manager creates a user, first-login password change and sign-out,
and the stale-tab reload after an upgrade (which also checks nothing is fetched from another host).

## 1. Start a stack

Either the dev stack (root `README.md`, "Running the backend locally" and "Running the front end"):

```sh
docker run -d --name dsdms-db -p 5432:5432 -v dsdms-dev-pgdata:/var/lib/postgresql -e POSTGRES_DB=dsdms -e POSTGRES_USER=dsdms -e POSTGRES_PASSWORD=dsdms postgres:18   # or: docker start dsdms-db
# backend (see root README for the env vars), then:
cd frontend && npm start          # http://localhost:4200
```

or the Compose stack (`deploy/README.md`, https://localhost, self-signed certificate; the config ignores HTTPS errors).

## 2. Create the manager user

The specs need an active MANAGEMENT user with no pending password change. On a fresh database the bootstrap
admin (`DSDMS_ADMIN_USERNAME` / `DSDMS_ADMIN_PASSWORD`) is created with a forced change, so change its password
once through the API (root `README.md`, step 3):

```sh
J=cookies.txt; tok() { grep XSRF-TOKEN $J | awk '{print $7}'; }
curl -s -c $J -b $J localhost:8080/api/v1/auth/csrf
curl -s -c $J -b $J -H "X-XSRF-TOKEN: $(tok)" -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"Change-me-now-1"}' localhost:8080/api/v1/auth/login
curl -s -c $J -b $J -H "X-XSRF-TOKEN: $(tok)" -H 'Content-Type: application/json' \
  -d '{"currentPassword":"Change-me-now-1","newPassword":"<your password>"}' localhost:8080/api/v1/auth/change-password
```

On the Compose stack use `https://localhost/api/...` with `curl -k` (cookies are Secure, so keep the cookie jar).
Any existing MANAGEMENT user without a pending password change also works.

## 3. Run

```sh
cd frontend
npx playwright install chromium        # once
E2E_BASE_URL=http://localhost:4200 E2E_MANAGER_USER=admin E2E_MANAGER_PASSWORD='<your password>' npm run e2e
```

`E2E_BASE_URL` defaults to `https://localhost`. Each run creates users named `e2e-<timestamp>`, so it works on
any database; the users are left behind (deactivate them in the Users page if they bother you).
Failures keep a trace under `test-results/` (`npx playwright show-trace <trace.zip>`).

The stale-tab spec fails `chunk-*.js` requests; both `ng build` and `ng serve` name lazy chunks that way.
