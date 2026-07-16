-- Avyrova Phase 2: multi-tenant schema, RLS, auth automation, usage limits, storage and analytics.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create type public.organization_role as enum ('owner','admin','manager','agent','viewer');
create type public.member_status as enum ('active','invited','suspended');
create type public.subscription_plan as enum ('starter','growth','pro','enterprise');
create type public.subscription_status as enum ('trialing','active','past_due','cancelled');
create type public.cycle_status as enum ('active','closed');
create type public.lead_status as enum ('new','qualified','contacted','converted','lost');
create type public.conversation_status as enum ('open','resolved');
create type public.sender_type as enum ('customer','ai','human','system');
create type public.appointment_status as enum ('pending','confirmed','completed','cancelled');
create type public.integration_status as enum ('disconnected','connected','error');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '', avatar_url text, phone text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.organizations (
  id uuid primary key default gen_random_uuid(), name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'), industry text not null default 'home_services',
  timezone text not null default 'America/Chicago', currency text not null default 'USD', country text not null default 'US', logo_url text,
  created_by uuid not null references auth.users(id), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.organization_members (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade, role public.organization_role not null default 'agent',
  status public.member_status not null default 'active', joined_at timestamptz not null default now(), unique(organization_id,user_id)
);
create table public.organization_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  ai_name text not null default 'Ava', ai_enabled boolean not null default true, tone text not null default 'professional',
  greeting_message text not null default 'Hi! I’m Ava, Avyrova’s AI receptionist. How can I help today?', response_length text not null default 'balanced',
  business_hours jsonb not null default '{"monday":{"open":"08:00","close":"18:00"},"tuesday":{"open":"08:00","close":"18:00"},"wednesday":{"open":"08:00","close":"18:00"},"thursday":{"open":"08:00","close":"18:00"},"friday":{"open":"08:00","close":"18:00"}}',
  after_hours_behavior text not null default 'offer_callback', human_handoff_rules text not null default 'Handoff when requested or when a complaint is detected.',
  emergency_keywords text[] not null default array['gas leak','fire','sparking','carbon monoxide'], notification_preferences jsonb not null default '{}', updated_at timestamptz not null default now()
);
create table public.subscriptions (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  plan public.subscription_plan not null default 'growth', status public.subscription_status not null default 'trialing',
  billing_cycle_start timestamptz not null default now(), billing_cycle_end timestamptz not null default (now()+interval '30 days'),
  conversation_limit integer not null default 2000 check(conversation_limit>=0), extra_conversation_credits integer not null default 0 check(extra_conversation_credits>=0),
  automatic_overage_enabled boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.usage_cycles (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  starts_at timestamptz not null, ends_at timestamptz not null, included_conversations integer not null check(included_conversations>=0),
  used_conversations integer not null default 0 check(used_conversations>=0), extra_credits_used integer not null default 0 check(extra_credits_used>=0),
  status public.cycle_status not null default 'active', created_at timestamptz not null default now(), check(ends_at>starts_at)
);
create unique index usage_cycles_one_active on public.usage_cycles(organization_id) where status='active';
create table public.customers (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null, email text, phone text, location text, preferred_channel text, tags text[] not null default '{}', status text not null default 'active',
  lifetime_value numeric(12,2) not null default 0, last_contact_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.services (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null, category text not null, description text not null default '', starting_price numeric(12,2) not null default 0,
  duration_minutes integer not null default 60 check(duration_minutes>0), active boolean not null default true, booking_enabled boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index services_org_lower_name on public.services(organization_id,lower(name));
create table public.leads (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade, service_id uuid references public.services(id) on delete set null,
  source text not null default 'manual', status public.lead_status not null default 'new', estimated_value numeric(12,2) not null default 0,
  assigned_to uuid references auth.users(id) on delete set null, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.conversations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade, channel text not null, status public.conversation_status not null default 'open',
  assigned_to uuid references auth.users(id) on delete set null, ai_handling_enabled boolean not null default true, unread_count integer not null default 0 check(unread_count>=0),
  last_message_at timestamptz not null default now(), resolved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.messages (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade, sender_type public.sender_type not null,
  sender_user_id uuid references auth.users(id) on delete set null, body text not null check(char_length(body) between 1 and 10000),
  message_type text not null default 'text', external_message_id text, delivery_status text not null default 'sent', metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.appointments (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade, service_id uuid not null references public.services(id) on delete restrict,
  assigned_to uuid references auth.users(id) on delete set null, starts_at timestamptz not null, ends_at timestamptz not null,
  status public.appointment_status not null default 'pending', location text, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), check(ends_at>starts_at)
);
create table public.knowledge_base_entries (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  category text not null, title text not null, content text not null, active boolean not null default true, sort_order integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.faqs (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  question text not null, answer text not null, active boolean not null default true, sort_order integer not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.integrations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null, status public.integration_status not null default 'disconnected', configuration jsonb not null default '{}', last_synced_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id,provider)
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade, type text not null, title text not null, body text not null, read_at timestamptz,
  metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.internal_notes (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete cascade, conversation_id uuid references public.conversations(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete cascade, author_id uuid not null references auth.users(id), body text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check(num_nonnulls(customer_id,conversation_id,lead_id)>=1)
);
create table public.team_invitations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  email text not null, role public.organization_role not null default 'agent', status text not null default 'pending', token_hash text not null unique,
  invited_by uuid not null references auth.users(id), expires_at timestamptz not null default(now()+interval '7 days'), accepted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique(organization_id,email)
);
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null, action text not null, entity_type text not null, entity_id uuid,
  old_values jsonb, new_values jsonb, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.usage_events (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null, event_type text not null, quantity integer not null default 1 check(quantity>0),
  idempotency_key text not null unique, metadata jsonb not null default '{}', created_at timestamptz not null default now()
);

create index org_members_user_active on public.organization_members(user_id,organization_id) where status='active';
create index customers_org_created on public.customers(organization_id,created_at desc);
create index leads_org_status on public.leads(organization_id,status,created_at desc);
create index conversations_org_activity on public.conversations(organization_id,last_message_at desc);
create index messages_conversation_created on public.messages(conversation_id,created_at);
create index appointments_org_start on public.appointments(organization_id,starts_at);
create index notifications_user_unread on public.notifications(organization_id,user_id,created_at desc) where read_at is null;
create index usage_events_org_created on public.usage_events(organization_id,created_at desc);
create index audit_logs_org_created on public.audit_logs(organization_id,created_at desc);

create or replace function private.is_organization_member(p_organization_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.organization_members m where m.organization_id=p_organization_id and m.user_id=(select auth.uid()) and m.status='active');
$$;
create or replace function private.has_organization_role(p_organization_id uuid,p_roles public.organization_role[]) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists(select 1 from public.organization_members m where m.organization_id=p_organization_id and m.user_id=(select auth.uid()) and m.status='active' and m.role=any(p_roles));
$$;
create or replace function private.current_user_organization_ids() returns setof uuid language sql stable security definer set search_path=public,pg_temp as $$
  select organization_id from public.organization_members where user_id=(select auth.uid()) and status='active';
$$;
revoke all on all functions in schema private from public,anon,authenticated;
grant usage on schema private to authenticated;
grant execute on function private.is_organization_member(uuid),private.has_organization_role(uuid,public.organization_role[]),private.current_user_organization_ids() to authenticated;

create or replace function public.set_updated_at() returns trigger language plpgsql set search_path=public,pg_temp as $$ begin new.updated_at=now();return new;end;$$;
do $$ declare t text; begin foreach t in array array['profiles','organizations','organization_settings','subscriptions','customers','leads','conversations','appointments','services','knowledge_base_entries','faqs','integrations','internal_notes','team_invitations'] loop execute format('create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()',t,t); end loop; end $$;
create or replace function public.protect_organization_id() returns trigger language plpgsql set search_path=public,pg_temp as $$ begin if old.organization_id is distinct from new.organization_id then raise exception 'organization_id cannot be changed' using errcode='23514';end if;return new;end;$$;
do $$ declare t text;begin foreach t in array array['organization_members','organization_settings','subscriptions','usage_cycles','usage_events','customers','leads','conversations','messages','appointments','services','knowledge_base_entries','faqs','integrations','notifications','internal_notes','team_invitations','audit_logs'] loop execute format('create trigger protect_%I_organization before update on public.%I for each row execute function public.protect_organization_id()',t,t);end loop;end $$;

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$ begin
  insert into public.profiles(id,full_name) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')) on conflict(id) do nothing; return new;
end;$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create or replace function public.create_workspace(p_name text,p_slug text,p_industry text default 'home_services',p_timezone text default 'America/Chicago') returns uuid
language plpgsql security definer set search_path=public,extensions,pg_temp as $$ declare v_user uuid:=auth.uid();v_org uuid;v_start timestamptz:=now(); begin
  if v_user is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if char_length(trim(p_name))<2 or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' then raise exception 'Invalid workspace details' using errcode='22023'; end if;
  insert into public.organizations(name,slug,industry,timezone,created_by) values(trim(p_name),lower(p_slug),coalesce(p_industry,'home_services'),coalesce(p_timezone,'America/Chicago'),v_user) returning id into v_org;
  insert into public.organization_members(organization_id,user_id,role,status) values(v_org,v_user,'owner','active');
  insert into public.organization_settings(organization_id) values(v_org);
  insert into public.subscriptions(organization_id,plan,status,billing_cycle_start,billing_cycle_end,conversation_limit) values(v_org,'growth','trialing',v_start,v_start+interval '30 days',2000);
  insert into public.usage_cycles(organization_id,starts_at,ends_at,included_conversations,status) values(v_org,v_start,v_start+interval '30 days',2000,'active');
  insert into public.services(organization_id,name,category,description,starting_price,duration_minutes) values
    (v_org,'AC Repair','HVAC','Fast diagnostics and reliable cooling repairs.',149,90),(v_org,'AC Maintenance','HVAC','Seasonal tune-up for efficient systems.',99,60),(v_org,'Plumbing','Home Services','Repairs for leaks, clogs, fixtures, and pipes.',129,90);
  insert into public.knowledge_base_entries(organization_id,category,title,content,sort_order) values
    (v_org,'business','Business information',trim(p_name)||' provides trusted home services.',1),(v_org,'hours','Opening hours','Monday–Friday 8:00 AM–6:00 PM.',2),(v_org,'policy','Cancellation policy','Free cancellation up to 24 hours before an appointment.',3);
  insert into public.faqs(organization_id,question,answer,sort_order) values(v_org,'Which areas do you serve?','Update this answer with your service areas.',1),(v_org,'Do you offer emergency service?','Update this answer with your emergency availability.',2);
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,new_values) values(v_org,v_user,'workspace.created','organization',v_org,jsonb_build_object('name',trim(p_name)));
  return v_org;
exception when unique_violation then raise exception 'Workspace slug is already in use' using errcode='23505'; end;$$;
grant execute on function public.create_workspace(text,text,text,text) to authenticated;

create or replace function public.ai_conversation_session_counted(p_organization_id uuid,p_conversation_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select private.is_organization_member(p_organization_id) and exists(select 1 from public.usage_events where organization_id=p_organization_id and conversation_id=p_conversation_id and event_type='ai_conversation_session' and created_at>now()-interval '24 hours');
$$;
grant execute on function public.ai_conversation_session_counted(uuid,uuid) to authenticated;

create or replace function public.write_audit_log(p_organization_id uuid,p_action text,p_entity_type text,p_entity_id uuid default null,p_old_values jsonb default null,p_new_values jsonb default null,p_metadata jsonb default '{}') returns uuid language plpgsql security definer set search_path=public,pg_temp as $$ declare v_id uuid;begin
  if not private.has_organization_role(p_organization_id,array['owner','admin','manager']::public.organization_role[]) then raise exception 'Forbidden' using errcode='42501';end if;
  insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,old_values,new_values,metadata) values(p_organization_id,auth.uid(),p_action,p_entity_type,p_entity_id,p_old_values,p_new_values,p_metadata) returning id into v_id;return v_id;
end;$$;
grant execute on function public.write_audit_log(uuid,text,text,uuid,jsonb,jsonb,jsonb) to authenticated;

create or replace function public.consume_ai_conversation_allowance(p_organization_id uuid,p_conversation_id uuid,p_idempotency_key text)
returns table(allowed boolean,used integer,"limit" integer,remaining integer,percentage numeric,warning_level text)
language plpgsql security definer set search_path=public,pg_temp as $$ declare v_cycle public.usage_cycles%rowtype;v_sub public.subscriptions%rowtype;v_already boolean;v_total integer;v_remaining integer; begin
  if not private.is_organization_member(p_organization_id) then raise exception 'Forbidden' using errcode='42501'; end if;
  if not exists(select 1 from public.conversations where id=p_conversation_id and organization_id=p_organization_id) then raise exception 'Conversation not found' using errcode='P0002'; end if;
  select exists(select 1 from public.usage_events where organization_id=p_organization_id and idempotency_key=p_idempotency_key) into v_already;
  select * into v_cycle from public.usage_cycles where organization_id=p_organization_id and status='active' and now()>=starts_at and now()<ends_at for update;
  if not found then raise exception 'No active usage cycle' using errcode='P0002'; end if;
  select * into v_sub from public.subscriptions where organization_id=p_organization_id for update;
  v_total:=v_cycle.included_conversations+v_sub.extra_conversation_credits;
  if v_already or public.ai_conversation_session_counted(p_organization_id,p_conversation_id) then
    v_remaining:=greatest(0,v_total-v_cycle.used_conversations-v_cycle.extra_credits_used); return query select true,v_cycle.used_conversations+v_cycle.extra_credits_used,v_total,v_remaining,round(100.0*(v_cycle.used_conversations+v_cycle.extra_credits_used)/greatest(v_total,1),2),case when v_remaining=0 then 'exhausted' when 100.0*(v_cycle.used_conversations+v_cycle.extra_credits_used)/greatest(v_total,1)>=90 then 'ninety_percent' when 100.0*(v_cycle.used_conversations+v_cycle.extra_credits_used)/greatest(v_total,1)>=80 then 'eighty_percent' else 'normal' end; return;
  end if;
  if v_cycle.used_conversations<v_cycle.included_conversations then update public.usage_cycles set used_conversations=used_conversations+1 where id=v_cycle.id;
  elsif v_cycle.extra_credits_used<v_sub.extra_conversation_credits then update public.usage_cycles set extra_credits_used=extra_credits_used+1 where id=v_cycle.id;
  else return query select false,v_cycle.used_conversations+v_cycle.extra_credits_used,v_total,0,100::numeric,'exhausted';return; end if;
  insert into public.usage_events(organization_id,conversation_id,event_type,quantity,idempotency_key,metadata) values(p_organization_id,p_conversation_id,'ai_conversation_session',1,p_idempotency_key,jsonb_build_object('rolling_window_hours',24));
  select * into v_cycle from public.usage_cycles where id=v_cycle.id;v_remaining:=greatest(0,v_total-v_cycle.used_conversations-v_cycle.extra_credits_used);
  return query select true,v_cycle.used_conversations+v_cycle.extra_credits_used,v_total,v_remaining,round(100.0*(v_cycle.used_conversations+v_cycle.extra_credits_used)/greatest(v_total,1),2),case when v_remaining=0 then 'exhausted' when 100.0*(v_cycle.used_conversations+v_cycle.extra_credits_used)/greatest(v_total,1)>=90 then 'ninety_percent' when 100.0*(v_cycle.used_conversations+v_cycle.extra_credits_used)/greatest(v_total,1)>=80 then 'eighty_percent' else 'normal' end;
end;$$;
grant execute on function public.consume_ai_conversation_allowance(uuid,uuid,text) to authenticated;

create or replace function public.create_notification(p_organization_id uuid,p_user_id uuid,p_type text,p_title text,p_body text,p_metadata jsonb default '{}') returns uuid language plpgsql security definer set search_path=public,pg_temp as $$ declare v_id uuid;begin if not private.has_organization_role(p_organization_id,array['owner','admin','manager','agent']::public.organization_role[]) then raise exception 'Forbidden' using errcode='42501';end if;insert into public.notifications(organization_id,user_id,type,title,body,metadata) values(p_organization_id,p_user_id,p_type,p_title,p_body,p_metadata) returning id into v_id;return v_id;end;$$;
grant execute on function public.create_notification(uuid,uuid,text,text,text,jsonb) to authenticated;

create or replace function public.accept_team_invitation(p_token text) returns uuid language plpgsql security definer set search_path=public,auth,extensions,pg_temp as $$ declare v_invite public.team_invitations%rowtype;v_user uuid:=auth.uid();v_email text;begin
  if v_user is null then raise exception 'Authentication required' using errcode='42501';end if;
  select lower(email) into v_email from auth.users where id=v_user;
  select * into v_invite from public.team_invitations where token_hash=encode(digest(p_token,'sha256'),'hex') and status='pending' and expires_at>now() for update;
  if not found or lower(v_invite.email)<>v_email then raise exception 'Invitation is invalid or expired' using errcode='42501';end if;
  insert into public.organization_members(organization_id,user_id,role,status) values(v_invite.organization_id,v_user,v_invite.role,'active') on conflict(organization_id,user_id) do update set status='active';
  update public.team_invitations set status='accepted',accepted_at=now() where id=v_invite.id;
  return v_invite.organization_id;
end;$$;
grant execute on function public.accept_team_invitation(text) to authenticated;

create or replace function public.get_organization_analytics(p_organization_id uuid,p_start timestamptz,p_end timestamptz) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$ begin
  if not private.is_organization_member(p_organization_id) then raise exception 'Forbidden' using errcode='42501';end if;
  return jsonb_build_object(
    'conversations',(select count(*) from public.conversations where organization_id=p_organization_id and created_at between p_start and p_end),
    'leads',(select count(*) from public.leads where organization_id=p_organization_id and created_at between p_start and p_end),
    'appointments',(select count(*) from public.appointments where organization_id=p_organization_id and starts_at between p_start and p_end),
    'estimated_lead_value',(select coalesce(sum(estimated_value),0) from public.leads where organization_id=p_organization_id and created_at between p_start and p_end),
    'conversion_rate',(select round(100.0*count(*) filter(where status='converted')/greatest(count(*),1),2) from public.leads where organization_id=p_organization_id and created_at between p_start and p_end),
    'revenue_influenced',(select coalesce(sum(estimated_value) filter(where status='converted'),0) from public.leads where organization_id=p_organization_id and created_at between p_start and p_end),
    'ai_resolution_rate',(select round(100.0*count(*) filter(where status='resolved' and assigned_to is null)/greatest(count(*) filter(where status='resolved'),1),2) from public.conversations where organization_id=p_organization_id and created_at between p_start and p_end),
    'human_handoff_rate',(select round(100.0*count(*) filter(where assigned_to is not null)/greatest(count(*),1),2) from public.conversations where organization_id=p_organization_id and created_at between p_start and p_end),
    'average_response_seconds',(select coalesce(round(avg(extract(epoch from(response.created_at-customer_message.created_at)))::numeric,2),0) from public.messages customer_message cross join lateral(select created_at from public.messages response where response.conversation_id=customer_message.conversation_id and response.created_at>customer_message.created_at and response.sender_type in('ai','human') order by response.created_at limit 1)response where customer_message.organization_id=p_organization_id and customer_message.sender_type='customer' and customer_message.created_at between p_start and p_end),
    'leads_by_source',(select coalesce(jsonb_object_agg(source,total),'{}') from(select source,count(*) total from public.leads where organization_id=p_organization_id and created_at between p_start and p_end group by source)s),
    'appointments_by_service',(select coalesce(jsonb_object_agg(name,total),'{}') from(select sv.name,count(*) total from public.appointments a join public.services sv on sv.id=a.service_id where a.organization_id=p_organization_id and a.starts_at between p_start and p_end group by sv.name)s),
    'peak_conversation_hours',(select coalesce(jsonb_object_agg(conversation_hour,total),'{}') from(select to_char(created_at,'HH24') as conversation_hour,count(*) as total from public.conversations where organization_id=p_organization_id and created_at between p_start and p_end group by 1 order by 1)s)
  );end;$$;
grant execute on function public.get_organization_analytics(uuid,timestamptz,timestamptz) to authenticated;

create or replace function public.protect_member_role() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$ declare v_owners integer;begin
  if old.user_id=auth.uid() and old.role is distinct from new.role then raise exception 'You cannot change your own role' using errcode='42501';end if;
  if old.role='owner' and new.role<>'owner' then select count(*) into v_owners from public.organization_members where organization_id=old.organization_id and role='owner' and status='active';if v_owners<=1 then raise exception 'The final owner cannot be demoted' using errcode='23514';end if;end if;return new;end;$$;
create trigger protect_member_role before update on public.organization_members for each row execute function public.protect_member_role();

alter table public.profiles enable row level security;alter table public.organizations enable row level security;alter table public.organization_members enable row level security;alter table public.organization_settings enable row level security;alter table public.subscriptions enable row level security;alter table public.usage_cycles enable row level security;alter table public.usage_events enable row level security;alter table public.customers enable row level security;alter table public.leads enable row level security;alter table public.conversations enable row level security;alter table public.messages enable row level security;alter table public.appointments enable row level security;alter table public.services enable row level security;alter table public.knowledge_base_entries enable row level security;alter table public.faqs enable row level security;alter table public.integrations enable row level security;alter table public.notifications enable row level security;alter table public.internal_notes enable row level security;alter table public.team_invitations enable row level security;alter table public.audit_logs enable row level security;

create policy profiles_self_read on public.profiles for select to authenticated using(id=(select auth.uid()) or exists(select 1 from private.current_user_organization_ids() as o(organization_id) join public.organization_members m on m.organization_id=o.organization_id where m.user_id=profiles.id and m.status='active'));
create policy profiles_self_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy organizations_member_read on public.organizations for select to authenticated using(private.is_organization_member(id));
create policy organizations_admin_update on public.organizations for update to authenticated using(private.has_organization_role(id,array['owner','admin']::public.organization_role[])) with check(private.has_organization_role(id,array['owner','admin']::public.organization_role[]));
create policy members_member_read on public.organization_members for select to authenticated using(private.is_organization_member(organization_id));
create policy members_admin_insert on public.organization_members for insert to authenticated with check(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[]) and role<>'owner');
create policy members_admin_update on public.organization_members for update to authenticated using(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[])) with check(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[]));
create policy members_admin_delete on public.organization_members for delete to authenticated using(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[]) and role<>'owner' and user_id<>(select auth.uid()));

do $$ declare t text; begin foreach t in array array['organization_settings','subscriptions','usage_cycles','usage_events','customers','services','knowledge_base_entries','faqs','integrations'] loop execute format('create policy %I_member_read on public.%I for select to authenticated using(private.is_organization_member(organization_id))',t,t);end loop;end $$;
do $$ declare t text; begin foreach t in array array['customers','services','knowledge_base_entries','faqs','integrations'] loop execute format('create policy %I_operator_insert on public.%I for insert to authenticated with check(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'',''agent'']::public.organization_role[]))',t,t);execute format('create policy %I_operator_update on public.%I for update to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'',''agent'']::public.organization_role[])) with check(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'',''agent'']::public.organization_role[]))',t,t);execute format('create policy %I_manager_delete on public.%I for delete to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[]))',t,t);end loop;end $$;
create policy settings_admin_update on public.organization_settings for update to authenticated using(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[])) with check(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[]));

do $$ declare t text; begin foreach t in array array['leads','conversations','appointments'] loop execute format('create policy %I_member_read on public.%I for select to authenticated using(private.is_organization_member(organization_id))',t,t);execute format('create policy %I_operator_insert on public.%I for insert to authenticated with check(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'',''agent'']::public.organization_role[]))',t,t);execute format('create policy %I_assigned_update on public.%I for update to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[]) or (private.has_organization_role(organization_id,array[''agent'']::public.organization_role[]) and (assigned_to=(select auth.uid()) or assigned_to is null))) with check(private.is_organization_member(organization_id))',t,t);execute format('create policy %I_manager_delete on public.%I for delete to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[]))',t,t);end loop;end $$;
create policy messages_member_read on public.messages for select to authenticated using(private.is_organization_member(organization_id));
create policy messages_operator_insert on public.messages for insert to authenticated with check(private.has_organization_role(organization_id,array['owner','admin','manager','agent']::public.organization_role[]) and (sender_type<>'human' or sender_user_id=(select auth.uid())));
create policy notifications_own_read on public.notifications for select to authenticated using(private.is_organization_member(organization_id) and (user_id is null or user_id=(select auth.uid())));
create policy notifications_own_update on public.notifications for update to authenticated using(user_id=(select auth.uid()) and private.is_organization_member(organization_id)) with check(user_id=(select auth.uid()) and private.is_organization_member(organization_id));
create policy notes_member_read on public.internal_notes for select to authenticated using(private.is_organization_member(organization_id));
create policy notes_author_insert on public.internal_notes for insert to authenticated with check(private.has_organization_role(organization_id,array['owner','admin','manager','agent']::public.organization_role[]) and author_id=(select auth.uid()));
create policy notes_author_update on public.internal_notes for update to authenticated using(author_id=(select auth.uid())) with check(author_id=(select auth.uid()) and private.is_organization_member(organization_id));
create policy invitations_admin_all on public.team_invitations for all to authenticated using(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[])) with check(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[]) and role<>'owner');
create policy audit_manager_read on public.audit_logs for select to authenticated using(private.has_organization_role(organization_id,array['owner','admin','manager']::public.organization_role[]));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('organization-assets','organization-assets',false,2097152,array['image/png','image/jpeg','image/webp']),('avatars','avatars',false,2097152,array['image/png','image/jpeg','image/webp']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
create policy org_assets_read on storage.objects for select to authenticated using(bucket_id='organization-assets' and private.is_organization_member(((storage.foldername(name))[1])::uuid));
create policy org_assets_write on storage.objects for insert to authenticated with check(bucket_id='organization-assets' and private.has_organization_role(((storage.foldername(name))[1])::uuid,array['owner','admin']::public.organization_role[]));
create policy org_assets_update on storage.objects for update to authenticated using(bucket_id='organization-assets' and private.has_organization_role(((storage.foldername(name))[1])::uuid,array['owner','admin']::public.organization_role[])) with check(bucket_id='organization-assets' and private.has_organization_role(((storage.foldername(name))[1])::uuid,array['owner','admin']::public.organization_role[]));
create policy avatars_read on storage.objects for select to authenticated using(bucket_id='avatars');
create policy avatars_write on storage.objects for insert to authenticated with check(bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy avatars_update on storage.objects for update to authenticated using(bucket_id='avatars' and owner_id=(select auth.uid()::text)) with check(bucket_id='avatars' and owner_id=(select auth.uid()::text));

alter publication supabase_realtime add table public.messages,public.conversations,public.notifications,public.appointments;
grant usage on schema public to anon,authenticated;grant select,insert,update,delete on all tables in schema public to authenticated;grant usage,select on all sequences in schema public to authenticated;
