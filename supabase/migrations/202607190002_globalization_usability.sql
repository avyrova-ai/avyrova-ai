-- Additive globalization and profile preferences. Existing values and prices are preserved.
alter table public.organizations add column country_code text;
alter table public.organizations add column currency_code text;
alter table public.organizations add column locale text;
alter table public.organizations add column industry_custom_name text;
update public.organizations set country_code=coalesce(nullif(country,''),'US'),currency_code=coalesce(nullif(currency,''),'USD'),locale=case when country='PK' then 'en-PK' else 'en-US' end;
alter table public.organizations alter column country_code set default 'US';
alter table public.organizations alter column country_code set not null;
alter table public.organizations alter column currency_code set default 'USD';
alter table public.organizations alter column currency_code set not null;
alter table public.organizations alter column locale set default 'en-US';
alter table public.organizations alter column locale set not null;
alter table public.organizations add constraint organizations_country_code check(country_code ~ '^[A-Z]{2}$');
alter table public.organizations add constraint organizations_currency_code check(currency_code ~ '^[A-Z]{3}$');

alter table public.profiles add column display_name text;
alter table public.profiles add column locale text;
alter table public.profiles add column time_format text not null default '12h' check(time_format in('12h','24h'));
alter table public.services add column pricing_type text not null default 'starting_from' check(pricing_type in('fixed','starting_from','per_session','per_hour','monthly','custom'));
alter table public.services add column custom_price_label text;

create or replace function public.create_workspace_localized(p_name text,p_slug text,p_industry text,p_timezone text,p_country_code text,p_currency_code text,p_locale text,p_industry_custom_name text default null) returns uuid
language plpgsql security definer set search_path=public,extensions,pg_temp as $$ declare v_user uuid:=auth.uid();v_org uuid;v_start timestamptz:=now();begin
 if v_user is null then raise exception 'Authentication required' using errcode='42501';end if;
 if char_length(trim(p_name))<2 or p_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' or p_country_code !~ '^[A-Z]{2}$' or p_currency_code !~ '^[A-Z]{3}$' then raise exception 'Invalid workspace details' using errcode='22023';end if;
 if p_industry='other' and nullif(trim(p_industry_custom_name),'') is null then raise exception 'Enter your industry' using errcode='22023';end if;
 insert into public.organizations(name,slug,industry,industry_custom_name,timezone,country,currency,country_code,currency_code,locale,created_by) values(trim(p_name),lower(p_slug),p_industry,nullif(trim(p_industry_custom_name),''),p_timezone,p_country_code,p_currency_code,p_country_code,p_currency_code,p_locale,v_user) returning id into v_org;
 insert into public.organization_members(organization_id,user_id,role,status) values(v_org,v_user,'owner','active');
 insert into public.organization_settings(organization_id) values(v_org);
 insert into public.subscriptions(organization_id,plan,status,billing_cycle_start,billing_cycle_end,conversation_limit) values(v_org,'growth','trialing',v_start,v_start+interval '30 days',2000);
 insert into public.usage_cycles(organization_id,starts_at,ends_at,included_conversations,status) values(v_org,v_start,v_start+interval '30 days',2000,'active');
 insert into public.audit_logs(organization_id,actor_user_id,action,entity_type,entity_id,new_values) values(v_org,v_user,'workspace.created','organization',v_org,jsonb_build_object('industry',p_industry,'country_code',p_country_code,'currency_code',p_currency_code));
 return v_org;
exception when unique_violation then raise exception 'Workspace slug is already in use' using errcode='23505';end;$$;
revoke all on function public.create_workspace_localized(text,text,text,text,text,text,text,text) from public,anon;
grant execute on function public.create_workspace_localized(text,text,text,text,text,text,text,text) to authenticated;

create or replace function public.create_workspace(p_name text,p_slug text,p_industry text default 'other',p_timezone text default 'UTC') returns uuid language sql security definer set search_path=public,pg_temp as $$
 select public.create_workspace_localized(p_name,p_slug,p_industry,p_timezone,'US','USD','en-US',case when p_industry='other' then 'Other' else null end);
$$;
