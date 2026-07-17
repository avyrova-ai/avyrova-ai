import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Train Ava route exposes every training workspace", async () => {
  const [router,page,nav]=await Promise.all([read("components/product-router.tsx"),read("components/train-ava-page.tsx"),read("components/app-shell.tsx")]);
  assert.match(router,/"train-ava": TrainAvaPage/);
  assert.match(nav,/\["Train Ava", "\/train-ava"/);
  for(const section of ["Business Profile","Services","Pricing","FAQs","Policies","Knowledge Documents","Availability","Test Ava"]) assert.match(page,new RegExp(section));
});

test("training writes are server validated and tenant scoped", async () => {
  const actions=await read("actions/train-ava.ts");
  assert.match(actions,/"use server"/);
  assert.match(actions,/repositoryContext\(\)/);
  assert.match(actions,/\.eq\("organization_id",organizationId\)/);
  assert.match(actions,/replace_business_availability/);
  assert.doesNotMatch(actions,/organizationId:z\.string/);
});

test("training tables have RLS and role-based write policies", async () => {
  const migration=await read("supabase/migrations/202607170003_ava_training_center.sql");
  for(const table of ["business_faqs","business_policies"]) {
    assert.match(migration,new RegExp(`alter table public\\.${table} enable row level security`));
    assert.match(migration,new RegExp(`array\\['${table === "business_faqs" ? "business_faqs','business_policies" : "business_faqs','business_policies"}`));
  }
  assert.match(migration,/private\.has_organization_role/);
  assert.doesNotMatch(migration,/using\s*\(\s*true\s*\)/i);
});

test("sandbox uses provider and knowledge abstractions without mutating CRM", async () => {
  const actions=await read("actions/train-ava.ts");
  const sandbox=actions.slice(actions.indexOf("export async function testAvaTrainingAction"));
  assert.match(sandbox,/KnowledgeRetriever/);
  assert.match(sandbox,/AvaDecisionEngine/);
  assert.match(sandbox,/getAIProvider/);
  assert.doesNotMatch(sandbox,/\.insert\(|\.update\(|\.delete\(/);
});

test("live conversation context consumes trained profile, FAQs and policies", async () => {
  const service=await read("src/conversations/conversation-service.ts");
  assert.match(service,/business_faqs/);
  assert.match(service,/business_policies/);
  assert.match(service,/Business profile/);
});
