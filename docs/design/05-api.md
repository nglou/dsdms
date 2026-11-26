# 05 — REST API Outline

Base path `/api/v1`. JSON. Errors use RFC 7807 problem details (`type`, `title`, `detail`, plus `code` such as `INSUFFICIENT_STOCK`, `NO_BASE_PRICE`, `OVER_ALLOCATION`, `STALE_VERSION`). Lists support `page`, `size`, `sort`. Updates carry `version` for optimistic locking (409 on mismatch).

The shape below is a guide; exact DTOs are the builder's call.

## Auth & users (M0)
| Method | Path | Notes |
|---|---|---|
| POST | `/auth/login` | username, password → session cookie |
| POST | `/auth/logout` | |
| GET | `/auth/me` | user + roles |
| POST | `/auth/change-password` | |
| GET/POST | `/users` | Mgmt |
| PUT | `/users/{id}` | roles, active, name |
| POST | `/users/{id}/reset-password` | Mgmt |

## Prices (M1)
| GET | `/prices?from=&to=` | |
| GET | `/prices/today` | 404 → no price |
| PUT | `/prices/{date}` | upsert, Mgmt |

## Customers (M1)
| GET | `/customers?q=&active=` | |
| POST | `/customers` | |
| GET/PUT | `/customers/{id}` | |
| POST | `/customers/{id}/addresses` | |
| PUT | `/customers/{id}/addresses/{addrId}` | |
| GET | `/customers/{id}/quote` | today's unit price for this customer |
| GET | `/customers/{id}/credit` | M3 |
| GET | `/customers/{id}/statement?from=&to=` | M3 |

## Orders (M1–M3)
| GET | `/orders?stage=&customerId=&from=&to=` | `stage` = business names |
| POST | `/orders` | create NEW (optional `confirm=true`) |
| GET/PUT | `/orders/{id}` | edit only while NEW |
| POST | `/orders/{id}/confirm` | M1 |
| POST | `/orders/{id}/cancel` | reason |
| PUT | `/orders/{id}/invoice` | invoice no/date |
| PUT | `/orders/{id}/schedule` | date, truckId, driverId (M2) |
| POST | `/orders/{id}/deliver` | M2 |
| GET | `/orders/{id}/history` | audit timeline |

## Stock (M1)
| GET | `/stock` | on hand, committed, available |
| GET | `/stock/movements?type=&from=&to=` | |
| POST | `/stock/receipts` | litres, reference, notes |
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
