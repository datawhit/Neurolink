# Cortex API Contract

This document defines the conventions every Cortex API endpoint follows. It is the
source of truth for request/response shapes. Endpoints below are **stubs** — they
describe the intended interface, not yet-implemented code.

## Conventions

- **Base path:** all endpoints live under `/api/v1`.
- **Auth:** every request is authenticated with [Clerk](https://clerk.com). The caller's
  identity and active tenant are derived from the Clerk session; no tenant id is ever
  trusted from the request body.
- **Tenant scoping:** enforced at the database via **Postgres Row-Level Security
  (RLS)**, not by application-level `WHERE tenant_id = ?` filtering. See
  [ADR-0001](./adr/0001-rls-at-the-database.md).
- **Format:** request and response bodies are JSON (`Content-Type: application/json`).
- **Identifiers:** all resource ids are **UUID** (v4).
- **Timestamps:** all timestamps are **ISO-8601** strings in UTC (e.g.
  `2026-06-07T17:09:00Z`).

## Standard List Response

Collection endpoints return a consistent envelope with cursor-based pagination:

```json
{
  "data": [
    { "id": "…", "...": "…" }
  ],
  "pagination": {
    "limit": 25,
    "nextCursor": "01J9Z…",
    "hasMore": true
  }
}
```

- `data` — array of resource objects for the current page.
- `pagination.limit` — page size that was applied.
- `pagination.nextCursor` — opaque cursor for the next page, or `null` when exhausted.
- `pagination.hasMore` — `true` when more results exist beyond this page.

## Standard Error Response

All errors share one shape and an appropriate HTTP status code:

```json
{
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "No record exists with the given id.",
    "details": null,
    "requestId": "req_01J9Z…"
  }
}
```

- `code` — stable, machine-readable error code (`SCREAMING_SNAKE_CASE`).
- `message` — human-readable explanation; safe to surface to developers.
- `details` — optional structured context (e.g. field-level validation errors), or `null`.
- `requestId` — correlation id for logs and support.

Common codes: `UNAUTHENTICATED` (401), `FORBIDDEN` (403), `RESOURCE_NOT_FOUND` (404),
`VALIDATION_FAILED` (422), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500).

---

## Endpoints

> Stubs. Behavior described here is the contract; implementation lands in a later sprint.
> All endpoints are tenant-scoped via RLS and require a valid Clerk session.

### Clients

`Clients` are the people and organizations a tenant serves (Pillar 1).

#### `GET /api/v1/clients`

List clients for the active tenant.

- **Query params:** `limit` (default 25, max 100), `cursor`, `q` (free-text search).
- **Response:** Standard List Response of `Client` objects.

#### `POST /api/v1/clients`

Create a client.

- **Body:**

  ```json
  {
    "displayName": "Jane Doe",
    "email": "jane@example.com"
  }
  ```

- **Response:** `201 Created` with the created `Client`.

#### `GET /api/v1/clients/{clientId}`

Fetch a single client by UUID.

- **Response:** `200 OK` with a `Client`, or `RESOURCE_NOT_FOUND` (404).

`Client` shape:

```json
{
  "id": "uuid",
  "displayName": "Jane Doe",
  "email": "jane@example.com",
  "createdAt": "2026-06-07T17:09:00Z",
  "updatedAt": "2026-06-07T17:09:00Z"
}
```

### Records

`Records` are the domain documents and entities attached to clients (Pillar 2).

#### `GET /api/v1/records`

List records for the active tenant.

- **Query params:** `limit`, `cursor`, `clientId` (filter to one client).
- **Response:** Standard List Response of `Record` objects.

#### `POST /api/v1/records`

Create a record.

- **Body:**

  ```json
  {
    "clientId": "uuid",
    "type": "note",
    "title": "Initial consultation",
    "body": "…"
  }
  ```

- **Response:** `201 Created` with the created `Record`.

#### `GET /api/v1/records/{recordId}`

Fetch a single record by UUID.

- **Response:** `200 OK` with a `Record`, or `RESOURCE_NOT_FOUND` (404).

`Record` shape:

```json
{
  "id": "uuid",
  "clientId": "uuid",
  "type": "note",
  "title": "Initial consultation",
  "body": "…",
  "createdAt": "2026-06-07T17:09:00Z",
  "updatedAt": "2026-06-07T17:09:00Z"
}
```
