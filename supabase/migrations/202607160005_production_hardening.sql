alter table public.ai_usage
  add column status text not null default 'completed' check (status in ('completed','failed')),
  add column latency_ms integer not null default 0 check (latency_ms >= 0),
  add column error_code text,
  add column attempt_count integer not null default 1 check (attempt_count > 0),
  add column fallback_used boolean not null default false;

alter table public.messages add constraint messages_id_organization_key unique (id, organization_id);
alter table public.ai_usage drop constraint ai_usage_conversation_id_fkey;
alter table public.ai_usage drop constraint ai_usage_message_id_fkey;
alter table public.ai_usage
  add constraint ai_usage_conversation_tenant_fkey foreign key (conversation_id, organization_id)
    references public.conversations(id, organization_id) on delete set null (conversation_id),
  add constraint ai_usage_message_tenant_fkey foreign key (message_id, organization_id)
    references public.messages(id, organization_id) on delete set null (message_id);

create index ai_usage_failures on public.ai_usage(organization_id, created_at desc) where status = 'failed';
create index leads_org_customer_updated on public.leads(organization_id, customer_id, updated_at desc);
create index conversations_org_customer_activity on public.conversations(organization_id, customer_id, last_message_at desc);
create index appointments_org_customer_start on public.appointments(organization_id, customer_id, starts_at);
create index knowledge_org_active_sort on public.knowledge_base_entries(organization_id, active, sort_order);
create index faqs_org_active_sort on public.faqs(organization_id, active, sort_order);
create index internal_notes_org_conversation_created on public.internal_notes(organization_id, conversation_id, created_at desc);

create table public.ai_request_rate_limits (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  scope text not null check (char_length(scope) between 1 and 64),
  key_hash text not null check (char_length(key_hash) = 64),
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0),
  primary key (organization_id, scope, key_hash)
);

alter table public.ai_request_rate_limits enable row level security;
revoke all on public.ai_request_rate_limits from anon, authenticated;

create or replace function public.consume_ai_request_rate_limit(
  p_organization_id uuid,
  p_scope text,
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns table(allowed boolean, remaining integer, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_row public.ai_request_rate_limits%rowtype;
  v_window interval;
begin
  if auth.role() <> 'service_role' and not private.is_organization_member(p_organization_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_limit < 1 or p_limit > 100000 or p_window_seconds < 1 or p_window_seconds > 86400 or p_scope !~ '^[a-z0-9_:-]{1,64}$' or p_key_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid rate limit configuration' using errcode = '22023';
  end if;

  v_window := p_window_seconds * interval '1 second';
  insert into public.ai_request_rate_limits(organization_id, scope, key_hash, window_started_at, request_count)
  values(p_organization_id, p_scope, p_key_hash, v_now, 1)
  on conflict (organization_id, scope, key_hash) do update set
    window_started_at = case when public.ai_request_rate_limits.window_started_at <= v_now - v_window then v_now else public.ai_request_rate_limits.window_started_at end,
    request_count = case when public.ai_request_rate_limits.window_started_at <= v_now - v_window then 1 else public.ai_request_rate_limits.request_count + 1 end
  returning * into v_row;

  return query select
    v_row.request_count <= p_limit,
    greatest(p_limit - v_row.request_count, 0),
    case when v_row.request_count <= p_limit then 0 else greatest(1, ceil(extract(epoch from (v_row.window_started_at + v_window - v_now)))::integer) end;
end;
$$;

revoke all on function public.consume_ai_request_rate_limit(uuid,text,text,integer,integer) from public, anon;
grant execute on function public.consume_ai_request_rate_limit(uuid,text,text,integer,integer) to authenticated, service_role;
