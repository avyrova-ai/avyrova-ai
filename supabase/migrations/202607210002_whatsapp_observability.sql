-- WhatsApp observability: a bounded, tenant-scoped health summary.
--
-- Implemented as its own security-definer RPC rather than by rewriting the
-- 165-line get_system_health_dashboard body, so the existing dashboard keeps its
-- verified shape. The System Health action issues both in parallel.
--
-- Fixes a live defect along the way: get_system_health_dashboard reports
-- channels.whatsapp by filtering `provider = 'whatsapp'`, but connected rows use
-- 'meta' (production) or 'mock' (development), so a working Meta connection was
-- always reported as not_connected. The authoritative status now comes from
-- this function, which matches every WhatsApp transport provider.
--
-- Everything returned is an aggregate. No message body, phone number, token, or
-- raw audit row can leave the database through this function.

-- Serves the "today's WhatsApp messages" aggregate without scanning history.
create index if not exists messages_org_created_delivery
  on public.messages(organization_id, created_at desc)
  include (delivery_status, sender_type);

create or replace function public.get_whatsapp_health(p_organization_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_day_start timestamptz := date_trunc('day', v_now);
  v_integration record;
  v_messages record;
  v_errors jsonb;
begin
  if not private.is_organization_member(p_organization_id) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  select status::text as status, configuration, last_synced_at
    into v_integration
  from public.integrations
  where organization_id = p_organization_id
    and provider in ('whatsapp','meta','mock')
  order by created_at desc
  limit 1;

  -- One pass over today's rows for this tenant's WhatsApp conversations.
  select
    count(*) filter (where m.sender_type = 'customer')::bigint as received,
    count(*) filter (where m.sender_type <> 'customer')::bigint as sent,
    count(*) filter (where m.delivery_status = 'failed')::bigint as failures,
    max(m.created_at) filter (where m.sender_type = 'customer') as last_inbound,
    max(m.created_at) filter (where m.sender_type <> 'customer') as last_outbound
    into v_messages
  from public.messages m
  join public.conversations c
    on c.id = m.conversation_id
   and c.organization_id = m.organization_id
  where m.organization_id = p_organization_id
    and m.created_at >= v_day_start
    and m.created_at < v_now
    and c.channel = 'whatsapp';

  -- Error categories only: the audit action name, never its metadata.
  select coalesce(jsonb_object_agg(action, total), '{}'::jsonb)
    into v_errors
  from (
    select action, count(*)::bigint as total
    from public.audit_logs
    where organization_id = p_organization_id
      and created_at >= v_day_start
      and action in (
        'whatsapp.message_failed',
        'whatsapp.webhook_signature_rejected',
        'whatsapp.unknown_phone_number',
        'whatsapp.parse_error',
        'whatsapp.configuration_error'
      )
    group by action
    order by count(*) desc
    limit 10
  ) bounded_errors;

  return jsonb_build_object(
    'status', coalesce(v_integration.status, 'not_connected'),
    'transport', coalesce(v_integration.configuration->>'transport_provider', 'none'),
    'webhook_verified', coalesce((v_integration.configuration->>'verify_token_configured')::boolean, false),
    'phone_number_id_configured', (v_integration.configuration->>'phone_number_id') is not null,
    'last_synced_at', v_integration.last_synced_at,
    'received_today', coalesce(v_messages.received, 0),
    'sent_today', coalesce(v_messages.sent, 0),
    'delivery_failures_today', coalesce(v_messages.failures, 0),
    'last_inbound_at', v_messages.last_inbound,
    'last_outbound_at', v_messages.last_outbound,
    'error_categories', v_errors
  );
end;
$$;

revoke all on function public.get_whatsapp_health(uuid) from public;
grant execute on function public.get_whatsapp_health(uuid) to authenticated, service_role;
