create unique index customers_org_phone_unique on public.customers(organization_id, phone) where phone is not null;
create unique index messages_org_external_id_unique on public.messages(organization_id, external_message_id) where external_message_id is not null;
