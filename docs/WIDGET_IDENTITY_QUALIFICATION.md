# Widget Identity Capture & Lead Qualification (Phase 6.2)

Turns anonymous website-widget visitors into qualified CRM leads through natural
conversation, reusing the existing customer, lead, conversation, memory,
booking, and analytics systems. No new pipelines or duplicate tables.

## Flow

```
Anonymous visitor
→ widget session (unchanged)
→ anonymous customer "Visitor #XXXX" (unchanged)
→ website conversation + website_widget lead (unchanged)
→ Ava collects details conversationally → capture_customer_identity tool
→ SAME customer record upgraded in place
→ SAME lead rescored/requalified
→ booking via existing availability engine → lead status "booked"
```

## Customer-upgrade architecture

- The visitor session (`widget_visitor_sessions`) continues to pin one
  `customer_id` and one `conversation_id`; identity capture updates that
  customer **in place** (`actions/ava/identity-actions.ts`). No second
  customer, lead, or conversation is ever created.
- Partial updates preserve known values: only fields the customer just stated
  are written, and a real name is never overwritten by a placeholder
  ("Visitor #XXXX" names are detected by `isPlaceholderName`).
- `customers.identified_at` is stamped the first time a real name is on record.
- Normalization (shared module `src/crm/customer-identity.ts`):
  - email → trimmed lowercase → `customers.normalized_email`
  - phone → digits only, one leading `+` preserved → `customers.normalized_phone`

## Duplicate-prevention rules

1. The visitor-session customer is always canonical and is updated in place.
2. After normalization, other same-tenant customers with the same
   `normalized_email` (falling back to `normalized_phone`) are looked up.
3. **Exactly one** match → the records are *linked*, not merged: the widget
   customer gains a `possible_duplicate_of:<id>` tag and the
   `widget.identity_captured` event records the match for human review.
4. Zero or multiple matches → no linking. Automatic merges never happen.
5. All lookups are tenant-scoped (`organization_id` filter + RLS), so records
   can never merge or link across organizations.

## Qualification logic (deterministic — never model-controlled)

`evaluateLeadQualification` in `src/crm/customer-identity.ts`:

| Signal | Score |
| --- | --- |
| Real name | 20 |
| Phone | 20 |
| Email | 15 |
| Requested service | 25 |
| Location | 10 |
| Preferred time | 5 |
| Confirmed/pending upcoming appointment | 5 |

Status outcomes (upgrade-only; `isLeadStatusUpgrade` never downgrades and never
resurrects `lost`/`converted` leads):

- anonymous / low information → `new`
- real name + phone-or-email + requested service → `qualified` (+`qualified_at`)
- confirmed appointment → `booked` (also set by the existing booking RPC)

Structured metadata is stored in `leads.qualification` (jsonb) and the score in
`leads.score` (0–100).

## Ava behavior

- `capture_customer_identity` tool (server registry): Zod-validated,
  tenant-pinned; `customerId`/`organizationId` always injected server-side —
  the model can never choose record identity. Approval: `never` (it only saves
  details the customer volunteered).
- Decision prompt + system prompt list known vs. missing identity fields; Ava
  asks at most one missing detail per reply, explains why, never re-asks known
  fields, never blocks FAQ answers behind capture, and permanently stops asking
  once the visitor declines (a "Declined to share contact details" memory).

## Analytics

Events (audit_logs stream, metadata contains field *names* only — no raw PII):

- `widget.identity_captured` — each successful capture
- `widget.contactable_lead_created` — first transition to having phone/email
- `lead.qualified` — status transition to qualified (transition-only, so the
  existing `lead.created` event is never double-counted)

`getWidgetAnalytics` now derives the funnel from records (not event
re-counting): widget conversations, anonymous conversations, identified leads,
contactable leads, qualified leads, and identity conversion rate.

## Privacy & security

- Public API still accepts only the opaque `businessId` (public UUID) and the
  signed visitor token; `organization_id`/`customer_id` are never trusted input.
- Identity updates via the public endpoint are rate-limited
  (`widget_identity` scope: 10/hour/visitor) in addition to message limits.
- Raw phone/email/message content is never logged or put in event metadata.
- The widget shows a concise privacy notice next to the composer, prevents
  duplicate sends, and offers a safe retry state on API failure.

## Migration

`supabase/migrations/202607180002_widget_identity_qualification.sql` — additive
only: customer normalized columns + `identified_at`, lead `score`,
`qualification`, `qualified_at`, tenant-scoped partial indexes, and a backfill
using the same normalization rules as the application.

## Manual testing

1. Enable the widget in Train Ava, embed `/widget.js?data-business=<public_id>`
   (or use the embed snippet), open the site.
2. Ask an FAQ ("What are your hours?") — answered with no identity request.
3. Say "I need AC repair" — Ava answers and asks for a name only.
4. Share name, then phone across separate messages — customer record upgrades
   in place (same `customers.id`), lead becomes `qualified` with a score.
5. Decline further details — Ava stops asking.
6. Book a slot — lead becomes `booked`; same conversation throughout.
7. Check the CRM: one customer, one lead, audit events
   `widget.identity_captured` / `lead.qualified` present without duplicates.

## Remaining limitations

- Duplicate records are linked via tag + event for human review; there is no
  automated merge UI yet.
- The compact contact-card UI is not rendered by the embed script yet; identity
  flows conversationally (the `identity` field on the message API remains
  supported for a future card).
- `preferredTime` is stored as free text (memory + qualification metadata); it
  is not parsed into a structured datetime until the booking flow runs.
