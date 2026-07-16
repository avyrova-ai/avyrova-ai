create table public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  provider text not null,
  model text not null,
  input_tokens integer not null default 0 check(input_tokens >= 0),
  output_tokens integer not null default 0 check(output_tokens >= 0),
  total_tokens integer not null default 0 check(total_tokens >= 0),
  estimated_cost numeric(12,6) not null default 0 check(estimated_cost >= 0),
  created_at timestamptz not null default now(),
  check(total_tokens = input_tokens + output_tokens)
);

create index ai_usage_org_created on public.ai_usage(organization_id, created_at desc);
create index ai_usage_conversation_created on public.ai_usage(organization_id, conversation_id, created_at desc);
create index ai_usage_message on public.ai_usage(organization_id, message_id);
create trigger protect_ai_usage_organization before update on public.ai_usage for each row execute function public.protect_organization_id();

alter table public.ai_usage enable row level security;
create policy ai_usage_member_read on public.ai_usage for select to authenticated using(private.is_organization_member(organization_id));
create policy ai_usage_operator_insert on public.ai_usage for insert to authenticated with check(private.has_organization_role(organization_id,array['owner','admin','manager','agent']::public.organization_role[]));

grant select,insert on public.ai_usage to authenticated;
