# Avyrova

Avyrova is a responsive, multi-tenant SaaS application for an AI receptionist. The launch candidate includes Supabase Auth and Postgres, tenant-isolated CRM records, Ava provider orchestration, knowledge retrieval, approval-gated tools, AI usage monitoring, a WhatsApp transport boundary, Realtime refreshes, and role-aware team management.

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

Seeded local accounts all use `AvyrovaDemo2026!`. The primary sales-demo workspace is the fictional **Bright Dental Clinic**, with coherent July 2026 lead qualification, booking, internal-note, and human-handoff examples:

- `owner@avyrova.local` — owner in the primary demo workspace
- `manager@avyrova.local` — manager
- `agent1@avyrova.local` and `agent2@avyrova.local` — agents
- `other-owner@avyrova.local` — owner of a separate isolation workspace

When Supabase variables are missing, product routes retain the in-memory UI dataset and show a prominent configuration notice. This is a development fallback only; business records are never persisted to browser storage.

## Database and tenant model

`organizations` are the tenant boundary. `organization_members` joins authenticated users to one or more workspaces with `owner`, `admin`, `manager`, `agent`, or `viewer` roles. Every business table carries `organization_id`; composite foreign keys prevent cross-tenant customer, service, conversation, lead, message, appointment, note, and usage references. Indexes and RLS policies enforce the same boundary at query time. Non-exposed `private` security-definer functions centralize membership checks without recursive policies. Owner-only transfer and final-owner triggers protect workspace ownership.

Core relationships:

```text
auth.users -> profiles
auth.users -> organization_members -> organizations
organizations -> settings / subscriptions / usage_cycles
organizations -> customers -> leads -> conversations -> messages
organizations -> services -> appointments
organizations -> knowledge_base_entries / faqs / notifications / integrations
```

The `consume_ai_conversation_allowance` RPC atomically records an organization-scoped idempotent usage event, applies the included rolling-cycle allowance, then extra credits, and returns 80/90/100-percent warning state. A conversation UUID is charged at most once in a rolling 24-hour window. Provider calls should consume allowance through `usageRepository` before invoking an AI provider.

## Auth and workspace flow

Supabase Auth sessions are stored in HTTP cookies through `@supabase/ssr`. The Edge `middleware.ts` entry point delegates to `lib/supabase/proxy.ts` to refresh credentials and protect product routes. Server Components and actions independently resolve the current user and active organization; authorization never trusts a client-supplied organization alone. New users confirm email, finish onboarding, and create their first workspace through the `create_workspace` RPC. Workspace switching first clears client tenant state, validates membership on the server, changes the HTTP-only workspace hint, and reloads scoped data.

## Verification

```bash
npm run typecheck
npm run lint
npm test
npx supabase db reset
npx supabase migration list --local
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

Create a hosted Supabase project, run the migrations, configure the production Auth site URL and redirect allow-list, and set the variables below in the hosting environment. Do not expose server-only keys. Apply migrations through a controlled CI job before deploying the web application.

Required platform variables:

- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL` using HTTPS
- `AI_PROVIDER` (`openai` or `groq`), its matching API key, and optional `AI_FALLBACK_PROVIDER`
- `WHATSAPP_PROVIDER`, `META_VERIFY_TOKEN`, and `META_APP_SECRET`
- `META_WHATSAPP_TOKEN` and `META_PHONE_NUMBER_ID` when using a production Meta transport

Only the Supabase URL and anon key are public. AI keys, the service-role key, Meta tokens, verification token, and app secret must remain server-only. Production webhook POST requests require a valid `X-Hub-Signature-256`; unsigned mock events are accepted only outside production when no app secret is configured.

For Cloudflare Workers, provide `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the build environment because Next.js inlines public variables into browser code. Store server-only values as encrypted Worker secrets and set `AI_PROVIDER` as a Worker variable. Never add a `NEXT_PUBLIC_` prefix to an AI or service-role key.

```bash
npx wrangler secret put GROQ_API_KEY
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
npm run typecheck
npm run build
npm run cloudflare:build
```

Use `OPENAI_API_KEY` instead of `GROQ_API_KEY` when `AI_PROVIDER=openai`. The generated `.open-next` bundle is ignored by Git.

For a hosted project, link and push the schema with `npx supabase login`, `npx supabase link --project-ref <ref>`, and `npx supabase db push`, then run the seed only in a disposable development project. Review Database and Auth Security Advisors after every schema or Auth configuration change. The CLI cannot run those advisors without a linked hosted project, so findings from the target project must be resolved before production launch. Storage creates private `organization-assets` and `avatars` buckets with a 2 MB limit, image-only MIME allow-list, tenant/user folder ownership, signed previews, and server-validated uploads. Avatar reads are limited to the owner or users sharing an active workspace.

## Realtime, launch limitations, and troubleshooting

Realtime uses Postgres Changes channels filtered by the active `organization_id`; selected-conversation message channels are additionally filtered by conversation ID. Every channel is removed on unmount or workspace change. OpenAI and Groq adapters are available server-side. The WhatsApp provider registry currently contains only the development mock adapter; the Meta Cloud API transport remains intentionally unavailable and must be completed in a separately authorized integration phase before real WhatsApp traffic can launch. Stripe, Twilio, Google Calendar, Gmail, OAuth, external invitation email delivery, and billing purchases also remain disabled or mocked.

- If the yellow backend notice appears, confirm `.env.local` exists and restart the dev server.
- If `supabase start`, reset, type generation, or database tests fail to connect, start Docker Desktop first.
- If Auth callbacks return to login, verify `NEXT_PUBLIC_APP_URL`, the Supabase site URL, and redirect allow-list.
- If Realtime is quiet, confirm the migration added the required tables to `supabase_realtime` and that the user has RLS access.
- The development tools panel exists only outside production and requires a configured service-role key for scoped reset/usage simulations.
