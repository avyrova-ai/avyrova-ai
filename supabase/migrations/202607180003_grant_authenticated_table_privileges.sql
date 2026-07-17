-- Fix: tables created after the phase-2 foundation never received table-level
-- DML privileges. The foundation migration granted DML on all *then-existing*
-- tables to `authenticated` only, and Supabase's platform-managed grants to
-- `service_role` are not reproduced by a local `supabase db reset`. As a result
-- every table added in later migrations (onboarding_status, business_availability,
-- blocked_times, business_faqs, business_policies, customer_memories,
-- knowledge_documents, knowledge_chunks, widget_settings, …) — plus, for
-- service_role, the base tables too — could be missing grants, so:
--   * signed-in users hit "permission denied" through RLS (the onboarding page
--     crashed loading onboarding_status);
--   * the public widget's admin client (service_role, which bypasses RLS but
--     still needs table grants) got "permission denied for table organizations".
--
-- Granting explicitly here makes the schema self-contained and identical across
-- local, staging, and production. RLS stays enabled with tenant policies on
-- every user-facing table, so the `authenticated` grant does not widen data
-- access — row visibility is still governed by RLS. `service_role` is the
-- trusted backend role (bypasses RLS by design) used only by the server-side
-- admin client. (ai_request_rate_limits has RLS enabled with no policy, so it
-- remains deny-all to authenticated even with the grant.)
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Preserve the deliberate server-only design of widget_visitor_sessions: the
-- public widget reaches it exclusively through the admin client (service_role)
-- after the signed visitor token is validated, never directly as anon or
-- authenticated. service_role retains access; anon/authenticated do not.
revoke all on public.widget_visitor_sessions from anon, authenticated;
