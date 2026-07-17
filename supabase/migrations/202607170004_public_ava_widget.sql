-- Public website widget: opaque identifiers and server-managed visitor sessions.
alter table public.organizations add column if not exists public_id uuid not null default gen_random_uuid();
create unique index if not exists organizations_public_id_key on public.organizations(public_id);

create table public.widget_settings (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  enabled boolean not null default false,
  welcome_message text not null default 'Hi! How can Ava help today?',
  color text not null default '#00A86B' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  position text not null default 'bottom-right' check (position in ('bottom-right','bottom-left')),
  allowed_origins text[] not null default '{}',
  updated_at timestamptz not null default now()
);
create table public.widget_visitor_sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  token_hash text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  conversation_id uuid references public.conversations(id) on delete set null,
  origin text,
  created_at timestamptz not null default now(), last_seen_at timestamptz not null default now(), expires_at timestamptz not null default (now()+interval '90 days')
);
create index widget_visitor_sessions_org_customer on public.widget_visitor_sessions(organization_id,customer_id);
create index widget_visitor_sessions_org_conversation on public.widget_visitor_sessions(organization_id,conversation_id);

insert into public.widget_settings(organization_id) select id from public.organizations on conflict(organization_id) do nothing;
create or replace function public.create_default_widget_settings() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$ begin insert into public.widget_settings(organization_id) values(new.id) on conflict do nothing; return new; end; $$;
create trigger create_workspace_widget_settings after insert on public.organizations for each row execute function public.create_default_widget_settings();
create trigger set_widget_settings_updated_at before update on public.widget_settings for each row execute function public.set_updated_at();
create trigger protect_widget_settings_organization before update on public.widget_settings for each row execute function public.protect_organization_id();
create trigger protect_widget_session_organization before update on public.widget_visitor_sessions for each row execute function public.protect_organization_id();

alter table public.widget_settings enable row level security;
alter table public.widget_visitor_sessions enable row level security;
create policy widget_settings_member_read on public.widget_settings for select to authenticated using(private.is_organization_member(organization_id));
create policy widget_settings_admin_update on public.widget_settings for update to authenticated using(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[])) with check(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[]));
create policy widget_sessions_member_read on public.widget_visitor_sessions for select to authenticated using(private.is_organization_member(organization_id));
revoke all on public.widget_visitor_sessions from anon,authenticated;
