-- Run after db reset. The transaction rolls back every counter mutation.
begin;
delete from public.usage_events where organization_id='20000000-0000-4000-8000-000000000001';
update public.subscriptions set extra_conversation_credits=0 where organization_id='20000000-0000-4000-8000-000000000001';
update public.usage_cycles set used_conversations=1599,extra_credits_used=0 where id='40000000-0000-4000-8000-000000000001';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ declare r record;v_count integer;begin
  select * into r from public.consume_ai_conversation_allowance('20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','usage-eighty');
  if r.warning_level<>'eighty_percent' or r.used<>1600 then raise exception '80 percent warning failed';end if;
  select * into r from public.consume_ai_conversation_allowance('20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','usage-eighty');
  select count(*) into v_count from public.usage_events where idempotency_key='usage-eighty';if v_count<>1 or r.used<>1600 then raise exception 'Idempotency failed';end if;
end $$;
reset role;

delete from public.usage_events where organization_id='20000000-0000-4000-8000-000000000001';
update public.usage_cycles set used_conversations=1799,extra_credits_used=0 where id='40000000-0000-4000-8000-000000000001';
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ declare r record;begin select * into r from public.consume_ai_conversation_allowance('20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','usage-ninety');if r.warning_level<>'ninety_percent' or r.used<>1800 then raise exception '90 percent warning failed';end if;end $$;
reset role;

delete from public.usage_events where organization_id='20000000-0000-4000-8000-000000000001';
update public.subscriptions set extra_conversation_credits=1 where organization_id='20000000-0000-4000-8000-000000000001';
update public.usage_cycles set used_conversations=2000,extra_credits_used=0 where id='40000000-0000-4000-8000-000000000001';
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',true);
do $$ declare extra record;blocked record;begin
  select * into extra from public.consume_ai_conversation_allowance('20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','usage-extra');if not extra.allowed or extra.remaining<>0 then raise exception 'Extra credit failed';end if;
  select * into blocked from public.consume_ai_conversation_allowance('20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','usage-exhausted');if blocked.allowed or blocked.warning_level<>'exhausted' then raise exception 'Exhaustion failed';end if;
end $$;
rollback;
