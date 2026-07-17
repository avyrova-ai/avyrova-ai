-- First-time onboarding: per-organization setup progress for the Ava activation wizard.
create table public.onboarding_status (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  current_step text not null default 'business_profile'
    check (current_step in ('business_profile','services','availability','knowledge','test_ava','widget_setup','completed')),
  completed_steps text[] not null default '{}',
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Every existing workspace gets a status row; new workspaces get one automatically.
insert into public.onboarding_status(organization_id) select id from public.organizations on conflict(organization_id) do nothing;
create or replace function public.create_default_onboarding_status() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin insert into public.onboarding_status(organization_id) values(new.id) on conflict do nothing; return new; end; $$;
create trigger create_workspace_onboarding_status after insert on public.organizations for each row execute function public.create_default_onboarding_status();
create trigger set_onboarding_status_updated_at before update on public.onboarding_status for each row execute function public.set_updated_at();
create trigger protect_onboarding_status_organization before update on public.onboarding_status for each row execute function public.protect_organization_id();

alter table public.onboarding_status enable row level security;
create policy onboarding_status_member_read on public.onboarding_status for select to authenticated
  using(private.is_organization_member(organization_id));
create policy onboarding_status_manager_insert on public.onboarding_status for insert to authenticated
  with check(private.has_organization_role(organization_id,array['owner','admin','manager']::public.organization_role[]));
create policy onboarding_status_manager_update on public.onboarding_status for update to authenticated
  using(private.has_organization_role(organization_id,array['owner','admin','manager']::public.organization_role[]))
  with check(private.has_organization_role(organization_id,array['owner','admin','manager']::public.organization_role[]));
