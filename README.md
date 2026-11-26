# DSDMS

Diesel Sales and Distribution Management System: Angular front end, Spring Boot REST API, PostgreSQL, shipped as Docker images.

Design documents: [docs/design/README.md](docs/design/README.md). Current status: [docs/STATUS.md](docs/STATUS.md).

## Development quick start

Requirements: JDK 25, Docker (Testcontainers starts PostgreSQL for the tests).

```sh
cd backend
./mvnw verify    # unit tests, integration tests (*IT), package
```

The API reads `DB_URL`, `DB_USER`, `DB_PASSWORD`, `APP_TIMEZONE`, `DSDMS_COOKIE_SECURE`,
`DSDMS_ADMIN_USERNAME` and `DSDMS_ADMIN_PASSWORD` from the environment (see `backend/src/main/resources/application.yml`).
