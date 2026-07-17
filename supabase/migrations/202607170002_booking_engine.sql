-- Booking engine foundation: recurring business availability windows and one-off
-- blocked times. Services already carry duration/price/booking flags (phase 2),
-- so this migration only adds the scheduling layer.
-- Conventions follow phase 2 (organization_id tenancy, RLS tiers, shared triggers).

-- 1. Recurring weekly availability. Multiple windows per day are allowed
--    (e.g. Monday 09:00-12:00 and 13:00-17:00). Times are in the organization's
--    timezone (organizations.timezone); the availability engine converts to UTC.
create table public.business_availability (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6), -- 0 = Sunday
  start_time time not null,
  end_time time not null,
  created_at timestamptz not null default now(),
  check (end_time > start_time)
);

-- 2. One-off blocked periods (holidays, meetings, personal time). UTC instants.
create table public.blocked_times (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  reason text not null default '' ,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

-- The CRM pipeline records a successful Ava booking explicitly. Existing values
-- remain unchanged and the frontend title-cases this value like other stages.
alter type public.lead_status add value if not exists 'booked' after 'qualified';

-- GiST exclusion is the final concurrency guard. Even two simultaneous Ava
-- requests cannot create overlapping pending/confirmed appointments.
create extension if not exists btree_gist with schema extensions;
alter table public.appointments add constraint appointments_no_tenant_overlap
  exclude using gist (
    organization_id extensions.gist_uuid_ops with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending','confirmed'));

create index business_availability_org_day on public.business_availability(organization_id, day_of_week, start_time);
create index blocked_times_org_range on public.blocked_times(organization_id, starts_at, ends_at);
create index appointments_org_time_status on public.appointments(organization_id, starts_at, status);

-- Every workspace begins with an explicit schedule. It can be replaced with
-- multiple custom windows per day; the engine never invents hours at runtime.
create or replace function public.create_default_business_availability() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.business_availability(organization_id,day_of_week,start_time,end_time)
  select new.id,day,'09:00'::time,'17:00'::time from generate_series(1,5) day;
  return new;
end; $$;
create trigger create_workspace_business_availability after insert on public.organizations
  for each row execute function public.create_default_business_availability();

insert into public.business_availability(organization_id,day_of_week,start_time,end_time)
select organization.id,day,'09:00'::time,'17:00'::time
from public.organizations organization cross join generate_series(1,5) day
where not exists(select 1 from public.business_availability availability where availability.organization_id=organization.id);

do $$ declare t text; begin
  foreach t in array array['business_availability','blocked_times'] loop
    execute format('create trigger protect_%I_organization before update on public.%I for each row execute function public.protect_organization_id()', t, t);
  end loop;
end $$;

-- Atomic Ava booking boundary. Application code may check availability for a
-- friendly response, but this function is authoritative at write time.
create or replace function public.book_ava_appointment(
  p_organization_id uuid,
  p_customer_id uuid,
  p_service_id uuid,
  p_conversation_id uuid,
  p_starts_at timestamptz
) returns table(appointment_id uuid, ends_at timestamptz, lead_id uuid)
language plpgsql security definer set search_path=public,extensions,pg_temp as $$
declare
  v_timezone text;
  v_duration integer;
  v_service_name text;
  v_ends_at timestamptz;
  v_appointment_id uuid;
  v_lead_id uuid;
begin
  if auth.role()<>'service_role' and not private.has_organization_role(p_organization_id,array['owner','admin','manager','agent']::public.organization_role[]) then
    raise exception 'Forbidden' using errcode='42501';
  end if;

  select organization.timezone into v_timezone from public.organizations organization where organization.id=p_organization_id;
  if not found then raise exception 'Organization not found' using errcode='P0002'; end if;

  if not exists(select 1 from public.customers customer where customer.id=p_customer_id and customer.organization_id=p_organization_id) then
    raise exception 'Customer not found' using errcode='P0002';
  end if;
  if not exists(select 1 from public.conversations conversation where conversation.id=p_conversation_id and conversation.customer_id=p_customer_id and conversation.organization_id=p_organization_id) then
    raise exception 'Conversation not found' using errcode='P0002';
  end if;

  select service.duration_minutes,service.name into v_duration,v_service_name
  from public.services service
  where service.id=p_service_id and service.organization_id=p_organization_id and service.active and service.booking_enabled;
  if not found then raise exception 'Bookable service not found' using errcode='P0002'; end if;
  v_ends_at:=p_starts_at+make_interval(mins=>v_duration);

  if p_starts_at<=now()
    or extract(second from (p_starts_at at time zone v_timezone))<>0
    or mod(extract(minute from (p_starts_at at time zone v_timezone))::integer,30)<>0
    or not exists(
    select 1 from public.business_availability availability
    where availability.organization_id=p_organization_id
      and availability.day_of_week=extract(dow from (p_starts_at at time zone v_timezone))::integer
      and (p_starts_at at time zone v_timezone)::date=(v_ends_at at time zone v_timezone)::date
      and (p_starts_at at time zone v_timezone)::time>=availability.start_time
      and (v_ends_at at time zone v_timezone)::time<=availability.end_time
  ) then raise exception 'Requested slot is outside business availability' using errcode='22023'; end if;

  if exists(
    select 1 from public.blocked_times blocked
    where blocked.organization_id=p_organization_id
      and tstzrange(blocked.starts_at,blocked.ends_at,'[)') && tstzrange(p_starts_at,v_ends_at,'[)')
  ) then raise exception 'Requested slot is blocked' using errcode='23P01'; end if;

  begin
    insert into public.appointments(organization_id,customer_id,service_id,starts_at,ends_at,status,notes)
    values(p_organization_id,p_customer_id,p_service_id,p_starts_at,v_ends_at,'confirmed','Booked by Ava')
    returning id into v_appointment_id;
  exception when exclusion_violation then
    raise exception 'Requested slot is no longer available' using errcode='23P01';
  end;

  select lead.id into v_lead_id from public.leads lead
  where lead.organization_id=p_organization_id and lead.customer_id=p_customer_id
    and lead.status in ('new','contacted','qualified')
  order by lead.updated_at desc limit 1;
  if v_lead_id is not null then
    update public.leads set status='booked',notes=concat_ws(E'\n',notes,'Appointment booked by Ava') where id=v_lead_id;
  end if;

  insert into public.messages(organization_id,conversation_id,sender_type,body,message_type,delivery_status,metadata)
  values(p_organization_id,p_conversation_id,'system','Appointment booked by Ava','text','sent',jsonb_build_object('event','appointment.booked','appointment_id',v_appointment_id,'service',v_service_name,'starts_at',p_starts_at));
  update public.conversations set last_message_at=now() where id=p_conversation_id and organization_id=p_organization_id;
  insert into public.audit_logs(organization_id,action,entity_type,entity_id,new_values,metadata)
  values(p_organization_id,'appointment.booked_by_ava','appointment',v_appointment_id,jsonb_build_object('customer_id',p_customer_id,'service_id',p_service_id,'starts_at',p_starts_at,'ends_at',v_ends_at),jsonb_build_object('conversation_id',p_conversation_id));

  return query select v_appointment_id,v_ends_at,v_lead_id;
end; $$;

revoke all on function public.book_ava_appointment(uuid,uuid,uuid,uuid,timestamptz) from public,anon;
grant execute on function public.book_ava_appointment(uuid,uuid,uuid,uuid,timestamptz) to authenticated,service_role;

alter table public.business_availability enable row level security;
alter table public.blocked_times enable row level security;

do $$ declare t text; begin
  foreach t in array array['business_availability','blocked_times'] loop
    execute format('create policy %I_member_read on public.%I for select to authenticated using(private.is_organization_member(organization_id))', t, t);
    execute format('create policy %I_manager_insert on public.%I for insert to authenticated with check(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[]))', t, t);
    execute format('create policy %I_manager_update on public.%I for update to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[])) with check(private.is_organization_member(organization_id))', t, t);
    execute format('create policy %I_manager_delete on public.%I for delete to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[]))', t, t);
  end loop;
end $$;
