# Cortex

A multi-tenant business-operations platform: one universal backend engine with seven
core pillars, per-tenant configuration, and an AI layer. Interchangeable vertical
products sit on top. The first vertical product is **ClinIQ**; the anchor tenant is
**NYU College of Dentistry**.

## Locked Stack (Sprint 0)

- **TypeScript**
- **Next.js 16** (App Router, `src/` directory)
- **Tailwind CSS**
- **ESLint**
- **pnpm**

> Supabase, Drizzle, Clerk, Tremor, Inngest, and the Anthropic SDK arrive in later
> sprints. They are intentionally **not** installed yet.

## The Seven Pillars

The universal backend engine is organized around seven core pillars:

1. **Clients** — the people and organizations a tenant serves.
2. **Records** — the domain documents and entities attached to clients.
3. **Transactions** — money and value movement (invoices, payments, ledger).
4. **Pipeline** — stages, workflows, and status progression of work.
5. **Risk Events** — flags, incidents, and compliance-relevant signals.
6. **Intelligence** — the AI layer: insights, summaries, and assistance.
7. **Config** — per-tenant configuration that shapes the other six pillars.

## Three-Tier Rule

Every piece of behavior lives in exactly one tier:

- **Core** — universal engine logic shared by every tenant and every vertical.
  Pillar mechanics live here. Never tenant- or industry-specific.
- **Industry** — logic specific to a vertical product (e.g. ClinIQ for dentistry).
  Builds on Core; shared by all tenants of that vertical.
- **Tenant** — configuration and overrides for a single tenant (e.g. NYU College of
  Dentistry). Data and config only — no forking of Core or Industry code.

When deciding where code belongs, push it to the **lowest** tier that still makes it
reusable. Tenant-specific behavior should be expressed as Config, not as code.

## How to Run

```bash
pnpm install
cp .env.example .env.local   # then fill in real values locally (never commit them)
pnpm dev
```

The app runs at [http://localhost:3000](http://localhost:3000).

## Documentation

- [`SPRINT_LOG.md`](./SPRINT_LOG.md) — running record of every sprint.
- [`docs/API_CONTRACT.md`](./docs/API_CONTRACT.md) — API conventions and endpoint stubs.
- [`docs/adr/`](./docs/adr/) — architecture decision records.
