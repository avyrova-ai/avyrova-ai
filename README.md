# Avyrova

Avyrova is a production-style frontend SaaS experience for home-service businesses. Its AI receptionist, Ava, answers customer conversations, captures leads, coordinates appointments, and keeps the team aligned.

> Every lead answered. Every opportunity captured.

## Product areas

- Responsive dashboard with KPI cards, charts, live conversations, recent leads, appointments, and Ava performance
- Multi-channel conversation workspace with persistent messages, ownership controls, notes, booking, assignment, and lead status management
- Sortable, filterable, paginated lead and customer tables with valid CSV export and detail drawers
- Day, week, month, and list appointment views with editing and rescheduling
- Service management with validation, duplicate prevention, availability controls, editing, and delete confirmation
- Editable knowledge base, searchable and reorderable FAQs, and dynamic Ava Knowledge Health
- Filter-aware analytics and seven complete visual reports
- Explicitly simulated integration workflows with local connection state
- Functional workspace settings with dirty-state tracking and leave protection

## Commands

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run build
```

## Architecture

- `app/` — route shell, metadata, and global styling
- `components/` — reusable UI, forms, and product pages
- `data/` — coherent July 2026 demo records
- `store/` — persisted Zustand application state
- `types/` — domain models
- `lib/services/` — provider boundaries for future production integrations

## Demo limitations

Records are stored locally in the browser. Integrations, billing, authentication, notifications, and file uploads are demonstrations and make no external API calls.

For production, connect the provider interfaces to authenticated APIs, move records to durable storage, add role-based access, and introduce automated browser tests in CI.
