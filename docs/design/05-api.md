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
| Method | Path | Notes |
|---|---|---|
| GET | `/prices?from=&to=` | price changes in the range plus the one in force at its start (D34) |
| GET | `/prices/current` | 404 `PRICE_NOT_FOUND` → no price yet |
| GET | `/prices/scheduled` | all scheduled (future) changes, oldest first; empty list when none (D36) |
| POST | `/prices` | Mgmt; price (above 0, at most 9,999.9999, 4 decimals; else 400 `VALIDATION_FAILED`), `effectiveFrom` (null = now), notes; effective now closes an open price review |
| PUT/DELETE | `/prices/{id}` | Mgmt; scheduled (future) changes only; an edit moves it to another future time (D36) |
| GET | `/prices/review` | Mgmt: open review or 204 (D32). Besides the opening receipt (`receiptReference`) it carries `receiptCount` (receipts since it opened, the opening one included), `latestReceiptAt` and `latestReceiptReference` (the most recent receipt; the opening one when there is only one) |
| POST | `/prices/review/keep` | Mgmt: keep current price, closes the review |
| GET/PUT | `/settings/oversell-tolerance` | Mgmt (D33); PUT carries `litres` (0 to 1,000,000) and `version` |

## Customers (M1)
| Method | Path | Notes |
|---|---|---|
| GET | `/customers?q=&active=` | search by name or code; paged. The code (`C-00001`…) comes from a database sequence (D38) |
| POST | `/customers` | Sales, Mgmt; first delivery address included; the price adjustment starts at 0 |
| GET/PUT | `/customers/{id}` | PUT carries `version` |
| PUT | `/customers/{id}/price-adjustment` | Mgmt only (D29); signed ₱ per litre, magnitude at most 9,999.9999 (4 decimals; more is 400 `VALIDATION_FAILED`), `version` |
| POST | `/customers/{id}/addresses` | |
| PUT | `/customers/{id}/addresses/{addrId}` | |
| GET | `/customers/{id}/quote` | current base price, the customer's adjustment and the unit price; 409 `NO_BASE_PRICE` |
| GET | `/customers/{id}/credit` | M3 |
| GET | `/customers/{id}/statement?from=&to=` | M3 |

## Orders (M1–M3)
| Method | Path | Notes |
|---|---|---|
| GET | `/orders?stage=&customerId=&from=&to=&q=` | `stage` = business names; `q` searches the customer |
| POST | `/orders` | create NEW; optional `confirm=true` (with `expectedUnitPrice`, D39) or `submit=true`: each is all or nothing, so a refused confirmation or submission saves nothing (D40) |
| GET/PUT | `/orders/{id}` | edit while NEW, or while CONFIRMED and not delivered (price stays locked); the customer cannot be changed (D41) |
| POST | `/orders/{id}/confirm` | `expectedUnitPrice` + `version`; 409 `APPROVAL_REQUIRED` with reasons when Sales is beyond the selling limits; 409 `PRICE_CHANGED` when the quote moved; 409 `CUSTOMER_INACTIVE` for an inactive customer; 400 `VALIDATION_FAILED` when the resulting unit price is 0 or less. The price is read under the review lock, so it is the price in force at the moment of confirmation |
| POST | `/orders/{id}/submit` | NEW → AWAITING_APPROVAL (D33); 409 `APPROVAL_NOT_NEEDED` when the order could be confirmed now (D46) |
| POST | `/orders/{id}/approve` | Mgmt; `expectedUnitPrice`, or Management own `unitPrice` with a required `reason`. Also confirms a NEW order directly, with no tolerance or old-price limits (D45). Own `unitPrice` is above 0 and at most 9,999.9999; a resulting unit price of 0 or less is 400 `VALIDATION_FAILED`; an inactive customer is 409 `CUSTOMER_INACTIVE` (as for confirm and submit). With litres at most 10,000,000 the total fits `numeric(14,2)` |
| POST | `/orders/{id}/return` | Mgmt; reason |
| POST | `/orders/{id}/withdraw` | AWAITING_APPROVAL → NEW |
| POST | `/orders/{id}/cancel` | reason; releases committed stock |
| PUT | `/orders/{id}/invoice` | invoice no/date |
| PUT | `/orders/{id}/schedule` | date, truckId, driverId (M2) |
| POST | `/orders/{id}/deliver` | Delivery, Mgmt; always recorded, even below zero stock (D17) |
| POST | `/orders/{id}/undo-delivery` | Mgmt; reason; DELIVERED → UNSCHEDULED until M2 adds scheduling (D42) |
| GET | `/orders/{id}/history` | audit timeline |

## Stock (M1)
| Method | Path | Notes |
|---|---|---|
| GET | `/stock` | on hand, committed, available, oversold, confirmable litres; Mgmt also average cost and stock value |
| GET | `/stock/movements?type=&from=&to=` | purchase and landed cost columns for Inventory and Mgmt only; free text that can hold cost is blanked too: the `reason` of COST_RESET rows for everyone but Mgmt, the `notes` of RECEIPT rows for everyone but Inventory and Mgmt |
| POST | `/stock/receipts` | litres, reference, notes, mode, purchase price, pickup cost (D31) |
| POST | `/stock/cost-reset` | Mgmt: average cost, reason |
| POST | `/stock/adjustments` | delta or counted value, reason |
| GET | `/stock/verify` | Mgmt: recompute from log |

### Error codes (M1)

| Status | `code` | When |
|---|---|---|
| 400 | `PRICE_IN_PAST` | A price change is scheduled for a time that has passed |
| 400 | `POSTPAID_DAYS_REQUIRED` | Terms are POSTPAID without days (1 to 365), or days given without POSTPAID |
| 400 | `ADDRESS_MISMATCH` | The delivery address does not belong to the order's customer |
| 400 | `INVALID_RECEIPT` | A picked-up receipt without a pickup cost, a delivered receipt with one, or a landed cost of 100,000,000 per litre or more |
| 400 | `INVALID_ADJUSTMENT` | Both or neither of `deltaLitres` and `countedOnHand`, a change of nothing, or a negative count |
| 404 | `PRICE_NOT_FOUND` | No such price change, or no base price yet (`/prices/current`) |
| 404 | `CUSTOMER_NOT_FOUND` | No such customer |
| 404 | `ADDRESS_NOT_FOUND` | No such delivery address on that customer |
| 404 | `ORDER_NOT_FOUND` | No such order |
| 409 | `NO_BASE_PRICE` | No base price is in force; nobody can quote or confirm |
| 409 | `PRICE_ALREADY_EFFECTIVE` | Edit or delete of a price change that is already in force |
| 409 | `PRICE_TIME_TAKEN` | Another price change has the same effective time (D36) |
| 409 | `NO_PRICE_REVIEW` | Keep current price with no open review |
| 409 | `CUSTOMER_INACTIVE` | Create, confirm, submit for approval or approve an order for an inactive customer |
| 409 | `INVALID_ORDER_STATE` | The order's status does not allow this action |
| 409 | `APPROVAL_REQUIRED` | Sales is beyond the selling limits; the problem lists the `reasons` (`OVERSELL`, `PRICE_REVIEW`); or Sales raises a confirmed order's quantity beyond them ("Ask Management to make this change") |
| 409 | `APPROVAL_NOT_NEEDED` | Submit for approval on an order that can be confirmed now (D46) |
| 409 | `PRICE_CHANGED` | `expectedUnitPrice` no longer matches the quote; the detail gives the new price (D39) |
| 409 | `NEGATIVE_STOCK` | An adjustment would take stock on hand below zero |

`STALE_VERSION` (409, M0) also applies to prices, customers, orders and the tolerance setting. The customer CSV import is not part of M1 (D37), so there is no `INVALID_CSV` code yet.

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
