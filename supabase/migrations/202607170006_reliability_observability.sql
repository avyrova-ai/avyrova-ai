-- Phase 5.5: production hardening & reliability.
-- Extends the existing ai_usage observability record and adds three read-only
-- aggregation RPCs (system health, conversation quality, usage summary).
-- Reuses ai_usage + audit_logs + widget/appointment/conversation tables — no new
-- event stores. All RPCs are security-definer with an internal membership check.

-- 1. Complete the "Ava run" observability record. ai_usage already carries
--    provider/model/tokens/latency/status/error_code; add the decision context.
alter table public.ai_usage
  add column intent text,
  add column action_selected text,
  add column tool_called text;

create index ai_usage_org_tool on public.ai_usage(organization_id, tool_called, created_at desc) where tool_called is not null;

-- 2. System health: today's AI throughput, failure rate, latency, tool outcomes,
--    channel status, and the most recent successful Ava event.
create or replace function public.get_system_health(p_organization_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v_day_start timestamptz := date_trunc('day', now());
begin
  if not private.is_organization_member(p_organization_id) then raise exception 'Forbidden' using errcode='42501'; end if;
  return jsonb_build_object(
    'ai', (
      select jsonb_build_object(
        'requests_today', count(*),
        'failures_today', count(*) filter (where status = 'failed'),
        'fallbacks_today', count(*) filter (where fallback_used),
        'average_latency_ms', coalesce(round(avg(latency_ms) filter (where status = 'completed'))::int, 0),
        'success_rate', case when count(*) = 0 then null else round(100.0 * count(*) filter (where status = 'completed') / count(*), 1) end
      )
      from public.ai_usage where organization_id = p_organization_id and created_at >= v_day_start
    ),
    'tools', (
      select jsonb_build_object(
        'successful_calls', count(*) filter (where tool_called is not null and status = 'completed'),
        'failed_calls', count(*) filter (where tool_called is not null and status = 'failed'),
        'by_tool', coalesce((
          select jsonb_object_agg(tool_called, total)
          from (select tool_called, count(*) total from public.ai_usage
                where organization_id = p_organization_id and created_at >= v_day_start and tool_called is not null
                group by tool_called) grouped
        ), '{}')
      )
      from public.ai_usage where organization_id = p_organization_id and created_at >= v_day_start
    ),
    'errors_today', coalesce((
      select jsonb_object_agg(error_code, total)
      from (select error_code, count(*) total from public.ai_usage
            where organization_id = p_organization_id and created_at >= v_day_start and error_code is not null
            group by error_code) grouped
    ), '{}'),
    'channels', jsonb_build_object(
      'widget', (select case when coalesce(bool_or(enabled), false) then 'enabled' else 'disabled' end from public.widget_settings where organization_id = p_organization_id),
      'whatsapp', (select coalesce((select status::text from public.integrations where organization_id = p_organization_id and provider = 'whatsapp' order by created_at desc limit 1), 'not_connected'))
    ),
    'last_successful_event', (
      select jsonb_build_object('action', action, 'at', created_at)
      from public.audit_logs where organization_id = p_organization_id
      order by created_at desc limit 1
    )
  );
end; $$;
grant execute on function public.get_system_health(uuid) to authenticated;

-- 3. Conversation quality metrics for the analytics service.
create or replace function public.get_conversation_quality(p_organization_id uuid, p_start timestamptz, p_end timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not private.is_organization_member(p_organization_id) then raise exception 'Forbidden' using errcode='42501'; end if;
  return jsonb_build_object(
    'total_conversations', (select count(*) from public.conversations where organization_id = p_organization_id and created_at between p_start and p_end),
    'ai_resolution_rate', (
      select case when count(*) = 0 then null else round(100.0 * count(*) filter (where ai_handling_enabled and status = 'resolved') / greatest(count(*) filter (where status = 'resolved'), 1), 1) end
      from public.conversations where organization_id = p_organization_id and created_at between p_start and p_end
    ),
    'human_takeover_rate', (
      select case when count(*) = 0 then null else round(100.0 * count(*) filter (where not ai_handling_enabled) / count(*), 1) end
      from public.conversations where organization_id = p_organization_id and created_at between p_start and p_end
    ),
    'average_messages_per_conversation', (
      select coalesce(round(avg(message_total), 1), 0) from (
        select count(*) message_total from public.messages
        where organization_id = p_organization_id and created_at between p_start and p_end
        group by conversation_id
      ) counts
    ),
    'booking_conversion_rate', (
      select case when conversations_total = 0 then null else round(100.0 * appointments_total / conversations_total, 1) end
      from (
        select
          (select count(*) from public.conversations where organization_id = p_organization_id and created_at between p_start and p_end) conversations_total,
          (select count(*) from public.appointments where organization_id = p_organization_id and created_at between p_start and p_end and booked_by = 'ava') appointments_total
      ) totals
    )
  );
end; $$;
grant execute on function public.get_conversation_quality(uuid,timestamptz,timestamptz) to authenticated;

-- 4. Usage summary foundation (SaaS limits are not enforced yet — this only reports).
create or replace function public.get_usage_summary(p_organization_id uuid, p_start timestamptz, p_end timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not private.is_organization_member(p_organization_id) then raise exception 'Forbidden' using errcode='42501'; end if;
  return jsonb_build_object(
    'ai_messages', (select count(*) from public.ai_usage where organization_id = p_organization_id and created_at between p_start and p_end),
    'conversations', (select count(*) from public.conversations where organization_id = p_organization_id and created_at between p_start and p_end),
    'appointments', (select count(*) from public.appointments where organization_id = p_organization_id and created_at between p_start and p_end),
    'widget_visitors', (select count(*) from public.widget_visitor_sessions where organization_id = p_organization_id and created_at between p_start and p_end)
  );
end; $$;
grant execute on function public.get_usage_summary(uuid,timestamptz,timestamptz) to authenticated;
