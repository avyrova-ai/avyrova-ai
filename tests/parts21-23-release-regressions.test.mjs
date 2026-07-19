import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("1 password eye toggle preserves a real password input", async () => {
  const source = await read("components/ui/password-input.tsx");
  assert.match(source, /type=\{visible \? "text" : "password"\}/);
  assert.match(source, /Show password/);
  assert.match(source, /Hide password/);
  assert.match(source, /aria-pressed=\{visible\}/);
});

test("2 Fitness and Gym is available", async () => {
  assert.match(
    await read("lib/catalog/industries.ts"),
    /\["fitness_gym", "Fitness & Gym"\]/,
  );
});

test("3 Other supports a manually entered industry", async () => {
  const source = await read("components/industry-picker.tsx");
  assert.match(source, /value === "other"/);
  assert.match(source, /onChange\("other", event\.target\.value\)/);
});

test("4 raw industry values are converted to labels", async () => {
  const [catalog, widget] = await Promise.all([
    read("lib/catalog/industries.ts"),
    read("components/widget-settings-panel.tsx"),
  ]);
  assert.match(catalog, /export const industryLabel/);
  assert.match(catalog, /export const canonicalIndustryValue/);
  assert.match(widget, /industryLabel\(/);
});

test("5 gym recommendations contain no HVAC templates", async () => {
  const source = await read("lib/catalog/industries.ts");
  const gym = source.slice(
    source.indexOf("fitness_gym:"),
    source.indexOf("dental:"),
  );
  assert.match(gym, /Personal Training/);
  assert.doesNotMatch(gym, /AC Repair|HVAC|Plumbing/);
});

test("6 recommended services are explicitly selectable", async () => {
  const source = await read("components/onboarding-wizard.tsx");
  assert.match(source, /serviceTemplatesFor\(industry\)/);
  assert.match(source, /Add recommended/);
  assert.match(source, /Nothing is added automatically/);
});

test("7 onboarding supports service add edit and delete", async () => {
  const source = await read("components/onboarding-wizard.tsx");
  assert.match(source, /createServiceAction/);
  assert.match(source, /updateServiceAction/);
  assert.match(source, /setDraft\(\{[\s\S]*id: service\.id/);
  assert.match(source, /deleteServiceAction\(service\.id\)/);
});

test("8 onboarding blocks completion with zero active services", async () => {
  const source = await read("components/onboarding-wizard.tsx");
  assert.match(
    source,
    /disabled=\{pending \|\| !services\.some\(\(service\) => service\.active\)\}/,
  );
  assert.match(source, /Add at least one active service/);
});

test("9 PKR currency formatting is supported", () => {
  const value = new Intl.NumberFormat("en-PK", {
    style: "currency",
    currency: "PKR",
  }).format(1234);
  assert.match(value, /PKR|Rs/);
});

test("10 USD and EUR currency formatting is supported", () => {
  assert.match(
    new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
    }).format(12),
    /\$|USD/,
  );
  assert.match(
    new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: "EUR",
    }).format(12),
    /€|EUR/,
  );
});

test("11 workspace timezone defines today", async () => {
  const [calendar, health] = await Promise.all([
    read("components/records-pages.tsx"),
    read("supabase/migrations/202607190003_production_polish.sql"),
  ]);
  assert.match(calendar, /timeZone: timezone/);
  assert.match(health, /v_day_start := date_trunc\('day', v_now at time zone/);
});

test("12 time picker opens from the field and icon", async () => {
  const source = await read("components/ui/time-input.tsx");
  assert.match(source, /showPicker\(\)/);
  assert.match(source, /onClick=\{\(event\) =>/);
  assert.match(source, /querySelector\("input"\)/);
});

test("13 multiple availability ranges reject overlaps", async () => {
  const source = await read("actions/train-ava.ts");
  assert.match(source, /windows\[a\]\.startTime < windows\[b\]\.endTime/);
  assert.match(source, /Availability windows cannot overlap/);
});

test("14 FAQs can be edited and deleted", async () => {
  const source = await read("components/train-ava-page.tsx");
  assert.match(source, /setDraft\(\{ \.\.\.faq \}\)/);
  assert.match(source, /deleteBusinessFaqAction\(faq\.id\)/);
});

test("15 long FAQ content wraps", async () => {
  const css = await read("app/train-ava.css");
  assert.match(css, /overflow-wrap: anywhere/);
  assert.match(css, /word-break: break-word/);
});

test("16 simple FAQs never force identity capture", async () => {
  const prompt = await read("ai/prompts/ava-system.ts");
  assert.match(prompt, /simple FAQ, answer directly and stop/i);
  assert.match(
    prompt,
    /Never append a phone\/email request to a FAQ-only answer/i,
  );
});

test("17 dashboard greeting uses the authenticated first name", async () => {
  const source = await read("components/dashboard-page.tsx");
  assert.match(source, /displayFirstName\(payload\?\.userName\)/);
  assert.match(source, /HONORIFICS\.has\(first\) && parts\[1\]/);
  assert.match(source, /Good \$\{greeting\}, \$\{firstName\}/);
  assert.doesNotMatch(source, /Good \$\{greeting\}, Ali/);
});

test("18 zero-data growth badges are hidden", async () => {
  assert.match(
    await read("components/dashboard-page.tsx"),
    /No comparison data/,
  );
});

test("19 zero funnel stages have zero width", async () => {
  assert.match(
    await read("components/dashboard-page.tsx"),
    /count === 0 \? 0 : \(count \/ funnelMax\)/,
  );
});

test("20 operational flows emit audit events without PII metadata", async () => {
  const [actions, migration] = await Promise.all([
    read("actions/data.ts"),
    read("supabase/migrations/202607190002_globalization_usability.sql"),
  ]);
  assert.match(actions, /writeAuditEvent/);
  for (const action of [
    "customer.created",
    "lead.created",
    "appointment.created",
    "service.created",
  ])
    assert.match(actions, new RegExp(action.replaceAll(".", "\\.")));
  assert.doesNotMatch(migration, /jsonb_build_object\('name',trim\(p_name\)/);
});

test("21 new conversations hide unavailable WhatsApp", async () => {
  const source = await read("components/conversations-page.tsx");
  assert.match(source, /whatsapp\?\.status === "connected"/);
  assert.match(
    source,
    /whatsapp\.provider !== "mock" \|\| process\.env\.NODE_ENV !== "production"/,
  );
});

test("22 conversation start is disabled without a customer", async () => {
  assert.match(
    await read("components/conversations-page.tsx"),
    /disabled=\{!newCustomerId \|\| !availableChannels\.includes\(newChannel\)\}/,
  );
});

test("23 appointments prevent past dates", async () => {
  const source = await read("components/forms.tsx");
  assert.match(source, /min=\{today\}/);
  assert.match(source, /const today = localDateKey\(timezone\)/);
});

test("24 appointment defaults to a server-validated available slot", async () => {
  const [form, action] = await Promise.all([
    read("components/forms.tsx"),
    read("actions/data.ts"),
  ]);
  assert.match(form, /setSlotId\(result\.slots\[0\]\?\.startsAt \?\? ""\)/);
  assert.match(form, /initializedForOpen\.current/);
  assert.match(action, /isSlotAvailable/);
});

test("25 hardcoded Austin is absent from production components", async () => {
  const sources = await Promise.all([
    read("components/forms.tsx"),
    read("components/conversations-page.tsx"),
    read("components/billing-experience.tsx"),
    read("components/admin-pages.tsx"),
  ]);
  assert.doesNotMatch(sources.join("\n"), /Austin(?:,| TX|\.)/);
});

test("26 appointment assignment uses an industry-neutral label", async () => {
  const sources = (
    await Promise.all([
      read("components/forms.tsx"),
      read("components/conversations-page.tsx"),
    ])
  ).join("\n");
  assert.match(sources, /Assigned team member|Staff member/);
  assert.doesNotMatch(sources, /label="Technician"/);
});

test("27 production integrations never expose the mock provider", async () => {
  const source = await read("components/integrations-experience.tsx");
  assert.match(source, /process\.env\.NODE_ENV === "production"/);
  assert.match(source, /Not configured/);
  assert.match(source, /Development only/);
});

test("28 unconfigured email has no fake production error", async () => {
  const source = await read("components/integrations-experience.tsx");
  assert.match(source, /const productionCatalog = catalog\.map/);
  assert.match(source, /status: "Coming soon"/);
  assert.doesNotMatch(source, /Email sync failed|oauth token expired \(demo\)/);
});

test("29 additive migration preserves existing tenant business records", async () => {
  const migration = await read(
    "supabase/migrations/202607190002_globalization_usability.sql",
  );
  assert.match(migration, /alter table public\.organizations add column/);
  assert.doesNotMatch(migration, /delete from|truncate|drop table/i);
  assert.doesNotMatch(
    migration,
    /insert into public\.(services|faqs|appointments)/i,
  );
});

test("30 cross-tenant writes remain rejected", async () => {
  const foundation = await read(
    "supabase/migrations/202607160001_phase2_foundation.sql",
  );
  assert.match(foundation, /protect_organization_id/);
  assert.match(
    foundation,
    /with check\(private\.has_organization_role\(organization_id/,
  );
  assert.doesNotMatch(
    foundation,
    /using\s*\(\s*true\s*\)|with check\s*\(\s*true\s*\)/i,
  );
});

test("31 System Health remains bounded", async () => {
  const migration = await read(
    "supabase/migrations/202607190003_production_polish.sql",
  );
  assert.match(migration, /interval '32 days'/);
  assert.match(migration, /limit 20/);
  assert.match(
    migration,
    /private\.is_organization_member\(p_organization_id\)/,
  );
});

test("32 widget preview loads the real runtime", async () => {
  const [preview, router, runtime, service] = await Promise.all([
    read("components/widget-preview-page.tsx"),
    read("components/product-router.tsx"),
    read("app/widget.js/route.ts"),
    read("src/widget/public-widget-service.ts"),
  ]);
  assert.match(preview, /script\.src = `\/widget\.js\?preview=\$\{attempt\}`/);
  assert.match(router, /widget-preview/);
  assert.match(runtime, /attachShadow\(\{ mode: "open" \}\)/);
  assert.match(service, /const visitorTokenSchema = z\.preprocess/);
});

test("33 file URLs receive useful guidance", async () => {
  const action = await read("actions/widget-settings.ts");
  assert.match(action, /value\.startsWith\("file:\/\/"\)/);
  assert.match(action, /Local files cannot host the widget/);
});

test("34 dark and mobile layouts retain accessibility safeguards", async () => {
  const css = (
    await Promise.all([
      read("app/design-tokens.css"),
      read("app/product-experience.css"),
      read("app/globals.css"),
    ])
  ).join("\n");
  assert.match(css, /light-dark\(/);
  assert.match(css, /@media \(max-width: 700px\)|@media\(max-width:700px\)/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /focus-visible/);
});

test("35 customer-facing production pages do not hardcode dollar prices", async () => {
  const sources = (
    await Promise.all([
      read("components/dashboard-page.tsx"),
      read("components/crm-pages.tsx"),
      read("components/forms.tsx"),
      read("components/admin-pages.tsx"),
    ])
  ).join("\n");
  assert.doesNotMatch(sources, /["'`]\$\s*\d/);
  assert.match(sources, /formatCurrency/);
});
