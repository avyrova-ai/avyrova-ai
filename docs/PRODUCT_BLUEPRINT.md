# Avyrova Product Blueprint

**Audit date:** July 2026 · **Role:** CPO / Senior Product Designer
**Purpose:** The engineering-guiding product strategy for the next 6–9 months. Every claim below is grounded in the actual codebase, not the feature checklist.

---

## 0. Honest state of the product

Before planning forward, we must be honest about what "completed" means today. The platform's *skeleton* is genuinely strong — multi-tenant Supabase schema with RLS, audit logs, usage metering, rate limiting, provider fallback, a fail-safe Ava runtime with conversation safety limits, and a premium UI. That's ahead of most prototypes.

But three load-bearing AI systems are currently **heuristics or stubs**, and every roadmap decision flows from this:

| Claimed capability | Actual implementation | File |
|---|---|---|
| "AI decides actions" | Regex keyword matching (`/\b(book\|schedule\|appointment)\b/`) — not model reasoning | `ai/tools/tool-planner.ts` |
| "Appointment booking" | Hardcodes a slot at *now + 24h*; no availability, no calendar, no conflict check | `ai/tools/tool-planner.ts:9` |
| "Knowledge retrieval" | Term-overlap scoring against titles/keywords; no embeddings, no chunking, no documents | `ai/knowledge/knowledge-retriever.ts` |
| "Conversation memory" | Interface + in-memory Map stub; nothing persisted, nothing summarized | `ai/memory/memory-manager.ts` |
| "WhatsApp" | Mock provider only; registry deliberately registers no real transport | `integrations/` tests |
| "Website chat" | Widget *preview* UI exists; there is no embeddable widget, no public endpoint | `components/integrations-experience.tsx` |

**The strategic consequence:** Avyrova today is an AI receptionist that cannot yet receive a message from a real customer (no live channel) and cannot yet truly book (no availability model). Those two gaps — **a real channel** and **real booking** — are the difference between a demo and a business, and they outrank every other feature in this document.

---

## 1. Product gap analysis

### 1.1 Against the competitive set

| Capability | Intercom (Fin) | HubSpot | Zendesk | Avyrova today | Gap severity |
|---|---|---|---|---|---|
| Live channels (web widget, WhatsApp, SMS, email) | ✅ all | ✅ all | ✅ all | ❌ none live | **Critical** |
| AI answers from docs/URLs (RAG) | ✅ | ✅ | ✅ | Keyword match on hand-typed entries | **Critical** |
| Real scheduling w/ availability | via apps | ✅ Meetings | via apps | ❌ fake slot | **Critical** — this is *the* receptionist job |
| AI action reasoning (function calling) | ✅ | ✅ | ✅ | Regex rules | **High** |
| Follow-up sequences / workflows | ✅ | ✅ | ✅ | ❌ | High |
| Reporting on AI resolution/deflection | ✅ | ✅ | ✅ | Mock data on Analytics page | High |
| Missed-call → text-back | (niche players) | ❌ | ❌ | ❌ | **High — and a differentiator**: service businesses lose most revenue on missed calls, and the incumbents ignore it |
| CSAT capture | ✅ | ✅ | ✅ | ❌ | Medium |
| Team inbox mechanics (assignment, snooze, internal @mentions, collision detection) | ✅ | ✅ | ✅ | Partial (takeover only) | Medium |
| Voice AI | ✅ (Fin Voice) | ❌ | ✅ | ❌ | Later (Phase 5) — huge but premature |

**Positioning insight:** Do *not* chase Intercom/Zendesk feature-for-feature — they sell to support teams with agents staffing an inbox. Avyrova's buyer is a plumber/salon/clinic owner with **zero agents**, whose alternative is *not answering at all*. The product should be measured in **captured revenue** (leads answered, jobs booked, missed calls recovered), not tickets deflected. Every dashboard metric, email, and pricing tier should speak that language.

### 1.2 Missing business-owner needs (the jobs-to-be-done nobody built yet)

1. **"Prove you're making me money."** No revenue attribution exists. Leads have `estimated_value` — nothing sums "Ava booked $4,200 this week." This is the retention feature.
2. **"Let me trust Ava gradually."** There's an approval mechanism (`pending_confirmation`) but no owner-facing *supervision surface*: a queue of "Ava wants to do X — approve/reject," plus a per-tool autonomy dial (Suggest → Approve → Autonomous). Trust ramping is the adoption unlock for this market.
3. **"Tell me when it matters."** A `notifications` table exists, but there's no push/SMS/email alerting for the moments an owner actually cares about: emergency keyword hit, hot lead, handoff request sitting unanswered. A handoff that nobody sees is worse than no AI.
4. **"What did I miss overnight?"** No daily digest. A 7 a.m. "Ava handled 9 conversations, booked 2 jobs, 1 needs you" email is the cheapest habit-forming feature available.
5. **"Set my hours and my services once, correctly."** Onboarding collects business info, but there's no guided *Ava readiness* flow that connects services → durations → availability → booking rules. (The Knowledge Health ring is a good seed to grow this from.)

### 1.3 Weak workflows and confusing UX (specific)

- **Handoff is a dead end.** Ava sets state `handoff`, but nothing routes it: no assignment, no SLA timer, no escalation if unseen, no notification. This is the single most dangerous UX hole — customers hear "let me connect you with our team" and then silence.
- **Approval flow is invisible.** `waiting_confirmation` state exists in the runtime, but the inbox has no first-class "Ava proposes: create appointment Tue 2pm — [Approve] [Edit] [Reject]" card. Currently trust-critical decisions are buried.
- **Services page is disconnected from Ava.** Services have prices/durations but don't feed the booking flow or the knowledge retrieval meaningfully.
- **Analytics page shows mock data** (`data/mock`). Shipping fake charts to paying users would destroy trust; it must be wired to `ai_usage` + real tables or gated.
- **Leads is a table, not a pipeline.** No kanban/stage view, no stage-change history, no "why is this lead stalled" signal. For an owner, "New → Contacted → Quoted → Won/Lost" *is* their business.
- **Customer page lacks a 360 view** (see §4).

### 1.4 Missing AI capabilities (ranked)

1. **Model-driven tool calling** (replace regex planner) — everything downstream depends on it.
2. **Real RAG**: pgvector embeddings over knowledge entries, FAQs, services, *and uploaded documents/website scrape*.
3. **Persistent memory**: durable per-customer facts ("gate code 4412," "prefers mornings," "has 2 AC units") + conversation summaries to stay inside context limits.
4. **Structured extraction on every message**: intent, urgency, sentiment, entities (service, address, preferred time) written to the conversation/lead — this powers routing, analytics, and qualification *even before* autonomy is trusted.
5. **Lead scoring** from extraction + behavior, replacing "keyword ⇒ create lead."

---

## 2. Ava intelligence roadmap

Ava should evolve through four explicit capability tiers. Each tier is shippable, testable, and maps to pricing.

### Tier A — Ava Answers (harden what exists)
**Knowledge layer**
- Unify `knowledge_base_entries`, `faqs`, and `services` into one retrieval index with types (`business_info`, `service`, `pricing`, `policy`, `faq`, `document`).
- pgvector embeddings + hybrid search (vector + keyword), chunking for long content.
- New sources: document upload (PDF/DOCX → chunks) and **website URL import** (one-click "learn my site" — the highest-perceived-magic onboarding moment; Intercom Fin's signature move).
- Keep the existing verified-knowledge discipline: every answer cites retrieval items; low confidence still recommends handoff. This anti-hallucination stance is already correct in `ava-system.ts` — preserve it as a brand promise.

**Reasoning layer**
- Replace `AvaToolPlanner` with native model function-calling through the existing `ToolRegistry` (schemas are already Zod — generate JSON schemas from them).
- Add per-message structured extraction (intent / urgency / sentiment / entities) stored on messages; run it on the same call as the response to control cost.

### Tier B — Ava Books (the receptionist core)
- **Availability model**: business hours (already in settings) + service durations (already on services) + buffer rules + existing `appointments` = computable free slots. New `availability_rules` + `blocked_times` tables.
- Rebuild `create_appointment` to *only* offer real slots ("Tuesday 2:00 or Thursday 10:30?") and hold a slot during confirmation (tentative state w/ TTL to prevent double-booking).
- Calendar sync (Google first) in Phase 4 — but design the availability service now so sync is an adapter, not a rewrite.
- **Memory**: persist `customer_memories` (fact, source message, confidence) and rolling conversation summaries; inject both into context. The `MemoryManager` interface already anticipates this — implement the DB adapter.

### Tier C — Ava Follows Up (revenue multiplier)
- Follow-up engine: "lead went quiet for 24h → Ava sends one polite nudge" (bounded, per-org configurable, respects quiet hours). Unanswered follow-up = notify owner.
- Appointment reminders (24h / 2h) with confirm/reschedule handling.
- Post-job review request + CSAT capture ("How did we do?") feeding analytics.
- These are *the* features owners will pay $299 for, because they run without any owner effort and visibly generate bookings.

### Tier D — Ava Automates (rules platform)
- Trigger → condition → action engine on top of the tool registry: triggers (message received, lead created, keyword hit, appointment status change, timer), conditions (business hours, lead value, channel, tags), actions (notify, assign, tag, send template, create task, escalate).
- Ship 5 curated **recipes** (emergency escalation, after-hours capture, hot-lead alert, no-show rebooking, review request) before exposing a builder UI. Recipes get used; blank builders don't.

**Autonomy model (spans all tiers):** per-tool setting — `suggest` (draft for human) → `approve` (Ava asks owner) → `auto` (Ava acts, logged). Default new orgs to `approve` for writes, `auto` for handoff/answers. Every autonomous action must appear in an **Ava activity log** (audit_logs already exists — surface it).

---

## 3. Information architecture

### Current sidebar (10 flat items)
Dashboard · Conversations · Leads · Appointments · Customers · Services · Knowledge Base · Analytics · Integrations · Settings

### Problems
- 10 flat items with no hierarchy; Services and Knowledge Base are both "teach Ava" concerns but live apart; there is no home for Ava herself — the product's protagonist is invisible in the nav.
- Missing pages: Ava supervision/activity, Automations, no channel status at a glance.

### Recommended structure

```
[Workspace switcher]

Inbox            ← rename "Conversations"; add unread + needs-attention badge
Dashboard

CRM
  Leads          ← pipeline board + table toggle
  Customers
  Appointments

Ava              ← NEW group: the product's core deserves a home
  Train Ava      ← merges Knowledge Base + Services + FAQs into one
                   "what Ava knows" surface with the readiness/health score
  Activity       ← everything Ava did: actions taken, approvals pending,
                   handoffs, confidence trend (builds trust; surfaces audit_logs)
  Automations    ← Phase 3: recipes, follow-ups, triggers

Analytics
Channels         ← rename "Integrations": WhatsApp, web widget, SMS, email
Settings
```

Mobile bottom nav stays: Home · Inbox · Leads · Calendar · Customers (already correct — matches on-the-go jobs).

### Dashboard: what the owner needs in the first 5 seconds
Ordered by decision value, replacing generic SaaS metrics:

1. **Needs your attention** (top, always first): pending approvals, waiting handoffs with elapsed time, unread hot leads. If zero → "Ava has everything handled" (the emotional payoff moment).
2. **Money row**: booked value this week (sum of estimated_value on won/booked), new qualified leads, appointments on calendar, response time (Ava avg vs. your business hours).
3. **Ava impact**: conversations handled autonomously vs. handed off, after-hours captures ("6 conversations answered while you were closed" — the reason they bought).
4. Live conversations + upcoming appointments (already present, keep).
5. Trend chart (already present) — but wire to real data.

---

## 4. UX improvements by surface

### Inbox (most important screen)
- **Attention-first ordering**: Needs You (handoff/approval/emergency) → Ava Active → Resolved. Not recency-first.
- **Approval cards in-thread**: Ava's proposed action rendered as a structured card (action, details, [Approve] [Edit] [Reject]) — not prose.
- **AI context sidebar**: intent, sentiment, extracted entities, lead score, memory facts, suggested replies. The customer panel exists; make it intelligent.
- **Takeover ergonomics**: on "Take over," show Ava-drafted suggested reply (engine exists — surface it); on "Return to Ava," Ava gets a system note summarizing what the human did.
- **Handoff SLA**: waiting-for-human timer visible on the conversation card; escalating notification at configurable threshold.

### Leads
- Pipeline board (New → Contacted → Qualified → Quoted → Won/Lost) with drag, stage timestamps, value totals per column; table view stays for filtering.
- Each lead shows *source conversation* one click away — the "how did Ava get this" story sells the product to its own user.
- Stalled-lead flag (no activity 48h) feeding the follow-up engine in Phase 3.

### Customers — Customer 360
One page per customer: identity + tags + Ava memory facts (editable — owners correcting memory *is* training), timeline of conversations/appointments/notes interleaved, lifetime value, upcoming appointment, channel icons. Most data already exists in the schema; this is composition, not new infrastructure.

### Appointments
- Wire calendar to the availability model (source of truth), show tentative holds distinctly, one-tap confirm/cancel/reschedule with Ava notifying the customer of changes.
- "Booked by Ava" attribution badge (revenue-proof again).

### Train Ava (Knowledge)
- Single surface with tabs: Business Info · Services & Pricing · FAQs · Policies · Documents · Website.
- **Readiness score** replaces health ring: checklist tied to actual retrieval coverage ("Ava can answer pricing: ✅ / booking rules: ❌").
- **Test Ava panel**: chat sandbox against current knowledge with retrieval-source display ("answered from: Service Areas"). Cheap to build (runtime exists), massive trust payoff, doubles as the demo experience.
- **Unanswered questions queue**: every low-confidence retrieval logs the question; owner answers it once → becomes knowledge. This closes the learning loop and writes the owner's onboarding to-do list for them.

### Settings
- Reorganize: Business Profile · Ava Behavior (autonomy dials, tone, handoff rules, emergency keywords) · Booking Rules · Team · Notifications · Billing · Danger Zone.
- Move all "what Ava knows" content out of Settings into Train Ava; Settings is *how she behaves*, Train Ava is *what she knows*.

---

## 5. The AI receptionist experience (canonical flow)

The end-to-end flow every engineering decision should serve. Steps marked ✅ exist; ⚠️ partial; ❌ missing.

**1. Message arrives** (WhatsApp / widget / SMS)
→ ⚠️ Webhook normalizes to provider-independent shape (exists, mock transport only). Customer identified or created; conversation opened; message persisted before any AI runs (✅ correct ordering already).

**2. Ava understands**
→ ⚠️ Context assembly exists (customer, lead, appointments, settings, knowledge). Add: structured extraction (intent/urgency/sentiment/entities ❌), persistent memory injection (❌), hybrid RAG retrieval (⚠️ keyword-only). Emergency keywords checked *first*, before any generation (⚠️ currently prompt-level only — make it deterministic pre-check).

**3. Ava decides** — the trust core
→ Decision matrix: emergency → immediate handoff + owner alert. Known answer + high confidence → respond. Booking intent → offer *real* slots (❌). Qualified intent → create/advance lead (⚠️ regex today). Low confidence → honest "I'll get a teammate" + owner notification (✅ philosophy present, ❌ notification). Action needed → check per-tool autonomy dial (⚠️ mechanism exists, no owner UI).

**4. Ava acts**
→ ✅ Tool registry with validation, permissions, approval states, audit trail — genuinely good architecture. Add: slot-hold on booking, follow-up scheduling, notification fan-out.

**5. CRM updates itself**
→ ⚠️ Lead/appointment/note writes exist. Add: extraction-driven field enrichment, memory writes, stage transitions with history, "Ava did this" attribution on every record.

**6. Owner gets value**
→ ❌ The weakest link today. Real-time: push/SMS for emergencies, handoffs, hot leads. Daily: 7 a.m. digest (handled / booked / needs you). Weekly: impact email — "Ava captured $X in booked work; 14 after-hours conversations answered." Every surface reinforces: *hiring Ava paid for itself.*

---

## 6. Premium feature ladder

Packaging principle: **charge for autonomy and revenue capture, not for seats.** Owners have no seats; they have jobs to win.

### Starter — $99/mo — "Never miss a lead"
- Website widget + 1 channel (WhatsApp *or* SMS)
- Ava answers (full knowledge/RAG), lead capture, CRM, inbox, mobile
- Suggest/approve autonomy only; appointment *requests* (owner confirms)
- Daily digest email; 300 AI conversations/mo (usage metering already built)

### Growth — $299/mo — "Ava runs your front desk"
- Everything in Starter + all channels + **autonomous booking** with availability engine
- Follow-ups, reminders, no-show rebooking, review requests
- Automation recipes; missed-call text-back; full analytics + revenue attribution
- 3 team members, priority support, 1,500 AI conversations/mo

### Scale / Enterprise — $600+/mo, custom
- **Voice AI** (Ava answers the phone — the endgame for this market; her name is on the tin)
- Multi-location workspaces w/ consolidated reporting; custom Ava personas per location
- Calendar/CRM integrations (Google/Outlook, QuickBooks/Jobber/ServiceTitan), API + webhooks
- SLA, SSO, audit export, white-label option for agencies/franchises (agency reselling is a plausible second GTM motion — the multi-tenant architecture already supports it)

**Expansion levers built-in:** conversation-volume overages (usage_cycles/usage_events tables already exist), per-channel add-ons, voice minutes.

---

## 7. Implementation order

Prioritization lens: (V) owner value · (R) revenue impact · (C) complexity.

### Phase 1 — Become real (≈ next 4–6 weeks)
*Nothing else matters until a real customer message can reach Ava and the owner sees it.*
1. **Website chat widget** — embeddable script + public endpoint → existing runtime. (V:critical R:critical C:med) — the fastest live channel; unblocks demos, trials, and dogfooding.
2. **Model function-calling** replacing regex planner; structured extraction per message. (V:high R:high C:med — registry is ready for it)
3. **Notifications that fire**: handoff/emergency/hot-lead → email + push; in-app bell wired to real events; daily digest. (V:critical R:high C:low–med)
4. **Approval cards + autonomy dials** in inbox/settings (mechanism exists; build the UI). (V:high R:high C:low)
5. Wire Analytics + dashboard to real data; kill mock data everywhere user-visible. (V:med R:med C:low)

### Phase 2 — Ava gets smart (weeks 6–12)
1. pgvector RAG + document upload + website import ("learn my site" as onboarding step). (V:high R:high C:med)
2. Persistent memory (customer facts + conversation summaries). (C:med)
3. **Availability engine + real booking** with slot holds. (V:critical R:critical C:high — the hardest and most important build; start design in Phase 1)
4. Train Ava surface: merge knowledge/services/FAQs, readiness score, Test-Ava sandbox, unanswered-questions queue. (C:med)
5. Lead pipeline board + Customer 360 (composition work). (C:low–med)

### Phase 3 — Ava works alone (weeks 12–18) → launch $299 tier
1. Follow-up engine (quiet leads, reminders, no-show rebooking, reviews/CSAT). (V:high R:very high C:med)
2. Automation recipes (5 curated), activity log surface. (C:med)
3. Missed-call text-back (Twilio number + forward-no-answer). (V:high R:high C:med — differentiator)
4. Revenue attribution reporting + weekly impact email. (R:retention-critical C:low)

### Phase 4 — Ava connects (weeks 18–26)
1. WhatsApp Business real transport (provider interface already designed for it) + SMS channel. (C:med — mostly compliance/approval lead time; start applications early)
2. Google Calendar 2-way sync onto the availability service. (C:med)
3. Email channel; Zapier/webhook API. (C:med)
4. Billing enforcement on usage tiers (metering exists; wire Stripe + limits). (R:critical C:med)

### Phase 5 — Enterprise & voice (month 6+)
1. Voice AI receptionist (buy the telephony/STT/TTS stack — e.g. Twilio + realtime model — don't build; Ava's brain is reused). (R:very high C:very high)
2. Multi-location, roles/permissions depth, SSO, audit export, white-label. (C:high)
3. Field-service CRM integrations (Jobber/ServiceTitan/Housecall Pro) — meets the market where it already lives. (R:high C:med)

### What we deliberately do NOT build
- Generic ticket/helpdesk features (macros, SLAs-as-product, CSAT dashboards for agent teams) — wrong buyer.
- A visual workflow builder before recipes prove usage.
- Custom model training / fine-tuning — RAG + memory covers this market's needs.
- Native mobile apps before PWA/push proves insufficient.

---

## Appendix: engineering foundations already in place (leverage, don't rebuild)

- `ToolRegistry` with Zod schemas, permissions, approval requirements → feed straight into model function-calling.
- `ai_usage`, `usage_cycles`, `usage_events`, rate limiting → billing enforcement is UI + Stripe work, not infrastructure.
- `audit_logs` → Ava Activity surface is a read view.
- Provider registry with resilient fallback → add real transports behind existing interfaces.
- `notifications` table → needs producers + delivery, not schema work.
- Conversation safety limits (turn caps, loop prevention, context caps) → already production-grade thinking; keep as a selling point ("bounded AI").
