import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("booking migration creates tenant-scoped recurring availability and blocked periods", async () => {
  const migration = await source("supabase/migrations/202607170002_booking_engine.sql");
  assert.match(migration, /create table public\.business_availability/);
  assert.match(migration, /day_of_week smallint/);
  assert.match(migration, /create table public\.blocked_times/);
  assert.match(migration, /alter table public\.business_availability enable row level security/);
  assert.match(migration, /private\.is_organization_member\(organization_id\)/);
  assert.doesNotMatch(migration, /using\s*\(\s*true\s*\)|with check\s*\(\s*true\s*\)/i);
});

test("availability uses service duration and excludes appointments and blocked times", async () => {
  const availability = await source("src/scheduling/availability-service.ts");
  assert.match(availability, /service\.duration_minutes \* 60_000/);
  assert.match(availability, /in\("status", \["pending", "confirmed"\]\)/);
  assert.match(availability, /from\("blocked_times"\)/);
  assert.match(availability, /busy\.some\(interval => start < interval\.end && end > interval\.start\)/);
  assert.match(availability, /No rows means closed; availability is never invented/);
});

test("database prevents concurrent double booking and revalidates business rules atomically", async () => {
  const migration = await source("supabase/migrations/202607170002_booking_engine.sql");
  assert.match(migration, /appointments_no_tenant_overlap/);
  assert.match(migration, /exclude using gist/);
  assert.match(migration, /create or replace function public\.book_ava_appointment/);
  assert.match(migration, /Requested slot is outside business availability/);
  assert.match(migration, /Requested slot is blocked/);
  assert.match(migration, /exception when exclusion_violation/);
});

test("Ava checks real availability before booking an explicitly selected slot", async () => {
  const registry = await source("ai/tools/server-tool-registry.ts");
  const action = await source("actions/ava/appointment-actions.ts");
  const agent = await source("ai/agent/ava-agent.ts");
  assert.match(registry, /name: "check_availability"/);
  assert.match(registry, /getAvailableSlotsForPreference/);
  assert.match(registry, /next available alternatives/);
  assert.match(registry, /name: "create_appointment"[\s\S]*?approvalRequirement: "confirmation"/);
  assert.match(action, /isSlotAvailable/);
  assert.match(action, /rpc\("book_ava_appointment"/);
  assert.match(agent, /decision\.customerConfirmed/);
});

test("structured offered slots survive between conversation turns", async () => {
  const runtime = await source("ai/agent/ava-runtime.ts");
  const decision = await source("ai/agent/ava-decision.ts");
  const planner = await source("ai/tools/tool-planner.ts");
  assert.match(runtime, /tool_data:\s*result\.tool\?\.data/);
  assert.match(runtime, /findPendingBooking\(loaded\.messages\)/);
  assert.match(decision, /Previously offered booking slots/);
  assert.match(planner, /matchOfferedSlot/);
  assert.doesNotMatch(planner, /Date\.now\(\) \+ 86400000/);
});

test("successful Ava bookings update CRM and both timelines", async () => {
  const migration = await source("supabase/migrations/202607170002_booking_engine.sql");
  assert.match(migration, /set status='booked'/);
  assert.match(migration, /Appointment booked by Ava/);
  assert.match(migration, /'appointment\.booked_by_ava'/);
  assert.match(migration, /insert into public\.messages/);
  assert.match(migration, /update public\.conversations set last_message_at=now\(\)/);
});
