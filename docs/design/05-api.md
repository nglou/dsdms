# 05 — REST API Outline

Base path `/api/v1`. JSON. Errors use RFC 7807 problem details (`type`, `title`, `detail`, plus `code` such as `INSUFFICIENT_STOCK`, `NO_BASE_PRICE`, `OVER_ALLOCATION`, `STALE_VERSION`; see the catalogue below). `type` is omitted everywhere (it defaults to `about:blank`, which Spring leaves out): clients use `code`, not `type`. Lists support `page`, `size`, `sort`. Updates carry `version` for optimistic locking (409 on mismatch).

The shape below is a guide; exact DTOs are the builder's call.

## Auth & users (M0)
| Method | Path | Notes |
|---|---|---|
| GET | `/auth/csrf` | Public. 204 and sets the `XSRF-TOKEN` cookie; the SPA calls it before login (logout deletes the cookie). Send the cookie value back in `X-XSRF-TOKEN` on every POST/PUT |
| POST | `/auth/login` | username, password → session cookie |
| POST | `/auth/logout` | |
| GET | `/auth/me` | user + roles |
| POST | `/auth/change-password` | |
| GET/POST | `/users` | Mgmt |
| PUT | `/users/{id}` | roles, active, name |
| POST | `/users/{id}/reset-password` | Mgmt |

Sessions: a login rotates the session id and the CSRF token. A user whose `mustChangePassword` is true may call only `/auth/me`, `/auth/csrf`, `/auth/login`, `/auth/logout` and `/auth/change-password` (everything else is 403 `PASSWORD_CHANGE_REQUIRED`). Changing your own password ends your other sessions and gives the current one a new id (D25).

### Error codes (M0)

| Status | `code` | When |
|---|---|---|
| 400 | `VALIDATION_FAILED` | Bean validation failed; `errors` lists the fields |
| 400 | `MALFORMED_REQUEST` | Body is not readable JSON |
| 400 | `WEAK_PASSWORD` | Password policy (D24) failed; `detail` says which rule |
| 400 | `BAD_CURRENT_PASSWORD` | Wrong current password on change-password |
| 400 | `INVALID_USERNAME` | Username is not 3 to 50 of `a-z 0-9 . _ -` after trimming and lower-casing |
| 401 | `BAD_CREDENTIALS` | Login failed (wrong password, unknown or inactive user: all identical) |
| 401 | `UNAUTHENTICATED` | No session |
| 403 | `FORBIDDEN` | Signed in, but the role does not allow it |
| 403 | `CSRF_INVALID` | Missing or wrong `X-XSRF-TOKEN` |
| 403 | `PASSWORD_CHANGE_REQUIRED` | Must change the password first |
| 404 | `USER_NOT_FOUND` | No such user id |
| 409 | `USERNAME_TAKEN` | Username already in use |
| 409 | `LAST_MANAGER` | Would leave no active user with the Management role |
| 409 | `STALE_VERSION` | `version` does not match; reload and retry |
| 500 | `INTERNAL_ERROR` | Unexpected error |

Other framework errors (unknown path, wrong method, unsupported media type) use the HTTP status name as `code`.

## Prices (M1)
| GET | `/prices?from=&to=` | price changes in the range plus the one in force at its start (D34) |
| GET | `/prices/current` | 404 → no price yet |
| GET | `/prices/scheduled` | all scheduled (future) changes, oldest first; empty list when none (D36) |
| POST | `/prices` | Mgmt; price, `effectiveFrom` (null = now), notes; effective now closes an open price review |
| PUT/DELETE | `/prices/{id}` | Mgmt; scheduled (future) changes only |
| GET | `/prices/review` | Mgmt: open review or 204 (D32) |
| POST | `/prices/review/keep` | Mgmt: keep current price, closes the review |
| GET/PUT | `/settings/oversell-tolerance` | Mgmt (D33) |

## Customers (M1)
| GET | `/customers?q=&active=` | |
| POST | `/customers` | |
| GET/PUT | `/customers/{id}` | |
| POST | `/customers/{id}/addresses` | |
| PUT | `/customers/{id}/addresses/{addrId}` | |
| GET | `/customers/{id}/quote` | current unit price for this customer |
| GET | `/customers/{id}/credit` | M3 |
| GET | `/customers/{id}/statement?from=&to=` | M3 |

## Orders (M1–M3)
| GET | `/orders?stage=&customerId=&from=&to=` | `stage` = business names |
| POST | `/orders` | create NEW (optional `confirm=true`) |
| GET/PUT | `/orders/{id}` | edit only while NEW |
| POST | `/orders/{id}/confirm` | M1; 409 `APPROVAL_REQUIRED` with reasons when Sales is beyond the selling limits |
| POST | `/orders/{id}/submit` | NEW → AWAITING_APPROVAL (D33) |
| POST | `/orders/{id}/approve` | Mgmt; optional unit price + reason |
| POST | `/orders/{id}/return` | Mgmt; reason |
| POST | `/orders/{id}/withdraw` | AWAITING_APPROVAL → NEW |
| POST | `/orders/{id}/cancel` | reason |
| PUT | `/orders/{id}/invoice` | invoice no/date |
| PUT | `/orders/{id}/schedule` | date, truckId, driverId (M2) |
| POST | `/orders/{id}/deliver` | M2 |
| GET | `/orders/{id}/history` | audit timeline |

## Stock (M1)
| GET | `/stock` | on hand, committed, available, oversold, confirmable litres; Mgmt also average cost and stock value |
| GET | `/stock/movements?type=&from=&to=` | |
| POST | `/stock/receipts` | litres, reference, notes, mode, purchase price, pickup cost (D31) |
| POST | `/stock/cost-reset` | Mgmt: average cost, reason |
| POST | `/stock/adjustments` | delta or counted value, reason |
| GET | `/stock/verify` | Mgmt: recompute from log |

## Fleet (M2)
| GET/POST/PUT | `/trucks`, `/trucks/{id}` | |
| GET/POST/PUT | `/drivers`, `/drivers/{id}` | |

## Payments (M3)
| GET | `/receivables?dueBy=&overdue=&customerId=` | collectible orders |
| GET | `/payments?customerId=&from=&to=` | |
| POST | `/payments` | payment + allocations in one call |
| GET | `/payments/{id}` | |
| POST | `/payments/{id}/allocations` | allocate remaining / credit |
| POST | `/payments/{id}/allocations/{allocId}/reverse` | |
| POST | `/payments/{id}/void` | reason |

## Dashboard & audit
| GET | `/dashboard` | tiles for caller's roles |
| GET | `/audit?entityType=&entityId=&from=&to=` | Mgmt |

## Health
| GET | `/actuator/health` | for Docker healthcheck |
