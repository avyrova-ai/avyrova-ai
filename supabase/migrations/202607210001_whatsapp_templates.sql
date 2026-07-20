-- WhatsApp message templates and customer-service window support.
--
-- Outside the 24-hour customer-service window Meta rejects free-form messages,
-- so Ava must fall back to a template that Meta has already approved. Template
-- names are never invented by Avyrova: an admin records the exact name from the
-- Meta dashboard and marks it approved only once Meta has approved it.
--
-- The window itself is NOT stored. It is derived from the last inbound customer
-- message, so there is no second source of truth to drift out of sync.

create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  -- The exact template name as registered in the Meta WhatsApp Manager.
  name text not null check (char_length(name) between 1 and 512),
  language_code text not null check (char_length(language_code) between 2 and 16),
  purpose text not null default 'other'
    check (purpose in ('appointment_confirmation','appointment_reminder','human_followup','reengagement','other')),
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','disabled')),
  -- Meta component definition; variable ordering matters and is preserved as sent.
  components jsonb not null default '[]',
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One template per name+language per tenant; Meta treats that pair as the key.
create unique index whatsapp_templates_org_name_language_unique
  on public.whatsapp_templates(organization_id, name, language_code);
-- Serves the "approved template for this purpose" lookup on the send path.
create index whatsapp_templates_org_purpose_status
  on public.whatsapp_templates(organization_id, purpose, status);

-- Supports the customer-service window lookup: newest inbound message in a
-- conversation, without scanning the tenant's full message history.
create index if not exists messages_conversation_sender_created
  on public.messages(organization_id, conversation_id, sender_type, created_at desc);

create trigger set_whatsapp_templates_updated_at
  before update on public.whatsapp_templates
  for each row execute function public.set_updated_at();
create trigger protect_whatsapp_templates_organization
  before update on public.whatsapp_templates
  for each row execute function public.protect_organization_id();

alter table public.whatsapp_templates enable row level security;

create policy whatsapp_templates_member_read on public.whatsapp_templates
  for select to authenticated using(private.is_organization_member(organization_id));
create policy whatsapp_templates_admin_insert on public.whatsapp_templates
  for insert to authenticated with check(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[]));
create policy whatsapp_templates_admin_update on public.whatsapp_templates
  for update to authenticated using(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[])) with check(private.is_organization_member(organization_id));
create policy whatsapp_templates_admin_delete on public.whatsapp_templates
  for delete to authenticated using(private.has_organization_role(organization_id,array['owner','admin']::public.organization_role[]));

-- Tables created after 202607180003 do not inherit that migration's grants.
grant select, insert, update, delete on public.whatsapp_templates to authenticated;
grant select, insert, update, delete on public.whatsapp_templates to service_role;
