import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("onboarding_status table is tenant scoped with RLS and role-based writes", async () => {
  const migration = await read("supabase/migrations/202607180001_onboarding_experience.sql");
  assert.match(migration, /create table public\.onboarding_status/);
  for (const column of ["organization_id", "current_step", "completed_steps", "completed_at", "created_at", "updated_at"]) assert.match(migration, new RegExp(column));
  for (const step of ["business_profile", "services", "availability", "knowledge", "test_ava", "widget_setup", "completed"]) assert.match(migration, new RegExp(step));
  assert.match(migration, /alter table public\.onboarding_status enable row level security/);
  assert.match(migration, /private\.is_organization_member\(organization_id\)/);
  assert.match(migration, /private\.has_organization_role/);
  assert.match(migration, /references public\.organizations\(id\) on delete cascade/);
  assert.doesNotMatch(migration, /using\s*\(\s*true\s*\)/i);
});

test("new organizations receive an onboarding row automatically", async () => {
  const migration = await read("supabase/migrations/202607180001_onboarding_experience.sql");
  assert.match(migration, /create_default_onboarding_status/);
  assert.match(migration, /after insert on public\.organizations/);
  assert.match(migration, /insert into public\.onboarding_status\(organization_id\) select id from public\.organizations/);
});

test("onboarding actions are server validated and tenant scoped", async () => {
  const actions = await read("actions/onboarding.ts");
  assert.match(actions, /"use server"/);
  assert.match(actions, /repositoryContext\(\)/);
  assert.match(actions, /\.eq\("organization_id", organizationId\)/);
  assert.match(actions, /stepSchema\.safeParse/);
  assert.match(actions, /organization_id: organizationId/);
  assert.doesNotMatch(actions, /organizationId\s*:\s*z\.string/);
});

test("step completion advances and finishes only when required steps are done", async () => {
  const actions = await read("actions/onboarding.ts");
  const shared = await read("lib/onboarding.ts");
  assert.match(actions, /REQUIRED_ONBOARDING_STEPS\.every/);
  assert.match(actions, /completed_at/);
  assert.match(shared, /"business_profile", "services", "availability", "knowledge", "test_ava", "widget_setup"/);
  assert.match(shared, /REQUIRED_ONBOARDING_STEPS/);
});

test("setup wizard renders every step with next, back, save, and skip controls", async () => {
  const wizard = await read("components/onboarding-wizard.tsx");
  for (const label of ["Business profile", "Services", "Availability", "Knowledge", "Test Ava", "Widget setup"]) assert.match(wizard, new RegExp(label));
  assert.match(wizard, /Welcome to Avyrova 👋/);
  assert.match(wizard, /Let’s get Ava ready for your business/);
  assert.match(wizard, /Save and continue/);
  assert.match(wizard, /Back/);
  assert.match(wizard, /Skip for now/);
  assert.match(wizard, /Ava is Live!/);
  assert.match(wizard, /completeOnboardingStepAction/);
});

test("wizard reuses existing training, booking, knowledge, and widget systems", async () => {
  const wizard = await read("components/onboarding-wizard.tsx");
  assert.match(wizard, /saveBusinessProfileAction/);
  assert.match(wizard, /createServiceAction/);
  assert.match(wizard, /replaceBusinessAvailabilityAction/);
  assert.match(wizard, /saveBusinessFaqAction/);
  assert.match(wizard, /saveBusinessPolicyAction/);
  assert.match(wizard, /createKnowledgeDocumentAction/);
  assert.match(wizard, /testAvaTrainingAction/);
  assert.match(wizard, /saveWidgetSettingsAction/);
  assert.match(wizard, /data-business=/);
});

test("onboarding route resumes incomplete setup and redirects completed workspaces", async () => {
  const page = await read("app/onboarding/page.tsx");
  assert.match(page, /getOnboardingStatusAction\(\)/);
  assert.match(page, /if \(status\.completedAt && celebrate !== "1"\) redirect\("\/dashboard"\)/);
  assert.match(page, /OnboardingWizard/);
  assert.match(page, /OnboardingForm/);
  const workspace = await read("actions/workspace.ts");
  assert.match(workspace, /redirect\("\/onboarding"\)/);
});

test("dashboard shows setup progress until complete, then shows Ava active", async () => {
  const dashboard = await read("components/dashboard-page.tsx");
  assert.match(dashboard, /Welcome to Avyrova 👋/);
  assert.match(dashboard, /Complete Ava setup/);
  assert.match(dashboard, /setupIncomplete &&/);
  assert.match(dashboard, /onboarding\?\.completedAt \? `Ava is active/);
  assert.match(dashboard, /onboardingProgress/);
});

test("workspace payload exposes onboarding progress from the tenant-scoped table", async () => {
  const loader = await read("lib/backend/load-workspace.ts");
  assert.match(loader, /from\("onboarding_status"\)/);
  assert.match(loader, /\.eq\("organization_id",organizationId\)/);
  assert.match(loader, /onboarding:\{currentStep:string;completedSteps:string\[\];completedAt:string\|null\}\|null/);
});
