-- Revenue analytics & business intelligence foundation.
-- Adds explicit appointment attribution (who booked, from where), a tenant-scoped
-- aggregation RPC for the analytics experience, and an audit-log insert policy so
-- application code can emit analytics events under user context.
-- Aggregates existing records only — no duplicated analytics tables.

-- 1. Appointment attribution. Revenue is never invented: it derives from the
--    linked service's price, and attribution from these explicit columns.
alter table public.appointments
  add column booked_by text not null default 'manual' check (booked_by in ('ava','manual')),
  add column source text not null default 'manual' check (source in ('ava','website_widget','manual','whatsapp','sms'));

-- Backfill: Ava bookings were previously identifiable only by their note.
update public.appointments set booked_by='ava', source='ava' where notes ilike '%Booked by Ava%';

create index appointments_org_attribution on public.appointments(organization_id, booked_by, status);

-- 2. Analytics events: audit_logs is the event stream. Allow operators (including
--    agents — the Ava runtime acts with agent-level grants) to insert events.
create policy audit_operator_insert on public.audit_logs for insert to authenticated
  with check (private.has_organization_role(organization_id, array['owner','admin','manager','agent']::public.organization_role[]));

-- 3. Ava's atomic booking now records attribution and a revenue.attributed event.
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
  v_service_price numeric;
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

  select service.duration_minutes,service.name,service.starting_price into v_duration,v_service_name,v_service_price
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
    insert into public.appointments(organization_id,customer_id,service_id,starts_at,ends_at,status,notes,booked_by,source)
    values(p_organization_id,p_customer_id,p_service_id,p_starts_at,v_ends_at,'confirmed','Booked by Ava','ava','ava')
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
  insert into public.audit_logs(organization_id,action,entity_type,entity_id,new_values,metadata)
  values(p_organization_id,'revenue.attributed','appointment',v_appointment_id,jsonb_build_object('estimated_value',coalesce(v_service_price,0),'service',v_service_name,'booked_by','ava','source','ava'),jsonb_build_object('conversation_id',p_conversation_id,'basis','service_starting_price'));

  return query select v_appointment_id,v_ends_at,v_lead_id;
end; $$;

revoke all on function public.book_ava_appointment(uuid,uuid,uuid,uuid,timestamptz) from public,anon;
grant execute on function public.book_ava_appointment(uuid,uuid,uuid,uuid,timestamptz) to authenticated,service_role;

-- 4. Tenant-scoped analytics aggregation. Server-side only; aggregates existing
--    rows in one round trip. Revenue derives strictly from service prices —
--    unpriced appointments are counted separately, never estimated.
create or replace function public.get_revenue_analytics(p_organization_id uuid, p_start timestamptz, p_end timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not private.is_organization_member(p_organization_id) then raise exception 'Forbidden' using errcode='42501'; end if;
  return jsonb_build_object(
    'conversations', (
      select jsonb_build_object(
        'total', count(*),
        'ai_handled', count(*) filter (where ai_handling_enabled),
        'human_takeover', count(*) filter (where not ai_handling_enabled),
        'needs_attention', count(*) filter (where priority <> 'normal' and status = 'open')
      )
      from public.conversations
      where organization_id = p_organization_id and created_at between p_start and p_end
    ),
    'messages', (
      select jsonb_build_object(
        'total', count(*),
        'ai_messages', count(*) filter (where sender_type = 'ai'),
        'human_messages', count(*) filter (where sender_type = 'human')
      )
      from public.messages
      where organization_id = p_organization_id and created_at between p_start and p_end
    ),
    'average_response_seconds', (
      select coalesce(round(avg(extract(epoch from (response.created_at - customer_message.created_at)))::numeric, 2), 0)
      from public.messages customer_message
      cross join lateral (
        select created_at from public.messages response
        where response.conversation_id = customer_message.conversation_id
          and response.created_at > customer_message.created_at
          and response.sender_type in ('ai','human')
        order by response.created_at limit 1
      ) response
      where customer_message.organization_id = p_organization_id
        and customer_message.sender_type = 'customer'
        and customer_message.created_at between p_start and p_end
    ),
    'leads', (
      select jsonb_build_object(
        'total', count(*),
        'qualified', count(*) filter (where status in ('qualified','booked','converted')),
        'booked', count(*) filter (where status = 'booked'),
        'converted', count(*) filter (where status = 'converted'),
        'by_source', coalesce((
          select jsonb_object_agg(source, total)
          from (select source, count(*) total from public.leads
                where organization_id = p_organization_id and created_at between p_start and p_end group by source) grouped
        ), '{}')
      )
      from public.leads
      where organization_id = p_organization_id and created_at between p_start and p_end
    ),
    'appointments', (
      select jsonb_build_object(
        'total', count(*),
        'by_ava', count(*) filter (where booked_by = 'ava'),
        'completed', count(*) filter (where status = 'completed'),
        'cancelled', count(*) filter (where status = 'cancelled'),
        'upcoming', count(*) filter (where status in ('pending','confirmed') and starts_at > now())
      )
      from public.appointments
      where organization_id = p_organization_id and created_at between p_start and p_end
    ),
    'revenue', (
      select jsonb_build_object(
        'estimated_total', coalesce(sum(service.starting_price) filter (where appointment.status in ('confirmed','completed')), 0),
        'by_ava', coalesce(sum(service.starting_price) filter (where appointment.status in ('confirmed','completed') and appointment.booked_by = 'ava'), 0),
        'completed_total', coalesce(sum(service.starting_price) filter (where appointment.status = 'completed'), 0),
        'unpriced_appointments', count(*) filter (where appointment.status in ('confirmed','completed') and coalesce(service.starting_price, 0) = 0),
        'by_service', coalesce((
          select jsonb_object_agg(name, total) from (
            select inner_service.name, sum(inner_service.starting_price) total
            from public.appointments inner_appointment
            join public.services inner_service on inner_service.id = inner_appointment.service_id
            where inner_appointment.organization_id = p_organization_id
              and inner_appointment.created_at between p_start and p_end
              and inner_appointment.status in ('confirmed','completed')
              and inner_service.starting_price > 0
            group by inner_service.name) grouped
        ), '{}'),
        'by_source', coalesce((
          select jsonb_object_agg(source, total) from (
            select inner_appointment.source, sum(inner_service.starting_price) total
            from public.appointments inner_appointment
            join public.services inner_service on inner_service.id = inner_appointment.service_id
            where inner_appointment.organization_id = p_organization_id
              and inner_appointment.created_at between p_start and p_end
              and inner_appointment.status in ('confirmed','completed')
            group by inner_appointment.source) grouped
        ), '{}')
      )
      from public.appointments appointment
      join public.services service on service.id = appointment.service_id
      where appointment.organization_id = p_organization_id and appointment.created_at between p_start and p_end
    ),
    'widget', (
      select jsonb_build_object(
        'visitors', count(*),
        'chats_started', count(*) filter (where conversation_id is not null)
      )
      from public.widget_visitor_sessions
      where organization_id = p_organization_id and created_at between p_start and p_end
    ),
    'events', coalesce((
      select jsonb_object_agg(action, total)
      from (select action, count(*) total from public.audit_logs
            where organization_id = p_organization_id and created_at between p_start and p_end
              and action in ('conversation.started','lead.created','appointment.booked_by_ava','revenue.attributed','handoff.requested')
            group by action) grouped
    ), '{}')
  );
end; $$;
grant execute on function public.get_revenue_analytics(uuid,timestamptz,timestamptz) to authenticated;
