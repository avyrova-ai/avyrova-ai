import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root=new URL("../",import.meta.url);const read=path=>readFile(new URL(path,root),"utf8");
test("migration enables RLS without public allow-all policies",async()=>{const sql=await read("supabase/migrations/202607160001_phase2_foundation.sql");const tables=[...sql.matchAll(/create table public\.([a-z_]+)/g)].map(x=>x[1]);for(const table of tables)assert.match(sql,new RegExp(`alter table public\\.${table} enable row level security`),table);assert.doesNotMatch(sql,/using\s*\(\s*true\s*\)|with check\s*\(\s*true\s*\)/i);});
test("service role remains server-only",async()=>{const env=await read(".env.example"),admin=await read("lib/supabase/admin.ts"),browser=await read("lib/supabase/client.ts");assert.match(env,/SUPABASE_SERVICE_ROLE_KEY=/);assert.doesNotMatch(env,/NEXT_PUBLIC_SUPABASE_SERVICE_ROLE/);assert.match(admin,/server-only/);assert.doesNotMatch(browser,/SERVICE_ROLE/);});
test("business state is not persisted to localStorage",async()=>{const store=await read("store/app-store.ts");assert.doesNotMatch(store,/persist\s*\(|localStorage|avyrova-state/);});
test("realtime subscriptions are tenant filtered and cleaned up",async()=>{const realtime=await read("lib/supabase/realtime.ts");assert.match(realtime,/organization_id=eq\./);assert.match(realtime,/removeChannel/);});
test("database isolation verification covers required denial cases",async()=>{const sql=await read("supabase/tests/rls_verification.sql");for(const phrase of ["cross-tenant read","cross-tenant insert","agent","anonymous"])assert.match(sql,new RegExp(phrase,"i"));});
