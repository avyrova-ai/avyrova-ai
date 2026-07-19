-- Run after `npx supabase db reset` using psql or the Supabase SQL editor.
-- These assertions document the expected RLS boundary; replace UUIDs with seeded IDs if changed.
-- Coverage: cross-tenant read, cross-tenant insert, agent owner-only action, anonymous read.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ begin
  if exists(select 1 from public.customers where organization_id='20000000-0000-4000-8000-000000000002') then raise exception 'RLS failure: org A read org B'; end if;
  begin insert into public.customers(organization_id,full_name) values('20000000-0000-4000-8000-000000000002','Cross tenant'); raise exception 'RLS failure: org A inserted org B'; exception when insufficient_privilege then null; end;
end $$;
rollback;

begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000003',true);
do $$ begin
  begin update public.organization_settings set ai_name='Unsafe' where organization_id='20000000-0000-4000-8000-000000000001'; if found then raise exception 'RLS failure: agent changed owner settings';end if; exception when insufficient_privilege then null; end;
end $$;
rollback;

begin;
set local role anon;
do $$ begin
  begin
    if exists(select 1 from public.customers) then
      raise exception 'RLS failure: anon read protected data';
    end if;
  exception when insufficient_privilege then
    null;
  end;
end $$;
rollback;
