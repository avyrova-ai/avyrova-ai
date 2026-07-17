-- Ava intelligence foundation: knowledge documents, persistent customer memory,
-- and conversation priority for the notification/handoff flow.
-- Conventions follow 202607160001_phase2_foundation.sql (organization_id tenancy,
-- member/operator/manager RLS tiers, protect_organization_id + set_updated_at triggers).

-- 1. Knowledge documents: long-form business knowledge (policies, guides, imported docs).
create table public.knowledge_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  content text not null check (char_length(content) between 1 and 100000),
  category text not null default 'general' check (category in ('general','services','pricing','policies','faq','emergency','custom')),
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Knowledge chunks: retrieval units derived from documents.
--    Prepared for pgvector: an `embedding vector(...)` column and ANN index are added in a
--    later migration; chunk shape, metadata, and tenancy are final now so RAG is additive.
create table public.knowledge_chunks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  document_id uuid not null references public.knowledge_documents(id) on delete cascade,
  chunk_index integer not null check (chunk_index >= 0),
  content text not null check (char_length(content) between 1 and 4000),
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (document_id, chunk_index)
);

-- 3. Customer memories: durable per-customer facts Ava can recall across conversations.
create table public.customer_memories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  customer_id uuid not null references public.customers(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete set null,
  kind text not null check (kind in ('preference','issue','fact','context')),
  content text not null check (char_length(content) between 2 and 500),
  source text not null default 'ava' check (source in ('ava','human')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Conversation priority: lets handoffs and emergencies surface above normal traffic.
alter table public.conversations
  add column priority text not null default 'normal' check (priority in ('normal','high','urgent'));

-- Indexes
create index knowledge_documents_org_active on public.knowledge_documents(organization_id, active, updated_at desc);
create index knowledge_chunks_org_document on public.knowledge_chunks(organization_id, document_id, chunk_index);
create index customer_memories_org_customer on public.customer_memories(organization_id, customer_id, created_at desc);
create index conversations_org_priority on public.conversations(organization_id, priority, last_message_at desc) where priority <> 'normal';

-- Integrity triggers (same functions as phase 2)
do $$ declare t text; begin
  foreach t in array array['knowledge_documents','knowledge_chunks','customer_memories'] loop
    execute format('create trigger protect_%I_organization before update on public.%I for each row execute function public.protect_organization_id()', t, t);
  end loop;
end $$;
do $$ declare t text; begin
  foreach t in array array['knowledge_documents','customer_memories'] loop
    execute format('create trigger set_%I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- Chunks must belong to a document in the same organization.
create or replace function public.enforce_chunk_document_tenant() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not exists (select 1 from public.knowledge_documents d where d.id = new.document_id and d.organization_id = new.organization_id) then
    raise exception 'Chunk organization must match its document organization' using errcode='23514';
  end if;
  return new;
end; $$;
create trigger enforce_knowledge_chunks_tenant before insert or update on public.knowledge_chunks
  for each row execute function public.enforce_chunk_document_tenant();

-- Row level security
alter table public.knowledge_documents enable row level security;
alter table public.knowledge_chunks enable row level security;
alter table public.customer_memories enable row level security;

do $$ declare t text; begin
  foreach t in array array['knowledge_documents','knowledge_chunks','customer_memories'] loop
    execute format('create policy %I_member_read on public.%I for select to authenticated using(private.is_organization_member(organization_id))', t, t);
    execute format('create policy %I_operator_insert on public.%I for insert to authenticated with check(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'',''agent'']::public.organization_role[]))', t, t);
    execute format('create policy %I_operator_update on public.%I for update to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'',''agent'']::public.organization_role[])) with check(private.is_organization_member(organization_id))', t, t);
    execute format('create policy %I_manager_delete on public.%I for delete to authenticated using(private.has_organization_role(organization_id,array[''owner'',''admin'',''manager'']::public.organization_role[]))', t, t);
  end loop;
end $$;

-- Notifications: allow operators to insert directly (the runtime emits internal events;
-- phase 2 only exposed the create_notification RPC).
create policy notifications_operator_insert on public.notifications for insert to authenticated
  with check (private.has_organization_role(organization_id, array['owner','admin','manager','agent']::public.organization_role[]));
