# LeadPilot AI

LeadPilot AI is a production-style frontend MVP for home-service businesses. It combines an AI receptionist inbox, lead management, appointment scheduling, customer records, service configuration, knowledge management, analytics, integrations, and business settings in one responsive SaaS interface.

## Feature summary

- Responsive desktop sidebar, tablet layout, and mobile drawer navigation
- Dashboard KPIs, conversation chart, live inbox, recent leads, appointments, and AI resolution metrics
- Three-pane conversation workspace with local message sending and customer actions
- Searchable, sortable lead table with pagination, bulk updates, CSV export, create, edit-state, and delete flows
- Weekly appointment calendar and list view with status updates
- Customer profiles, service catalog, editable AI knowledge base, and analytics charts
- Demonstration integration connections and multi-tab settings
- Accessible modals, drawers, validation, confirmation dialogs, toasts, focus states, and reduced-motion support
- Persisted local Zustand state for core mock records

## Technology stack

- Next.js App Router-compatible vinext runtime
- React 19 and strict TypeScript
- Tailwind CSS 4 plus a custom premium design system
- Lucide React icons
- Recharts
- Framer Motion
- React Hook Form and Zod
- Zustand
- date-fns

## Run locally

```bash
npm install
npm run dev
```

Open the local URL shown in the terminal.

## Quality checks

```bash
npm run typecheck
npm run lint
npm run build
```

## Project structure

```text
app/                 Routes, metadata, global styles, and 404 page
components/          Layout, UI primitives, forms, and feature pages
data/                Typed local mock data
lib/services/        Future provider interfaces
store/               Persisted Zustand application state
types/               Shared TypeScript domain models
public/              Brand and social assets
```

## Current limitations

All application data is local mock data. Messages, connections, billing, file uploads, authentication, exports, and team invitations simulate successful frontend behavior without contacting third-party services. Appropriate records persist in `localStorage`; temporary UI state does not.

## Backend roadmap

1. Add application authentication and organization-scoped roles.
2. Replace Zustand persistence with durable customer, lead, and appointment APIs.
3. Implement the provider interfaces in `lib/services/providers.ts` for messaging and calendars.
4. Connect an AI orchestration layer with auditable tools and human-handoff rules.
5. Add CRM synchronization, billing, webhooks, job queues, and operational monitoring.
6. Introduce end-to-end and contract tests for every provider boundary.
