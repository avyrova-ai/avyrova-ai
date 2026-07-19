-- Production usability polish. Additive widget configuration only; public IDs,
-- visitor sessions, rate limits, origin validation and existing RLS are unchanged.
alter table public.widget_settings
  add column if not exists launcher_label text not null default 'Ava AI Assistant',
  add column if not exists widget_size text not null default 'standard';

alter table public.widget_settings
  drop constraint if exists widget_settings_launcher_label_check,
  add constraint widget_settings_launcher_label_check check (char_length(trim(launcher_label)) between 1 and 60),
  drop constraint if exists widget_settings_widget_size_check,
  add constraint widget_settings_widget_size_check check (widget_size in ('compact','standard','large'));

-- Keep "today" aligned to the workspace timezone and prefer meaningful recent
-- product outcomes. This remains one bounded aggregate RPC and returns no rows.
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
  v_timezone text;
  v_day_start timestamptz;
  v_result jsonb;
begin
  if not private.is_organization_member(p_organization_id) then
    raise exception 'Forbidden' using errcode = '42501';
  end if;
  if p_usage_end <= p_usage_start or p_quality_end <= p_quality_start
     or p_usage_end - p_usage_start > interval '32 days'
     or p_quality_end - p_quality_start > interval '31 days' then
    raise exception 'Invalid system health window' using errcode = '22023';
  end if;
  select timezone into v_timezone from public.organizations where id = p_organization_id;
  v_day_start := date_trunc('day', v_now at time zone coalesce(v_timezone, 'UTC')) at time zone coalesce(v_timezone, 'UTC');

  with ai_today as (
    select count(*)::bigint requests,
      count(*) filter (where status='failed')::bigint failures,
      count(*) filter (where fallback_used)::bigint fallbacks,
      coalesce(round(avg(latency_ms) filter (where status='completed'))::int,0) average_latency,
      case when count(*)=0 then null else round(100.0*count(*) filter(where status='completed')/count(*),1) end success_rate,
      count(*) filter(where tool_called is not null and status='completed')::bigint successful_tools,
      count(*) filter(where tool_called is not null and status='failed')::bigint failed_tools
    from public.ai_usage where organization_id=p_organization_id and created_at>=v_day_start and created_at<v_now
  ), quality_conversations as (
    select count(*)::bigint total,
      case when count(*)=0 then null else round(100.0*count(*) filter(where ai_handling_enabled and status='resolved')/greatest(count(*) filter(where status='resolved'),1),1) end ai_resolution_rate,
      case when count(*)=0 then null else round(100.0*count(*) filter(where not ai_handling_enabled)/count(*),1) end human_takeover_rate
    from public.conversations where organization_id=p_organization_id and created_at>=p_quality_start and created_at<p_quality_end
  ), quality_messages as (
    select count(*)::bigint total,count(distinct conversation_id)::bigint conversations
    from public.messages where organization_id=p_organization_id and created_at>=p_quality_start and created_at<p_quality_end
  )
  select jsonb_build_object(
    'health',jsonb_build_object(
      'ai',jsonb_build_object('requests_today',ai.requests,'failures_today',ai.failures,'fallbacks_today',ai.fallbacks,'average_latency_ms',ai.average_latency,'success_rate',ai.success_rate),
      'tools',jsonb_build_object('successful_calls',ai.successful_tools,'failed_calls',ai.failed_tools,'by_tool',coalesce((select jsonb_object_agg(tool_called,total) from (select tool_called,count(*)::bigint total from public.ai_usage where organization_id=p_organization_id and created_at>=v_day_start and created_at<v_now and tool_called is not null group by tool_called order by count(*) desc limit 20) t),'{}'::jsonb)),
      'errors_today',coalesce((select jsonb_object_agg(error_code,total) from (select error_code,count(*)::bigint total from public.ai_usage where organization_id=p_organization_id and created_at>=v_day_start and created_at<v_now and error_code is not null group by error_code order by count(*) desc limit 20) e),'{}'::jsonb),
      'channels',jsonb_build_object(
        'widget',coalesce((select case when enabled then 'enabled' else 'disabled' end from public.widget_settings where organization_id=p_organization_id limit 1),'disabled'),
        'whatsapp',coalesce((select status::text from public.integrations where organization_id=p_organization_id and provider='whatsapp' order by created_at desc limit 1),'not_connected')),
      'last_successful_event',(select jsonb_build_object('action',action,'at',created_at) from public.audit_logs where organization_id=p_organization_id and created_at>=v_now-interval '30 days' and action in ('ava.response.completed','lead.created','lead.qualified','lead.converted','appointment.created','appointment.booked_by_ava','conversation.started','widget.conversation.started') order by created_at desc limit 1)),
    'usage',jsonb_build_object('period_start',p_usage_start,'period_end',p_usage_end,
      'ai_messages',(select count(*) from public.ai_usage where organization_id=p_organization_id and created_at>=p_usage_start and created_at<p_usage_end),
      'conversations',(select count(*) from public.conversations where organization_id=p_organization_id and created_at>=p_usage_start and created_at<p_usage_end),
      'appointments',(select count(*) from public.appointments where organization_id=p_organization_id and created_at>=p_usage_start and created_at<p_usage_end),
      'widget_visitors',(select count(*) from public.widget_visitor_sessions where organization_id=p_organization_id and created_at>=p_usage_start and created_at<p_usage_end)),
    'quality',jsonb_build_object('range','30d','total_conversations',qc.total,'ai_resolution_rate',qc.ai_resolution_rate,'human_takeover_rate',qc.human_takeover_rate,'average_messages_per_conversation',case when qm.conversations=0 then 0 else round(qm.total::numeric/qm.conversations,1) end,'booking_conversion_rate',case when qc.total=0 then null else round(100.0*(select count(*) from public.appointments where organization_id=p_organization_id and created_at>=p_quality_start and created_at<p_quality_end and booked_by='ava')/qc.total,1) end)
  ) into v_result from ai_today ai cross join quality_conversations qc cross join quality_messages qm;
  return v_result;
end;
$$;

revoke all on function public.get_system_health_dashboard(uuid,timestamptz,timestamptz,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_system_health_dashboard(uuid,timestamptz,timestamptz,timestamptz,timestamptz) to authenticated;
