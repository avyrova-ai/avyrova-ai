import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read=path=>readFile(new URL(`../${path}`,import.meta.url),"utf8");

test("workspace creation is localized and does not force home-service templates",async()=>{
  const sql=await read("supabase/migrations/202607190002_globalization_usability.sql");
  assert.match(sql,/create_workspace_localized/);
  assert.match(sql,/country_code/);assert.match(sql,/currency_code/);assert.match(sql,/locale/);
  assert.doesNotMatch(sql,/AC Repair|AC Maintenance|Plumbing|knowledge_base_entries/);
  assert.match(sql,/revoke all on function public\.create_workspace_localized[\s\S]*from public,anon/i);
});

test("industry catalogue and optional recommendations are globally reusable",async()=>{
  const source=await read("lib/catalog/industries.ts");
  for(const label of ["Fitness & Gym","Dental","Mental Health","Software & IT","Home Services","Nonprofit","Other"])assert.match(source,new RegExp(label.replace(/[&]/g,"&")));
  assert.match(source,/serviceTemplatesFor/);assert.match(source,/faqExamplesFor/);
  assert.match(source,/fitness_gym[\s\S]*Personal Training[\s\S]*Muay Thai Class/);
});

test("auth password controls remain hidden and accessible",async()=>{
  const [field,form]=await Promise.all([read("components/ui/password-input.tsx"),read("components/auth-form.tsx")]);
  assert.match(field,/type=\{visible\s*\?\s*"text"\s*:\s*"password"\}/);assert.match(field,/Show password/);assert.match(field,/Hide password/);assert.match(field,/selectionStart/);
  assert.match(form,/PasswordInput/);assert.match(form,/current-password/);assert.match(form,/new-password/);
});

test("Ava does not turn FAQ answers into identity collection",async()=>{
  const [prompt,decision]=await Promise.all([read("ai/prompts/ava-system.ts"),read("ai/agent/ava-decision.ts")]);
  assert.match(prompt,/simple FAQ, answer directly and stop/i);
  assert.match(prompt,/Never append a phone\/email request to a FAQ-only answer/i);
  assert.match(prompt,/Ask for one detail at a time/i);
  assert.match(decision,/Simple questions and FAQs are answered directly/);
  assert.match(decision,/declines to share contact details[\s\S]*do NOT select capture_customer_identity/i);
});

test("personalization uses authenticated profile and localized formatting",async()=>{
  const [dashboard,loader,localization]=await Promise.all([read("components/dashboard-page.tsx"),read("lib/backend/load-workspace.ts"),read("lib/localization.ts")]);
  assert.doesNotMatch(dashboard,/Good \$\{greeting\}, Ali/);assert.match(dashboard,/payload\?\.userName/);
  assert.match(loader,/display_name/);assert.match(loader,/user_metadata\?\.full_name/);assert.match(loader,/split\("@"\)/);
  for(const helper of ["formatCurrency","formatDate","formatTime","formatPhone"])assert.match(localization,new RegExp(helper));
});
