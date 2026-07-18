-- Bound the System Health dashboard to one tenant-scoped RPC. This replaces
-- three Worker-side RPC calls and never returns raw usage, message, or audit rows.

create index if not exists conversations_org_created
  on public.conversations(organization_id, created_at desc);
create index if not exists messages_org_created
  on public.messages(organization_id, created_at desc);
create index if not exists appointments_org_created
  on public.appointments(organization_id, created_at desc);
create index if not exists widget_visitor_sessions_org_created
  on public.widget_visitor_sessions(organization_id, created_at desc);

create or replace function public.get_system_health_dashboard(
  p_organization_id uuid,
  p_usage_start timestamptz,
  p_usage_end timestamptz,
  p_quality_start timestamptz,
  p_quality_end timestamptz
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_now timestamptz := now();
  v_day_start timestamptz := date_trunc('day', v_now);
  v_result jsonb;
begin
  if not private.is_organization_member(p_organization_id) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;

  if p_usage_end <= p_usage_start
     or p_quality_end <= p_quality_start
     or p_usage_end - p_usage_start > interval '32 days'
     or p_quality_end - p_quality_start > interval '31 days' then
    raise exception 'Invalid system health window' using errcode = '22023';
  end if;

  with
  ai_today as (
    select
      count(*)::bigint as requests,
      count(*) filter (where status = 'failed')::bigint as failures,
      count(*) filter (where fallback_used)::bigint as fallbacks,
      coalesce(round(avg(latency_ms) filter (where status = 'completed'))::int, 0) as average_latency,
      case when count(*) = 0 then null
        else round(100.0 * count(*) filter (where status = 'completed') / count(*), 1)
      end as success_rate,
      count(*) filter (where tool_called is not null and status = 'completed')::bigint as successful_tools,
      count(*) filter (where tool_called is not null and status = 'failed')::bigint as failed_tools
    from public.ai_usage
    where organization_id = p_organization_id
      and created_at >= v_day_start
      and created_at < v_now
  ),
  quality_conversations as (
    select
      count(*)::bigint as total,
      case when count(*) = 0 then null
        else round(100.0 * count(*) filter (where ai_handling_enabled and status = 'resolved')
          / greatest(count(*) filter (where status = 'resolved'), 1), 1)
      end as ai_resolution_rate,
      case when count(*) = 0 then null
        else round(100.0 * count(*) filter (where not ai_handling_enabled) / count(*), 1)
      end as human_takeover_rate
    from public.conversations
    where organization_id = p_organization_id
      and created_at >= p_quality_start
      and created_at < p_quality_end
  ),
  quality_messages as (
    select
      count(*)::bigint as total,
      count(distinct conversation_id)::bigint as conversations
    from public.messages
    where organization_id = p_organization_id
      and created_at >= p_quality_start
      and created_at < p_quality_end
  )
  select jsonb_build_object(
    'health', jsonb_build_object(
      'ai', jsonb_build_object(
        'requests_today', ai.requests,
        'failures_today', ai.failures,
        'fallbacks_today', ai.fallbacks,
        'average_latency_ms', ai.average_latency,
        'success_rate', ai.success_rate
      ),
      'tools', jsonb_build_object(
        'successful_calls', ai.successful_tools,
        'failed_calls', ai.failed_tools,
        'by_tool', coalesce((
          select jsonb_object_agg(tool_called, total)
          from (
            select tool_called, count(*)::bigint as total
            from public.ai_usage
            where organization_id = p_organization_id
              and created_at >= v_day_start
              and created_at < v_now
              and tool_called is not null
            group by tool_called
            order by count(*) desc
            limit 20
          ) bounded_tools
        ), '{}'::jsonb)
      ),
      'errors_today', coalesce((
        select jsonb_object_agg(error_code, total)
        from (
          select error_code, count(*)::bigint as total
          from public.ai_usage
          where organization_id = p_organization_id
            and created_at >= v_day_start
            and created_at < v_now
            and error_code is not null
          group by error_code
          order by count(*) desc
          limit 20
        ) bounded_errors
      ), '{}'::jsonb),
      'channels', jsonb_build_object(
        'widget', coalesce((
          select case when enabled then 'enabled' else 'disabled' end
          from public.widget_settings
          where organization_id = p_organization_id
          limit 1
        ), 'disabled'),
        'whatsapp', coalesce((
          select status::text
          from public.integrations
          where organization_id = p_organization_id and provider = 'whatsapp'
          order by created_at desc
          limit 1
        ), 'not_connected')
      ),
      'last_successful_event', (
        select jsonb_build_object('action', action, 'at', created_at)
        from public.audit_logs
        where organization_id = p_organization_id
          and created_at >= v_now - interval '30 days'
        order by created_at desc
        limit 1
      )
    ),
    'usage', jsonb_build_object(
      'period_start', p_usage_start,
      'period_end', p_usage_end,
      'ai_messages', (select count(*) from public.ai_usage where organization_id = p_organization_id and created_at >= p_usage_start and created_at < p_usage_end),
      'conversations', (select count(*) from public.conversations where organization_id = p_organization_id and created_at >= p_usage_start and created_at < p_usage_end),
      'appointments', (select count(*) from public.appointments where organization_id = p_organization_id and created_at >= p_usage_start and created_at < p_usage_end),
      'widget_visitors', (select count(*) from public.widget_visitor_sessions where organization_id = p_organization_id and created_at >= p_usage_start and created_at < p_usage_end)
    ),
    'quality', jsonb_build_object(
      'range', '30d',
      'total_conversations', qc.total,
      'ai_resolution_rate', qc.ai_resolution_rate,
      'human_takeover_rate', qc.human_takeover_rate,
      'average_messages_per_conversation', case when qm.conversations = 0 then 0 else round(qm.total::numeric / qm.conversations, 1) end,
      'booking_conversion_rate', case when qc.total = 0 then null else round(100.0 * (
        select count(*) from public.appointments
        where organization_id = p_organization_id
          and created_at >= p_quality_start
          and created_at < p_quality_end
          and booked_by = 'ava'
      ) / qc.total, 1) end
    )
  ) into v_result
  from ai_today ai
  cross join quality_conversations qc
  cross join quality_messages qm;

  return v_result;
end;
$$;

revoke all on function public.get_system_health_dashboard(uuid, timestamptz, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.get_system_health_dashboard(uuid, timestamptz, timestamptz, timestamptz, timestamptz) to authenticated;
