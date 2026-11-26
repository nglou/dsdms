# M0 Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployable DSDMS skeleton (version `0.1.0`): login, user management, role-based app shell, audit logging, and Docker images that install fresh and upgrade the database automatically.

**Architecture:** Spring Boot REST API (package-by-feature) with server-side sessions stored in PostgreSQL, Flyway migrations run at startup. Angular SPA served by nginx, which also proxies `/api` to the backend so UI and API share one origin. Three-container Docker Compose stack (frontend, backend, db).

**Tech Stack (D23):** Java 25, Spring Boot 4.1.x (WebMVC, Security, Data JPA, Validation, Actuator, Session JDBC, Flyway), PostgreSQL 18, Maven, JUnit + Testcontainers 2; Angular 22.x + Angular Material (Vitest test runner, zoneless; the `ng new` defaults), Node 24 LTS; nginx (stable-alpine); Docker Compose v2.

**Version check at Task 1:** take the latest patch of each line above. Spring Boot 4 moved several features into separate modules and starters (e.g. `spring-boot-starter-flyway`, `spring-boot-starter-session-jdbc`, per-module test starters), uses Jackson 3 (`tools.jackson.*`) and Spring Security 7; check starter names and test-client setup against the Boot 4.1 reference docs instead of 3.x habits.

**Spec:** `docs/design/` — especially `06-architecture.md`, `02-roles.md`, `03-data-model.md` §2 and §8, `04-screens.md` (S1, S2), `05-api.md` (Auth & users), `07-milestones.md` (M0).

## Global Constraints

- Repo layout: `backend/`, `frontend/`, `deploy/`, `docs/` at the root (`07-milestones.md` M0).
- Base Java package: `com.dsdms` (builder's call). Package by feature: `auth`, `user`, `audit`, `common` in M0.
- API base path `/api/v1`; errors are RFC 7807 problem details with an extra `code` field (`05-api.md`).
- Roles exactly: `SALES`, `DELIVERY`, `PAYMENTS`, `INVENTORY`, `MANAGEMENT`. MANAGEMENT can do everything.
- Every table has `id bigint generated always as identity`, `created_at timestamptz`, `created_by bigint`, `updated_at timestamptz`, `updated_by bigint`, `version int` — except join/log tables (`user_role`, `audit_log`, Spring Session tables) (`03-data-model.md` conventions).
- Enums stored as `text` + `CHECK` constraints, not PG enum types.
- Migrations: `backend/src/main/resources/db/migration/V<n>__<desc>.sql`; never edited after release.
- Passwords: bcrypt. Password policy (D24), one `PasswordPolicy` component used by change-password, create user and reset password: at least 8 characters, not equal to the username, not on the bundled common-password list (case-insensitive); no character-class rules. Failure → 400 `WEAK_PASSWORD` with a `detail` saying which rule failed. Usernames stored trimmed and lower-cased; unique.
- Session: logged out after `DSDMS_SESSION_TIMEOUT` of inactivity (default `2h`, D24).
- Business date: `LocalDate.now(ZoneId.of(app.timezone))`; never the JVM default zone. Default zone `Asia/Manila`; `.env.example` sets `APP_TIMEZONE=Asia/Manila`. UI shows timestamps in `Asia/Manila`.
- Session cookie: HttpOnly, SameSite=Strict, `Secure` controlled by `DSDMS_COOKIE_SECURE` (default `true`). CSRF via `XSRF-TOKEN` cookie / `X-XSRF-TOKEN` header.
- Admin bootstrap env vars: `DSDMS_ADMIN_USERNAME`, `DSDMS_ADMIN_PASSWORD`. Bootstrapped user has role MANAGEMENT and must change password at first login.
- Other env vars: `DB_URL`, `DB_USER`, `DB_PASSWORD`, `APP_TIMEZONE`, `DSDMS_SESSION_TIMEOUT`.
- Version: `0.1.0`, shared by front end and back end; shown in UI footer and `/actuator/info`.
- Images: `dsdms-frontend:<version>`, `dsdms-backend:<version>`, `postgres:18`; data volume `dsdms-pgdata`.
- Users are deactivated, never deleted.
- Server OS is Linux or Windows (D21): every operator script has a bash (`.sh`) and PowerShell 5.1-compatible (`.ps1`) version; `.gitattributes` forces `*.sh` to LF; database dumps use `pg_dump -f /backups/...` inside the container, never shell redirection.

## Review Focus

1. **Locking everyone out:** deactivating, or removing MANAGEMENT from, the last active Management user must be refused (409 `LAST_MANAGER`). → Task 6.
2. **Deactivated user still logged in:** deactivating a user (or resetting their password) must end their existing sessions immediately. → Task 6.
3. **Bootstrap vars left in `.env` after go-live:** on later restarts with users present, bootstrap must do nothing — never reset the admin's password. → Task 4.
4. **Username look-alikes:** `" Admin "` and `"admin"` are the same user for login and for uniqueness. → Task 4 and Task 6.
5. **Upgrade with real data:** a new image with a new migration must keep existing users, sessions table and audit rows. → Task 11.

---

### Task 1: Repository and backend skeleton

**Files:**
- Create: `.gitignore`, `.gitattributes` (`* text=auto`, `*.sh text eol=lf`, `*.ps1 text eol=crlf`), `README.md` (root: what DSDMS is, link to `docs/design/README.md`, dev quick start), `CHANGELOG.md`
- Create: `backend/pom.xml`, `backend/src/main/java/com/dsdms/DsdmsApplication.java`
- Create: `backend/src/main/resources/application.yml`, `backend/src/main/resources/db/migration/V1__baseline.sql` (empty comment-only placeholder, filled in Task 2)
- Test: `backend/src/test/java/com/dsdms/support/IntegrationTest.java` (abstract base), `backend/src/test/java/com/dsdms/ApplicationSmokeIT.java`

**Interfaces:**
- Produces: `abstract class IntegrationTest` — `@SpringBootTest(webEnvironment = RANDOM_PORT)`, a static `PostgreSQLContainer("postgres:18")` (Testcontainers 2 package `org.testcontainers.postgresql`) with `@ServiceConnection`, and an HTTP test client field `rest` (Boot 4: `RestTestClient` via `@AutoConfigureRestTestClient`, or `TestRestTemplate` from `spring-boot-resttestclient`; pick one per the 4.1 docs and keep cookies between calls so session tests work). All later backend integration tests extend it.
- Produces: config properties `app.timezone` (from `APP_TIMEZONE`, default `Asia/Manila` — D20), `app.cookie-secure` (from `DSDMS_COOKIE_SECURE`, default `true`), `app.admin.username`, `app.admin.password`.

- [ ] **Step 1:** `git init` at `D:\projects\dsdms`; `.gitignore` covers `target/`, `node_modules/`, `dist/`, `.angular/`, `.env`, IDE folders. Commit existing `docs/`.
- [ ] **Step 2: Write the failing test** `ApplicationSmokeIT`:
  - `healthIsUp()`: `GET /actuator/health` → 200, body `status == "UP"`.
  - `infoShowsVersion()`: `GET /actuator/info` → `build.version == "0.1.0"`.
- [ ] **Step 3:** Run `cd backend && ./mvnw verify` → FAIL (no app).
- [ ] **Step 4:** Create `pom.xml` (groupId `com.dsdms`, artifactId `dsdms-backend`, version `0.1.0`, Spring Boot parent 4.1.x, Java 25, starters for the Tech Stack list plus `flyway-database-postgresql`, `postgresql`, `spring-boot-testcontainers`, `testcontainers-postgresql`, matching test starters; `spring-boot-maven-plugin` with `build-info` goal; failsafe runs `*IT`). Add Maven wrapper. `application.yml`: datasource from `DB_URL`/`DB_USER`/`DB_PASSWORD`, `spring.jpa.hibernate.ddl-auto=validate`, `spring.jpa.open-in-view=false`, actuator exposes `health,info`, `server.servlet.context-path` unset (API paths carry `/api/v1` themselves).
- [ ] **Step 5:** Run `./mvnw verify` → PASS.
- [ ] **Step 6:** Commit `chore: backend skeleton with health and version`.

---

### Task 2: Baseline schema (V1)

**Files:**
- Modify: `backend/src/main/resources/db/migration/V1__baseline.sql`
- Test: `backend/src/test/java/com/dsdms/migration/BaselineSchemaIT.java`

**Interfaces:**
- Produces tables (exact columns, per `03-data-model.md` §2, §8):
  - `app_user(id, username text not null unique, password_hash text not null, full_name text not null, active boolean not null default true, must_change_password boolean not null default false, last_login_at timestamptz, created_at, created_by, updated_at, updated_by, version int not null default 0)`; `CHECK (username = lower(btrim(username)))`.
  - `user_role(user_id bigint references app_user, role text not null, primary key(user_id, role))`; `CHECK (role in ('SALES','DELIVERY','PAYMENTS','INVENTORY','MANAGEMENT'))`.
  - `audit_log(id, entity_type text not null, entity_id bigint not null, action text not null, changed_by bigint references app_user, changed_at timestamptz not null default now(), before jsonb, after jsonb)`; index on `(entity_type, entity_id)` and on `changed_at`.
  - `number_sequence(prefix text, seq_date date, last_value int not null, primary key(prefix, seq_date))`.
  - Spring Session JDBC tables `spring_session`, `spring_session_attributes` (copy the PostgreSQL schema shipped in `spring-session-jdbc` jar, `org/springframework/session/jdbc/schema-postgresql.sql`). Set `spring.session.jdbc.initialize-schema=never`.
  - `created_by`/`updated_by` are nullable FKs to `app_user` (bootstrap user has none).

- [ ] **Step 1: Write the failing test** `BaselineSchemaIT` (uses `JdbcTemplate`):
  - `allBaselineTablesExist()`: `information_schema.tables` contains the six tables above.
  - `rejectsUnknownRole()`: insert into `user_role` with role `'ADMIN'` → `DataIntegrityViolationException`.
  - `rejectsNonNormalizedUsername()`: insert `app_user` with username `'Admin'` → `DataIntegrityViolationException`.
  - `flywayHistoryHasV1()`: `flyway_schema_history` has a successful row with version `'1'`.
- [ ] **Step 2:** Run `./mvnw verify -Dit.test=BaselineSchemaIT` → FAIL.
- [ ] **Step 3:** Write `V1__baseline.sql` as specified.
- [ ] **Step 4:** Run → PASS. Run full `./mvnw verify` → PASS (JPA validate still passes: no entities yet).
- [ ] **Step 5:** Commit `feat(db): V1 baseline schema for users, roles, audit, sessions`.

---

### Task 3: Common plumbing — errors, business clock, audit service

**Files:**
- Create: `backend/src/main/java/com/dsdms/common/ApiException.java`, `common/GlobalExceptionHandler.java`, `common/BusinessClock.java`, `common/AuditableEntity.java`
- Create: `backend/src/main/java/com/dsdms/audit/AuditLog.java` (entity), `audit/AuditLogRepository.java`, `audit/AuditService.java`, `audit/CurrentUserProvider.java`
- Test: `backend/src/test/java/com/dsdms/common/BusinessClockTest.java`, `common/GlobalExceptionHandlerIT.java` (with a test-only controller under `src/test`), `audit/AuditServiceIT.java`

**Interfaces:**
- Produces: `class ApiException extends RuntimeException` — `ApiException(HttpStatus status, String code, String detail)`; getters `status()`, `code()`.
- Produces: `GlobalExceptionHandler` maps:
  - `ApiException` → its status, problem `{type:"about:blank", title, status, detail, code}`.
  - `MethodArgumentNotValidException` → 400, `code="VALIDATION_FAILED"`, plus `errors: [{field, message}]`.
  - `ObjectOptimisticLockingFailureException` → 409, `code="STALE_VERSION"`.
  - `AccessDeniedException` → 403, `code="FORBIDDEN"`.
  - any other `Exception` → 500, `code="INTERNAL_ERROR"`, generic detail, no stack trace or exception message in body; logged at ERROR.
- Produces: `BusinessClock` bean — `LocalDate today()`, `Instant now()`; built from `java.time.Clock` bean + `app.timezone`. Tests inject a fixed `Clock`.
- Produces: `@MappedSuperclass AuditableEntity` — `id`, `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `@Version version`; filled by Spring Data JPA auditing (`AuditorAware<Long>` from `CurrentUserProvider`).
- Produces: `interface CurrentUserProvider { Optional<Long> currentUserId(); }` — implementation reads the Spring Security principal (Task 5 supplies the principal type; until then returns empty).
- Produces: `AuditService.record(String entityType, Long entityId, String action, Object before, Object after)` — serializes before/after with Jackson 3 (`tools.jackson.databind`) to `jsonb`; `changedBy` from `CurrentUserProvider`; joins the caller's transaction (`Propagation.MANDATORY`).

- [ ] **Step 1: Write failing tests:**
  - `BusinessClockTest.todayUsesConfiguredZoneNotUtc()`: fixed clock at `2026-11-26T17:30:00Z`, zone `Asia/Manila` → `today() == 2026-11-27`; zone `UTC` → `2026-11-26`.
  - `GlobalExceptionHandlerIT.apiExceptionBecomesProblem()`: test endpoint throws `ApiException(CONFLICT,"DEMO","x")` → 409, `code=="DEMO"`, `detail=="x"`.
  - `…validationErrorListsFields()`: POST `{}` to test endpoint with `@NotBlank name` → 400, `code=="VALIDATION_FAILED"`, `errors[0].field=="name"`.
  - `…unexpectedErrorHidesDetails()`: endpoint throws `IllegalStateException("secret")` → 500, body does not contain `"secret"`.
  - `AuditServiceIT.recordsBeforeAndAfterAsJson()`: within a transaction record `("TEST",1,"UPDATE",Map.of("a",1),Map.of("a",2))` → row exists with `after->>'a' = '2'`.
  - `…requiresTransaction()`: calling outside a transaction → `IllegalTransactionStateException`.
- [ ] **Step 2:** Run → FAIL. (Security is not added yet, so test endpoints are reachable; Task 5 permits them explicitly in tests.)
- [ ] **Step 3:** Implement as specified in Interfaces.
- [ ] **Step 4:** Run `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(common): problem-detail errors, business clock, audit service`.

---

### Task 4: User domain and admin bootstrap

**Files:**
- Create: `backend/src/main/java/com/dsdms/user/AppUser.java`, `user/Role.java`, `user/AppUserRepository.java`, `user/UsernameNormalizer.java`, `user/PasswordPolicy.java`, `user/AdminBootstrap.java`
- Create: `backend/src/main/resources/security/common-passwords.txt` (about 10,000 most common passwords from an MIT-licensed list, e.g. SecLists; source and licence noted in a header comment)
- Test: `backend/src/test/java/com/dsdms/user/UsernameNormalizerTest.java`, `user/PasswordPolicyTest.java`, `user/AdminBootstrapIT.java`

**Interfaces:**
- Produces: `enum Role { SALES, DELIVERY, PAYMENTS, INVENTORY, MANAGEMENT }`.
- Produces: `AppUser extends AuditableEntity` — `username`, `passwordHash`, `fullName`, `active`, `mustChangePassword`, `lastLoginAt`, `Set<Role> roles` (`@ElementCollection` on `user_role`, `@Enumerated(STRING)`).
- Produces: `AppUserRepository` — `Optional<AppUser> findByUsername(String normalized)`, `long countByActiveTrueAndRolesContaining(Role role)`.
- Produces: `UsernameNormalizer.normalize(String raw) -> String` — trim + lower-case (`Locale.ROOT`); throws `ApiException(400,"INVALID_USERNAME",…)` if result empty or not matching `^[a-z0-9._-]{3,50}$`.
- Produces: `PasswordEncoder` bean (`BCryptPasswordEncoder`).
- Produces: `PasswordPolicy.check(String username, String password)` — throws `ApiException(400,"WEAK_PASSWORD",…)` if shorter than 8, equal to the username (case-insensitive), or on the common list (case-insensitive, list loaded once at startup). Not applied to the bootstrap password (that user must change it at first login anyway).
- Produces: `AdminBootstrap implements ApplicationRunner`: if `appUserRepository.count() == 0` → requires `app.admin.username` and `app.admin.password` (else fail startup with message `"No users exist. Set DSDMS_ADMIN_USERNAME and DSDMS_ADMIN_PASSWORD to create the first Management user."`); creates user with full name `"Administrator"`, role MANAGEMENT, `mustChangePassword=true`, writes audit `("USER", id, "BOOTSTRAP", null, {username, roles})`. If users exist → does nothing, regardless of env vars.

- [ ] **Step 1: Write failing tests:**
  - `UsernameNormalizerTest.trimsAndLowercases()`: `" Admin "` → `"admin"`.
  - `…rejectsBlankAndBadChars()`: `"  "`, `"a b"`, `"ab"` → `ApiException` with code `INVALID_USERNAME`.
  - `PasswordPolicyTest`: `"short7!"` → `WEAK_PASSWORD`; `"password1"`, `"12345678"`, `"PASSWORD1"` → `WEAK_PASSWORD`; `"alice123"` for user `alice123` → `WEAK_PASSWORD`; `"Diesel-Truck-42"` → OK.
  - `AdminBootstrapIT.createsManagerOnEmptyDatabase()`: with props `admin.username=" Boss "`, `admin.password="Start12345"` → one user `boss`, roles `[MANAGEMENT]`, `mustChangePassword==true`, password matches via encoder, one audit row action `BOOTSTRAP`.
  - `…doesNothingWhenUsersExist()` (Review Focus 3): pre-insert user `boss` with a known hash; run bootstrap with a different password → hash unchanged, user count unchanged.
  - `…failsWithClearMessageWhenVarsMissing()`: empty DB, no props → runner throws `IllegalStateException` whose message contains `DSDMS_ADMIN_USERNAME`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement as specified. Bootstrap test props are set per test class (`@TestPropertySource`); the shared `IntegrationTest` base sets valid admin props so other tests start.
- [ ] **Step 4:** Run `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(user): user entity, username rules, first-admin bootstrap`.

---

### Task 5: Authentication — session login, logout, me, change password

**Files:**
- Create: `backend/src/main/java/com/dsdms/auth/SecurityConfig.java`, `auth/AuthController.java`, `auth/AuthService.java`, `auth/DsdmsUserDetailsService.java`, `auth/DsdmsPrincipal.java`, `auth/PasswordChangeRequiredFilter.java`, `auth/dto/LoginRequest.java`, `auth/dto/MeResponse.java`, `auth/dto/ChangePasswordRequest.java`
- Modify: `audit/CurrentUserProvider` implementation to read `DsdmsPrincipal`; `application.yml` (session store `jdbc`, `server.servlet.session.timeout: ${DSDMS_SESSION_TIMEOUT:2h}` — inactivity timeout, D24).
- Test: `backend/src/test/java/com/dsdms/auth/AuthIT.java`; helper `support/LoginHelper.java` (logs in through the API, returns a client holding session + XSRF cookies).

**Interfaces:**
- Produces endpoints (`05-api.md`):
  - `POST /api/v1/auth/login` `{username, password}` → 200 `MeResponse`; sets session cookie. Bad username/password or inactive user → 401 `code="BAD_CREDENTIALS"` (same message for all three). Updates `lastLoginAt`; audit `("USER", id, "LOGIN", null, null)`.
  - `POST /api/v1/auth/logout` → 204; session invalidated.
  - `GET /api/v1/auth/me` → 200 `MeResponse` or 401 `code="UNAUTHENTICATED"`.
  - `POST /api/v1/auth/change-password` `{currentPassword, newPassword}` → 204; wrong current → 400 `code="BAD_CURRENT_PASSWORD"`; new fails `PasswordPolicy` or equals current → 400 `code="WEAK_PASSWORD"`; clears `mustChangePassword`; audit `PASSWORD_CHANGE` (no hashes in before/after).
  - `GET /api/v1/auth/csrf` → 204, ensures the `XSRF-TOKEN` cookie is set (Angular calls it on startup).
- Produces: `record MeResponse(Long id, String username, String fullName, Set<Role> roles, boolean mustChangePassword)`.
- Produces: `DsdmsPrincipal` (implements `UserDetails`) carrying `userId`; authorities `ROLE_<role>`.
- Produces: method security enabled (`@EnableMethodSecurity`); helper annotation `@PreAuthorize("hasRole('MANAGEMENT')")` used by later tasks.
- Produces: `PasswordChangeRequiredFilter`: when the logged-in user has `mustChangePassword`, every `/api/**` request except `/auth/me`, `/auth/logout`, `/auth/change-password`, `/auth/csrf` → 403 `code="PASSWORD_CHANGE_REQUIRED"`.
- Security rules: `/actuator/health`, `/actuator/info`, `/api/v1/auth/login`, `/api/v1/auth/csrf` public; everything else authenticated. CSRF: `CookieCsrfTokenRepository.withHttpOnlyFalse()`, required on all state-changing requests including login. Unauthenticated → 401 problem JSON (no redirect, no basic-auth popup). Session cookie name `DSDMS_SESSION`, HttpOnly, SameSite=Strict, `Secure` = `app.cookie-secure`.

- [ ] **Step 1: Write failing tests** (`AuthIT`, seeded user `alice`/`Password1!`, roles `[SALES]`):
  - `loginReturnsMeAndSetsSessionCookie()`: 200, `username=="alice"`, `Set-Cookie` contains `DSDMS_SESSION` and `HttpOnly` and `SameSite=Strict`.
  - `loginIsCaseAndSpaceInsensitiveOnUsername()` (Review Focus 4): username `" ALICE "` → 200.
  - `wrongPasswordUnknownUserAndInactiveUserLookIdentical()`: all three → 401, same `code` and `detail`.
  - `meWithoutSessionIs401()`.
  - `logoutEndsSession()`: after logout, `GET /me` with old cookie → 401.
  - `postWithoutCsrfIsRejected()`: login without `X-XSRF-TOKEN` → 403.
  - `mustChangePasswordBlocksOtherApis()`: user with flag → `GET /api/v1/users` 403 `PASSWORD_CHANGE_REQUIRED`; `GET /me` 200; after change-password, `GET /me` shows `mustChangePassword==false`.
  - `changePasswordRejectsWrongCurrentAndWeakNew()`: codes `BAD_CURRENT_PASSWORD`, `WEAK_PASSWORD` (7 chars; `password1`; and same as current).
  - `auditRecordsLoginWithUser()`: audit row `LOGIN` with `changed_by == alice.id`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement per Interfaces. Login authenticates via `AuthenticationManager` and stores the `SecurityContext` in the session explicitly (`HttpSessionSecurityContextRepository`); rotate session id on login.
- [ ] **Step 4:** Run `./mvnw verify` → PASS (update Task 3's test controller tests to log in or be permitted under a test-only security rule).
- [ ] **Step 5:** Commit `feat(auth): session login, logout, me, change password, CSRF`.

---

### Task 6: User management API

**Files:**
- Create: `backend/src/main/java/com/dsdms/user/UserController.java`, `user/UserService.java`, `user/dto/UserResponse.java`, `user/dto/CreateUserRequest.java`, `user/dto/UpdateUserRequest.java`, `user/dto/ResetPasswordRequest.java`
- Test: `backend/src/test/java/com/dsdms/user/UserManagementIT.java`

**Interfaces:**
- Consumes: `AppUserRepository`, `UsernameNormalizer`, `PasswordEncoder`, `AuditService`, `ApiException`.
- Produces endpoints, all `@PreAuthorize("hasRole('MANAGEMENT')")`:
  - `GET /api/v1/users?q=&active=` → page of `UserResponse` sorted by username.
  - `POST /api/v1/users` `CreateUserRequest(username, fullName, Set<Role> roles, String initialPassword)` → 201 `UserResponse`; new users have `mustChangePassword=true`; `initialPassword` must pass `PasswordPolicy` (400 `WEAK_PASSWORD`); duplicate (after normalizing) → 409 `code="USERNAME_TAKEN"`; empty roles → 400 `VALIDATION_FAILED`.
  - `PUT /api/v1/users/{id}` `UpdateUserRequest(fullName, Set<Role> roles, boolean active, int version)` → 200; stale version → 409 `STALE_VERSION`. Username is not editable.
  - `POST /api/v1/users/{id}/reset-password` `ResetPasswordRequest(newPassword)` → 204; `newPassword` must pass `PasswordPolicy`; sets `mustChangePassword=true`.
- Produces: `record UserResponse(Long id, String username, String fullName, Set<Role> roles, boolean active, boolean mustChangePassword, Instant lastLoginAt, int version)`.
- Rules:
  - Refuse any update that would leave zero active users holding MANAGEMENT → 409 `code="LAST_MANAGER"` (Review Focus 1). Check under a lock (`SELECT … FOR UPDATE` on the active MANAGEMENT users) so two simultaneous demotions can't both pass.
  - On deactivate or reset-password, delete the user's sessions via `FindByIndexNameSessionRepository.findByPrincipalName(username)` (Review Focus 2).
  - Audit actions `CREATE`, `UPDATE`, `RESET_PASSWORD`, with before/after of `{username, fullName, roles, active}` (never hashes).

- [ ] **Step 1: Write failing tests** (`UserManagementIT`, manager `boss` logged in):
  - `nonManagerGets403()`: `alice` (SALES) → `GET /users` 403 `FORBIDDEN`.
  - `createsUserWithNormalizedNameAndForcedPasswordChange()`: username `" Bob "` → `bob`, `mustChangePassword==true`.
  - `duplicateUsernameDifferentCaseIs409()` (Review Focus 4): create `"BOB"` after `bob` → 409 `USERNAME_TAKEN`.
  - `cannotDeactivateLastManager()`: `boss` deactivates self → 409 `LAST_MANAGER`.
  - `cannotRemoveManagementRoleFromLastManager()`: roles `[SALES]` on `boss` → 409 `LAST_MANAGER`.
  - `canDemoteManagerWhenAnotherRemains()`: create second manager, demote `boss` → 200.
  - `deactivatingUserKillsTheirSession()`: `alice` logged in in a second client; `boss` deactivates `alice`; alice's `GET /me` → 401.
  - `resetPasswordKillsSessionAndForcesChange()`: alice's session → 401; alice logs in with new password → `mustChangePassword==true`.
  - `staleVersionIs409()`.
  - `auditRowsHaveNoPasswordHashes()`: no `audit_log.after` text contains `$2a$`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement per Interfaces.
- [ ] **Step 4:** Run `./mvnw verify` → PASS.
- [ ] **Step 5:** Commit `feat(user): user management API with last-manager guard`.

---

### Task 7: Angular skeleton, auth flow, login and change-password screens

**Files:**
- Create: `frontend/` via `ng new frontend --routing --style=scss --skip-git` (Angular 22 defaults: standalone, zoneless, Vitest) then `ng add @angular/material`
- Create: `frontend/proxy.conf.json` (`/api` and `/actuator` → `http://localhost:8080`), `frontend/src/environments/version.ts` (generated at build from `package.json` version `0.1.0`)
- Create: `frontend/src/app/core/auth.service.ts`, `core/auth.guard.ts`, `core/role.guard.ts`, `core/http-error.interceptor.ts`, `core/models.ts`
- Create: `frontend/src/app/features/login/login.page.ts|html|scss`, `features/change-password/change-password.page.ts|html|scss`
- Test: `*.spec.ts` beside each of the above

**Interfaces:**
- Produces `core/models.ts`: `type Role = 'SALES'|'DELIVERY'|'PAYMENTS'|'INVENTORY'|'MANAGEMENT'`; `interface Me { id: number; username: string; fullName: string; roles: Role[]; mustChangePassword: boolean }`; `interface Problem { status: number; code: string; detail: string; errors?: {field: string; message: string}[] }`.
- Produces `AuthService` (root): `me: Signal<Me | null>`; `init(): Promise<void>` (calls `/auth/csrf` then `/auth/me`, sets `me` or null; used in `APP_INITIALIZER`/`provideAppInitializer`); `login(username, password): Observable<Me>`; `logout(): Observable<void>`; `changePassword(current, next): Observable<void>`; `hasRole(...roles: Role[]): boolean` (true if user has any listed role or MANAGEMENT).
- Produces `authGuard`: not logged in → `/login?returnUrl=…`; logged in with `mustChangePassword` → `/change-password`.
- Produces `roleGuard(roles: Role[])`: lacks role → `/` with snackbar "You don't have access to that page."
- Produces `httpErrorInterceptor`: 401 (except on `/auth/me` and `/auth/login`) → clear `me`, go to `/login`; 403 `PASSWORD_CHANGE_REQUIRED` → `/change-password`; other errors → `MatSnackBar` with `problem.detail` (fallback "Something went wrong. Please try again."). Passes the error on so pages can show field errors.
- CSRF: `provideHttpClient(withXsrfConfiguration({cookieName:'XSRF-TOKEN', headerName:'X-XSRF-TOKEN'}))`.
- Login page (S1): username, password, "Sign in"; shows `detail` from 401 under the form; on success → `returnUrl` or `/`.
- Change-password page: current, new, confirm; client checks new ≥ 8 chars and confirm matches (the common-password check is server-only); shows server `WEAK_PASSWORD`/`BAD_CURRENT_PASSWORD` messages inline.

- [ ] **Step 1: Write failing specs:**
  - `auth.service.spec`: `init()` with `/me` 401 → `me()` null; with 200 → populated. `hasRole('SALES')` true for a MANAGEMENT-only user.
  - `auth.guard.spec`: null `me` → `UrlTree` `/login?returnUrl=%2Fusers`; `mustChangePassword` → `/change-password`.
  - `role.guard.spec`: SALES user on `['MANAGEMENT']` route → `UrlTree('/')`.
  - `http-error.interceptor.spec`: 401 on `/api/v1/users` → navigates `/login`; 403 with code `PASSWORD_CHANGE_REQUIRED` → `/change-password`; 500 → snackbar opened with detail.
  - `login.page.spec`: submit calls `login` with form values; 401 shows the server `detail`.
  - `change-password.page.spec`: mismatched confirm disables submit; server `WEAK_PASSWORD` shown inline.
- [ ] **Step 2:** Run `cd frontend && npx ng test --watch=false` → FAIL.
- [ ] **Step 3:** Implement per Interfaces.
- [ ] **Step 4:** Run `npx ng test --watch=false` → PASS; `npx ng build` → succeeds.
- [ ] **Step 5:** Commit `feat(frontend): angular skeleton, login and change password`.

---

### Task 8: App shell — role-based menu, footer version, home placeholder

**Files:**
- Create: `frontend/src/app/shell/shell.component.ts|html|scss`, `shell/menu.ts`, `frontend/src/app/features/home/home.page.ts|html`
- Modify: `frontend/src/app/app.routes.ts`
- Test: `shell/shell.component.spec.ts`, `shell/menu.spec.ts`

**Interfaces:**
- Produces `menu.ts`: `interface MenuItem { label: string; path: string; icon: string; roles: Role[] }`; `const MENU: MenuItem[]` — M0 contains `Home` (`/`, all roles) and `Users` (`/users`, `['MANAGEMENT']`). Later milestones append entries here. `visibleMenu(me: Me): MenuItem[]`.
- Shell layout (`04-screens.md` layout): top bar with app name "DSDMS", user's full name, "Change password" and "Log out"; left side nav from `visibleMenu`; footer `DSDMS v0.1.0`. Tablet width collapses the side nav into a toggle.
- Routes: `/login`, `/change-password` outside the shell; everything else child of the shell under `authGuard`; `/users` also `roleGuard(['MANAGEMENT'])`; `**` → `/`.
- Home page: "Welcome, {fullName}" and a note that dashboard tiles arrive in M1.

- [ ] **Step 1: Write failing specs:**
  - `menu.spec`: SALES user → only `Home`; MANAGEMENT → `Home`, `Users`.
  - `shell.component.spec`: renders user's full name and footer text `DSDMS v0.1.0`; clicking "Log out" calls `AuthService.logout` then navigates `/login`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement per Interfaces.
- [ ] **Step 4:** Run `npx ng test --watch=false` → PASS.
- [ ] **Step 5:** Commit `feat(frontend): app shell with role-based menu`.

---

### Task 9: Users screen (S2)

**Files:**
- Create: `frontend/src/app/features/users/users.api.ts`, `users/users.page.ts|html|scss`, `users/user-dialog.component.ts|html`, `users/reset-password-dialog.component.ts|html`
- Test: `users/users.page.spec.ts`, `users/user-dialog.component.spec.ts`

**Interfaces:**
- Consumes: Task 6 endpoints and `UserResponse`.
- Produces `UsersApi`: `list(q?: string, active?: boolean): Observable<Page<UserResponse>>`, `create(req)`, `update(id, req)`, `resetPassword(id, newPassword)`; `interface Page<T> { content: T[]; totalElements: number; number: number; size: number }` added to `core/models.ts`.
- Page: search box, "Active only" toggle (default on), table columns Username, Full name, Roles (chips), Active, Last login; row actions Edit, Reset password; "+ New user" button.
- User dialog: create mode (username, full name, roles as checkboxes — at least one required, initial password) / edit mode (username read-only, full name, roles, active toggle). Sends `version` on update. Shows `USERNAME_TAKEN` on the username field; `LAST_MANAGER` as dialog error "At least one active Management user must remain."; `STALE_VERSION` as "Someone else changed this user. Reload and try again."

- [ ] **Step 1: Write failing specs:**
  - `users.page.spec`: renders rows from mocked `list`; role chips shown; "+ New user" opens dialog.
  - `user-dialog.component.spec`: submit disabled with no role ticked; `USERNAME_TAKEN` error shown on username field; `LAST_MANAGER` message text exactly as above; update request includes `version`.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement per Interfaces.
- [ ] **Step 4:** Run `npx ng test --watch=false` → PASS.
- [ ] **Step 5:** Commit `feat(frontend): user management screen`.

---

### Task 10: Docker images and Compose stack

**Files:**
- Create: `backend/Dockerfile` (stage 1 `maven:3.9-eclipse-temurin-25` runs `./mvnw -DskipTests package`; stage 2 `eclipse-temurin:25-jre-alpine`, non-root user, `HEALTHCHECK` on `/actuator/health`)
- Create: `frontend/Dockerfile` (stage 1 `node:24-alpine` `npm ci && npx ng build`; stage 2 `nginx:stable-alpine` with built files and config)
- Create: `frontend/nginx/default.conf.template`, `frontend/nginx/entrypoint-certs.sh`
- Create: `deploy/docker-compose.yml`, `deploy/.env.example`, `deploy/README.md` (install, first login, upgrade, backup)
- Create: `deploy/smoke-test.sh` (bash; uses `curl`), `deploy/smoke-test.ps1` (Windows PowerShell 5.1; `Invoke-WebRequest` with a `WebSession`, accepts the self-signed certificate)

**Interfaces:**
- nginx: listens 80 (redirect to 443) and 443; serves SPA with `try_files $uri /index.html`; proxies `/api/` and `/actuator/health`, `/actuator/info` to `http://backend:8080`; sets `X-Forwarded-Proto`. `entrypoint-certs.sh`: if `/etc/nginx/certs/tls.crt` and `tls.key` are missing, generates a self-signed pair (`openssl req -x509 -nodes -days 825 -subj "/CN=dsdms"`) into that path; a mounted folder `./certs` overrides it (`06-architecture.md` §4).
- Backend honours forwarded headers (`server.forward-headers-strategy=native`).
- `docker-compose.yml` services (`06-architecture.md` §5):
  - `db`: `postgres:18`, env `POSTGRES_DB=dsdms`, `POSTGRES_USER`, `POSTGRES_PASSWORD` from `.env`; volumes `dsdms-pgdata:/var/lib/postgresql` (the postgres 18 image keeps data under `/var/lib/postgresql/18/docker`; mounting the old `/data` path would lose data) and `./backups:/backups`; healthcheck `pg_isready -U $POSTGRES_USER -d dsdms`.
  - `backend`: `image: dsdms-backend:${DSDMS_VERSION}`; `depends_on: db: condition: service_healthy`; env `DB_URL=jdbc:postgresql://db:5432/dsdms`, `DB_USER`, `DB_PASSWORD`, `APP_TIMEZONE`, `DSDMS_COOKIE_SECURE`, `DSDMS_SESSION_TIMEOUT`, `DSDMS_ADMIN_USERNAME`, `DSDMS_ADMIN_PASSWORD`; no published ports.
  - `frontend`: `image: dsdms-frontend:${DSDMS_VERSION}`; `depends_on: backend: condition: service_healthy`; ports `80:80`, `443:443`; volume `./certs:/etc/nginx/certs`.
  - `backup` (profile `backup`; `deploy/README.md` production install starts it by default, D22): `postgres:18` running a loop that writes `pg_dump -Fc -f` to `./backups/dsdms-YYYYMMDD-HHMM.dump` daily at 01:00 `Asia/Manila` (`TZ=${APP_TIMEZONE}`) and deletes files older than `BACKUP_RETENTION_DAYS` (default 30). `deploy/README.md` has a "Backups" section: where the files are, that the business must copy `./backups` off-site, and how to restore with `pg_restore --clean`.
- `.env.example`: every variable above with placeholder values and a comment that admin vars are only used on first start.
- `smoke-test.sh <base-url> <user> <password>`: GET `/actuator/health` = UP; GET `/api/v1/auth/csrf` to obtain cookie; POST login with XSRF header → 200; GET `/api/v1/auth/me` → 200. Exit non-zero on any failure (`curl -k` for self-signed). `smoke-test.ps1 -BaseUrl -User -Password` does the same checks.
- `deploy/README.md` gives every command for both bash and PowerShell, plus a short "Remote access over VPN" note (no port forwarding; use the server's VPN name/IP; optional `tailscale cert` into `./certs`).

- [ ] **Step 1:** Write `smoke-test.sh` and `smoke-test.ps1` first and run both against nothing → FAIL (connection refused).
- [ ] **Step 2:** Build images: `docker build -t dsdms-backend:0.1.0 backend` and `docker build -t dsdms-frontend:0.1.0 frontend` → both succeed.
- [ ] **Step 3:** `cd deploy && cp .env.example .env` (fill values) `&& docker compose up -d` on a machine with no `dsdms-pgdata` volume → all three services healthy (`docker compose ps`).
- [ ] **Step 4:** Run `./smoke-test.sh https://localhost admin <password>` → PASS, and `.\smoke-test.ps1 -BaseUrl https://localhost -User admin -Password <password>` → PASS (in Windows PowerShell 5.1 if available, otherwise `pwsh`). Open `https://localhost` in a browser: login → forced change password → Users screen visible; footer shows `v0.1.0`.
- [ ] **Step 5:** `docker compose restart backend`; refresh browser → still logged in (sessions in DB).
- [ ] **Step 6:** `docker compose --profile backup up -d backup`; confirm a dump appears in `deploy/backups/` (temporarily set schedule to run immediately for the check).
- [ ] **Step 7:** Commit `build: docker images and compose stack`.

---

### Task 11: Upgrade path proven (data survives a new migration)

**Files:**
- Create: `backend/src/test/java/com/dsdms/migration/UpgradeKeepsDataIT.java`
- Create: `backend/src/test/resources/db/upgrade-test/V2__upgrade_probe.sql` (test-only; adds a nullable column `app_user.upgrade_probe text` and a table `upgrade_probe(id int)`)
- Modify: `deploy/README.md` (Upgrade section), `CHANGELOG.md` (`0.1.0` entry with upgrade notes template)

**Interfaces:**
- Consumes: V1 schema, `AdminBootstrap`, `AuditService`.
- `UpgradeKeepsDataIT` drives Flyway directly (no Spring context): migrate a fresh container with `classpath:db/migration` only; insert a user, a role, an audit row, a `spring_session` row; then migrate again with locations `classpath:db/migration, classpath:db/upgrade-test`.
- `deploy/README.md` Upgrade section, exact steps, each shown for bash and PowerShell: (1) `docker compose exec db pg_dump -U <POSTGRES_USER> -Fc -f /backups/pre-upgrade-<version>.dump dsdms` (writes into `./backups`); (2) set `DSDMS_VERSION` in `.env`; (3) `docker compose pull` (or load images); (4) `docker compose up -d`; (5) `./smoke-test.sh` / `.\smoke-test.ps1`; (6) if backend fails to start, roll back: restore the dump with `pg_restore --clean`, set previous `DSDMS_VERSION`, `docker compose up -d`.

- [ ] **Step 1: Write failing test** `UpgradeKeepsDataIT` (Review Focus 5):
  - `secondMigrationKeepsExistingRows()`: after second migrate, Flyway reports version `2`; user, role, audit and session rows unchanged (compare selected columns); `upgrade_probe` table exists.
  - `migratingTwiceIsANoOp()`: third `migrate()` applies 0 migrations.
- [ ] **Step 2:** Run → FAIL (test resource missing).
- [ ] **Step 3:** Add `V2__upgrade_probe.sql` under `src/test/resources/db/upgrade-test/` (never shipped in the image).
- [ ] **Step 4:** Run `./mvnw verify` → PASS.
- [ ] **Step 5: Manual image-level check** (M0 "done when"): with the Task 10 stack running and a user created through the UI, build `dsdms-backend:0.1.1-probe` from a branch adding `V2__upgrade_probe.sql` to `db/migration`; set `DSDMS_VERSION=0.1.1-probe` for backend; `docker compose up -d backend` → backend healthy, `flyway_schema_history` has version 2, the UI-created user can still log in. Discard the probe branch and image afterwards (the real V2 belongs to M1).
- [ ] **Step 6:** Write the Upgrade section of `deploy/README.md` and the `CHANGELOG.md` `0.1.0` entry.
- [ ] **Step 7:** Commit `test: prove schema upgrade keeps data; document upgrade procedure`. Tag `v0.1.0`.

---

## Spec coverage (M0 in `07-milestones.md`)

| M0 item | Task |
|---|---|
| Repo layout, Maven + Angular builds | 1, 7 |
| Dockerfiles, docker-compose.yml | 10 |
| Flyway V1 (users, roles, audit_log, number_sequence, session tables) | 2 |
| Login/logout, change password, admin bootstrap | 4, 5, 7 |
| User management (S1, S2) | 6, 7, 9 |
| App shell: menu by role, version in footer, error handling | 3, 7, 8 |
| Audit log plumbing | 3 (used in 4, 5, 6) |
| Done when: fresh `compose up` works; upgrade with dummy migration keeps data | 10, 11 |
| Optional nightly backup container (`06-architecture.md` §5) | 10 |
| Self-signed cert fallback, `DSDMS_COOKIE_SECURE` (`06-architecture.md` §4) | 5, 10 |
| Installs on Linux or Windows; VPN remote-access note (D21) | 1, 10, 11 |

Out of M0 (later milestones): audit log viewer screen S16 (M1), dashboard tiles (M1), all business tables.
