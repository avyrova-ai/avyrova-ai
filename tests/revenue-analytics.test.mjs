import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("revenue analytics migration adds attribution and a tenant-guarded aggregation RPC", async () => {
  const migration = await source("supabase/migrations/202607170005_revenue_analytics.sql");

  assert.match(migration, /add column booked_by text not null default 'manual' check \(booked_by in \('ava','manual'\)\)/);
  assert.match(migration, /add column source text not null default 'manual'/);
  assert.match(migration, /create or replace function public\.get_revenue_analytics/);
  // Server-side isolation: membership is enforced inside the security-definer function.
  assert.match(migration, /if not private\.is_organization_member\(p_organization_id\) then raise exception 'Forbidden'/);
  // Aggregates only — grouped subselects, no per-row exposure.
  assert.match(migration, /'by_service', coalesce\(/);
  assert.match(migration, /'by_source', coalesce\(/);
});

test("revenue is derived from service price and appointment status, never invented", async () => {
  const migration = await source("supabase/migrations/202607170005_revenue_analytics.sql");

  // Estimated revenue = sum of linked service prices for confirmed/completed appointments.
  assert.match(migration, /'estimated_total', coalesce\(sum\(service\.starting_price\) filter \(where appointment\.status in \('confirmed','completed'\)\), 0\)/);
  // Unpriced appointments are counted separately so the UI can show "estimate unavailable".
  assert.match(migration, /'unpriced_appointments', count\(\*\) filter \(where appointment\.status in \('confirmed','completed'\) and coalesce\(service\.starting_price, 0\) = 0\)/);
});

test("Ava bookings are attributed and emit a revenue.attributed event", async () => {
  const migration = await source("supabase/migrations/202607170005_revenue_analytics.sql");

  assert.match(migration, /insert into public\.appointments\([^)]*booked_by,source\)/);
  assert.match(migration, /values\([^;]*'ava','ava'\)/);
  assert.match(migration, /'revenue\.attributed'/);
  assert.match(migration, /'basis','service_starting_price'/);
});

test("analytics service aggregates server-side through the RPC and normalizes numbers", async () => {
  const service = await source("src/analytics/analytics-service.ts");

  assert.match(service, /import "server-only"/);
  assert.match(service, /supabase\.rpc\("get_revenue_analytics"/);
  assert.match(service, /resolveRange/);
  // All five time filters are supported.
  for (const range of ["today", "7d", "30d", "90d", "all"]) assert.match(service, new RegExp(`"${range}"`));
});

test("analytics event foundation reuses audit_logs and is best-effort", async () => {
  const events = await source("src/analytics/analytics-events.ts");

  assert.match(events, /from\("audit_logs"\)\s*\.insert/);
  for (const action of ["conversation.started", "lead.created", "appointment.booked_by_ava", "revenue.attributed", "handoff.requested"]) {
    assert.match(events, new RegExp(action.replace(/\./g, "\\.")));
  }
  // Failures are swallowed so analytics never breaks the customer flow.
  assert.match(events, /catch \{\s*return false;\s*\}/);
});

test("events are emitted from the flows that produce them", async () => {
  const leadActions = await source("actions/ava/lead-actions.ts");
  const runtime = await source("ai/agent/ava-runtime.ts");
  const widget = await source("src/widget/public-widget-service.ts");

  assert.match(leadActions, /action: "lead\.created"/);
  assert.match(runtime, /ANALYTICS_EVENTS\.handoffRequested/);
  assert.match(widget, /action:\s*"conversation\.started"/);
});

test("the analytics action is tenant scoped and range validated", async () => {
  const action = await source("actions/analytics.ts");

  assert.match(action, /"use server"/);
  assert.match(action, /z\.enum\(\["today", "7d", "30d", "90d", "all"\]\)/);
  assert.match(action, /new AnalyticsService\(\)\.getBusinessAnalytics/);
});

test("the analytics page consumes real data and shows an unavailable revenue state", async () => {
  const page = await source("components/admin-pages.tsx");

  assert.match(page, /getAnalyticsAction\(range\)/);
  assert.match(page, /Estimate unavailable/);
  assert.match(page, /Lead funnel/);
  // No fabricated chart data source remains imported.
  assert.doesNotMatch(page, /from "@\/data\/mock"/);
});
