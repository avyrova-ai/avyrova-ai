-- Ava Training Center: organization profile, curated FAQs and policies.
alter table public.organizations
  add column if not exists description text not null default '',
  add column if not exists location text not null default '',
  add column if not exists phone text,
  add column if not exists website text;

create table public.business_faqs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  question text not null check (char_length(question) between 3 and 500),
  answer text not null check (char_length(answer) between 1 and 5000),
  category text not null default 'general',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.business_policies (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 200),
  content text not null check (char_length(content) between 1 and 10000),
  category text not null default 'general',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index business_faqs_org_category on public.business_faqs(organization_id, category);
create index business_policies_org_category on public.business_policies(organization_id, category);

do $$ declare t text; begin
  foreach t in array array['business_faqs','business_policies'] loop
    execute format('create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('create trigger protect_%I_organization before update on public.%I for each row execute function public.protect_organization_id()', t, t);
  end loop;
end $$;

alter table public.business_faqs enable row level security;
alter table public.business_policies enable row level security;

do $$ declare t text; begin
  foreach t in array array['business_faqs','business_policies'] loop
    execute format('create policy %I_member_read on public.%I for select to authenticated using(private.is_organization_member(organization_id))', t, t);
    execute format('create policy %I_manager_insert on public.%I for insert to authenticated with check(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[]))', t, t);
    execute format('create policy %I_manager_update on public.%I for update to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[])) with check(private.is_organization_member(organization_id))', t, t);
    execute format('create policy %I_manager_delete on public.%I for delete to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[]))', t, t);
  end loop;
end $$;

-- Replaces a weekly schedule as one transaction. RLS-equivalent authorization is
-- enforced inside the definer function and every inserted row receives the
-- caller's active organization, never a browser-supplied row organization.
create or replace function public.replace_business_availability(p_organization_id uuid, p_windows jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare v_window jsonb; v_day integer; v_start time; v_end time;
begin
  if auth.role()<>'service_role' and not private.has_organization_role(p_organization_id,array['owner','admin','manager']::public.organization_role[]) then
    raise exception 'Forbidden' using errcode='42501';
  end if;
  if jsonb_typeof(p_windows)<>'array' or jsonb_array_length(p_windows)>42 then
    raise exception 'Invalid availability windows' using errcode='22023';
  end if;
  delete from public.business_availability where organization_id=p_organization_id;
  for v_window in select value from jsonb_array_elements(p_windows) loop
    v_day:=(v_window->>'day_of_week')::integer;
    v_start:=(v_window->>'start_time')::time;
    v_end:=(v_window->>'end_time')::time;
    if v_day not between 0 and 6 or v_end<=v_start then raise exception 'Invalid availability window' using errcode='22023'; end if;
    if exists(select 1 from public.business_availability where organization_id=p_organization_id and day_of_week=v_day and start_time<v_end and end_time>v_start) then
      raise exception 'Availability windows cannot overlap' using errcode='23P01';
    end if;
    insert into public.business_availability(organization_id,day_of_week,start_time,end_time) values(p_organization_id,v_day,v_start,v_end);
  end loop;
end; $$;
revoke all on function public.replace_business_availability(uuid,jsonb) from public,anon;
grant execute on function public.replace_business_availability(uuid,jsonb) to authenticated,service_role;

