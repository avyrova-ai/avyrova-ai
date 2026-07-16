-- Phase 2 hardening: tenant-coherent references, assignment validation, owner-only ownership changes,
-- and tighter private avatar access. These constraints prevent a valid tenant row from referring
-- to an object owned by another tenant, even when a UUID is guessed or submitted manually.

alter table public.customers add constraint customers_id_organization_key unique (id, organization_id);
alter table public.services add constraint services_id_organization_key unique (id, organization_id);
alter table public.leads add constraint leads_id_organization_key unique (id, organization_id);
alter table public.conversations add constraint conversations_id_organization_key unique (id, organization_id);

alter table public.leads drop constraint leads_customer_id_fkey;
alter table public.leads drop constraint leads_service_id_fkey;
alter table public.leads
  add constraint leads_customer_tenant_fkey foreign key (customer_id, organization_id)
    references public.customers(id, organization_id) on delete cascade,
  add constraint leads_service_tenant_fkey foreign key (service_id, organization_id)
    references public.services(id, organization_id) on delete set null (service_id);

alter table public.conversations drop constraint conversations_customer_id_fkey;
alter table public.conversations
  add constraint conversations_customer_tenant_fkey foreign key (customer_id, organization_id)
    references public.customers(id, organization_id) on delete cascade;

alter table public.messages drop constraint messages_conversation_id_fkey;
alter table public.messages
  add constraint messages_conversation_tenant_fkey foreign key (conversation_id, organization_id)
    references public.conversations(id, organization_id) on delete cascade;

alter table public.appointments drop constraint appointments_customer_id_fkey;
alter table public.appointments drop constraint appointments_service_id_fkey;
alter table public.appointments
  add constraint appointments_customer_tenant_fkey foreign key (customer_id, organization_id)
    references public.customers(id, organization_id) on delete cascade,
  add constraint appointments_service_tenant_fkey foreign key (service_id, organization_id)
    references public.services(id, organization_id) on delete restrict;

alter table public.internal_notes drop constraint internal_notes_customer_id_fkey;
alter table public.internal_notes drop constraint internal_notes_conversation_id_fkey;
alter table public.internal_notes drop constraint internal_notes_lead_id_fkey;
alter table public.internal_notes
  add constraint internal_notes_customer_tenant_fkey foreign key (customer_id, organization_id)
    references public.customers(id, organization_id) on delete cascade,
  add constraint internal_notes_conversation_tenant_fkey foreign key (conversation_id, organization_id)
    references public.conversations(id, organization_id) on delete cascade,
  add constraint internal_notes_lead_tenant_fkey foreign key (lead_id, organization_id)
    references public.leads(id, organization_id) on delete cascade;

alter table public.usage_events drop constraint usage_events_conversation_id_fkey;
alter table public.usage_events
  add constraint usage_events_conversation_tenant_fkey foreign key (conversation_id, organization_id)
    references public.conversations(id, organization_id) on delete set null (conversation_id);

create or replace function public.validate_assigned_organization_member()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.organization_members
    where organization_id = new.organization_id
      and user_id = new.assigned_to
      and status = 'active'
  ) then
    raise exception 'Assignee must be an active organization member' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger validate_lead_assignee before insert or update of assigned_to, organization_id on public.leads
for each row execute function public.validate_assigned_organization_member();
create trigger validate_conversation_assignee before insert or update of assigned_to, organization_id on public.conversations
for each row execute function public.validate_assigned_organization_member();
create trigger validate_appointment_assignee before insert or update of assigned_to, organization_id on public.appointments
for each row execute function public.validate_assigned_organization_member();

create or replace function public.protect_member_role()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_owners integer;
begin
  if old.user_id = auth.uid() and (old.role is distinct from new.role or old.status is distinct from new.status) then
    raise exception 'You cannot change your own role or membership status' using errcode = '42501';
  end if;

  if (old.role = 'owner' or new.role = 'owner')
     and old.role is distinct from new.role
     and not private.has_organization_role(old.organization_id, array['owner']::public.organization_role[]) then
    raise exception 'Only an owner can transfer ownership' using errcode = '42501';
  end if;

  if old.role = 'owner' and old.status = 'active'
     and (new.role <> 'owner' or new.status <> 'active') then
    select count(*) into v_owners
    from public.organization_members
    where organization_id = old.organization_id and role = 'owner' and status = 'active';
    if v_owners <= 1 then
      raise exception 'The final owner cannot be demoted or suspended' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.shares_organization_with_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p_user_id = auth.uid() or exists (
    select 1
    from public.organization_members mine
    join public.organization_members theirs
      on theirs.organization_id = mine.organization_id
     and theirs.user_id = p_user_id
     and theirs.status = 'active'
    where mine.user_id = auth.uid() and mine.status = 'active'
  );
$$;
revoke all on function private.shares_organization_with_user(uuid) from public, anon, authenticated;
grant execute on function private.shares_organization_with_user(uuid) to authenticated;

drop policy avatars_read on storage.objects;
create policy avatars_read on storage.objects for select to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
  and private.shares_organization_with_user(((storage.foldername(name))[1])::uuid)
);

create policy org_assets_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'organization-assets'
  and private.has_organization_role(((storage.foldername(name))[1])::uuid, array['owner','admin']::public.organization_role[])
);
create policy avatars_delete on storage.objects for delete to authenticated
using (bucket_id = 'avatars' and owner_id = (select auth.uid()::text));
