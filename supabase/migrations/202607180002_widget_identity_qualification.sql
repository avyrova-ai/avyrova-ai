-- Widget identity capture & lead qualification: additive columns only.
-- Customers gain normalized lookup keys (duplicate detection) and an identity timestamp.
-- Leads gain a deterministic score and structured qualification metadata.

alter table public.customers
  add column if not exists normalized_email text,
  add column if not exists normalized_phone text,
  add column if not exists identified_at timestamptz;

-- Backfill with the same normalization rules the application uses:
-- email → trimmed lowercase; phone → digits only, preserving one leading '+'.
update public.customers
  set normalized_email = nullif(lower(trim(email)), '')
  where email is not null and normalized_email is null;
update public.customers
  set normalized_phone = nullif(
    case when trim(phone) like '+%'
      then '+' || regexp_replace(phone, '[^0-9]', '', 'g')
      else regexp_replace(phone, '[^0-9]', '', 'g')
    end, '')
  where phone is not null and normalized_phone is null;

-- Tenant-scoped lookup indexes. Not unique: historical data may legitimately
-- contain duplicates; the application resolves duplicates deterministically.
create index if not exists customers_org_normalized_email
  on public.customers(organization_id, normalized_email) where normalized_email is not null;
create index if not exists customers_org_normalized_phone
  on public.customers(organization_id, normalized_phone) where normalized_phone is not null;

alter table public.leads
  add column if not exists score integer not null default 0,
  add column if not exists qualification jsonb not null default '{}'::jsonb,
  add column if not exists qualified_at timestamptz;
alter table public.leads
  add constraint leads_score_range check (score between 0 and 100);

create index if not exists leads_org_source_status on public.leads(organization_id, source, status);
