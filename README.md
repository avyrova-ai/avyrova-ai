# Avyrova

Avyrova is a responsive, multi-tenant SaaS application for an AI receptionist. Phase 2 adds Supabase Postgres, cookie-based Auth, Row Level Security, Storage policy foundations, Realtime refreshes, subscriptions, rolling conversation allowances, and role-aware team management while preserving the original product UI.

## Local setup

Requirements: Node.js 22.13+, Docker Desktop for the local Supabase stack, and the npm dependencies.

```bash
npm install
copy .env.example .env.local
npx supabase start
npx supabase db reset
npm run dev
```

Copy the API URL, anon key, and service-role key printed by `supabase start` into `.env.local`. The service-role key is read only by `lib/supabase/admin.ts`; never prefix it with `NEXT_PUBLIC_` or import that module into a Client Component.

Seeded local accounts all use `AvyrovaDemo2026!`:

- `owner@avyrova.local` — owner in the primary demo workspace
- `manager@avyrova.local` — manager
- `agent1@avyrova.local` and `agent2@avyrova.local` — agents
- `other-owner@avyrova.local` — owner of a separate isolation workspace

When Supabase variables are missing, product routes retain the in-memory UI dataset and show a prominent configuration notice. This is a development fallback only; business records are never persisted to browser storage. Simulated third-party integration settings remain intentionally local and clearly labeled as demos.

## Database and tenant model

`organizations` are the tenant boundary. `organization_members` joins authenticated users to one or more workspaces with `owner`, `admin`, `manager`, `agent`, or `viewer` roles. Every business table carries `organization_id`; foreign keys, indexes, and RLS policies enforce that boundary. Non-exposed `private` security-definer functions centralize membership checks. The final-owner trigger prevents a workspace from losing its last owner.

Core relationships:

```text
auth.users -> profiles
auth.users -> organization_members -> organizations
organizations -> settings / subscriptions / usage_cycles
organizations -> customers -> leads -> conversations -> messages
organizations -> services -> appointments
organizations -> knowledge_base_entries / faqs / notifications / integrations
```

The `consume_ai_conversation_allowance` RPC atomically records an idempotent usage event, applies the included rolling-cycle allowance, then extra credits, and returns 80/90/100-percent warning state. Provider calls should consume allowance through `usageRepository` before invoking an AI provider.

## Auth and workspace flow

Supabase Auth sessions are stored in HTTP cookies through `@supabase/ssr`. `proxy.ts` refreshes credentials and protects product routes. Server Components and actions independently resolve the current user and active organization; authorization never trusts a client-supplied organization alone. New users confirm email, finish onboarding, and create their first workspace through the `create_workspace` RPC. Workspace switching first clears client tenant state, validates membership on the server, changes the HTTP-only workspace hint, and reloads scoped data.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npx supabase db reset
npx supabase test db
npx supabase gen types typescript --local > types/database.ts
```

`supabase/tests/rls_verification.sql` explicitly verifies same-tenant access, cross-tenant read/write denial, anonymous denial, and role restrictions. Run it against a disposable local database. Type generation should be repeated after every migration; the checked-in file reflects this migration’s schema but cannot replace generation in CI.

## Project map

- `supabase/migrations/` — schema, indexes, triggers, functions, RLS, Storage, and Realtime publication
- `supabase/seed.sql` — coherent multi-workspace demo data
- `supabase/tests/` — database and tenant-isolation verification
- `lib/supabase/` — browser/server/admin clients, SSR cookie session refresh, and Realtime subscriptions
- `repositories/` — organization-scoped server data access
- `actions/` — validated server mutations for auth, workspaces, records, and team access
- `lib/backend/load-workspace.ts` — server-side tenant hydration and view-model mapping
- `store/app-store.ts` — ephemeral UI cache only; no business-data persistence

## Deployment

Create a hosted Supabase project, run the migrations, configure the production Auth site URL and redirect allow-list, and set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_APP_URL` in the hosting environment. Do not expose the service-role key. Apply migrations through a controlled CI job before deploying the web application.

For a hosted project, link and push the schema with `npx supabase login`, `npx supabase link --project-ref <ref>`, and `npx supabase db push`, then run the seed only in a disposable development project. Review Database and Auth Security Advisors after every schema or Auth configuration change. Storage creates private `organization-assets` and `avatars` buckets with a 2 MB limit, image-only MIME allow-list, tenant/user folder ownership, signed previews, and server-validated uploads.

## Realtime, mocks, and troubleshooting

Realtime uses Postgres Changes channels filtered by the active `organization_id`; selected-conversation message channels are additionally filtered by conversation ID. Every channel is removed on unmount or workspace change. External WhatsApp, Stripe, Twilio, Google Calendar, Gmail, OAuth, email delivery, billing purchases, and AI provider calls remain intentionally mocked or disabled in Phase 2.

- If the yellow backend notice appears, confirm `.env.local` exists and restart the dev server.
- If `supabase start`, reset, type generation, or database tests fail to connect, start Docker Desktop first.
- If Auth callbacks return to login, verify `NEXT_PUBLIC_APP_URL`, the Supabase site URL, and redirect allow-list.
- If Realtime is quiet, confirm the migration added the required tables to `supabase_realtime` and that the user has RLS access.
- The development tools panel exists only outside production and requires a configured service-role key for scoped reset/usage simulations.
