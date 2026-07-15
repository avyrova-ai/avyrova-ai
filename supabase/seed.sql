-- Idempotent local-only demo identities. Password for every demo account: AvyrovaDemo2026!
-- Mailpit: http://127.0.0.1:54324 · Studio: http://127.0.0.1:54323
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
values
('10000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','owner@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Ali Raza"}',now(),now(),'','','',''),
('10000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','manager@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Sofia Chen"}',now(),now(),'','','',''),
('10000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','agent1@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Omar Khan"}',now(),now(),'','','',''),
('10000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','agent2@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Maya Singh"}',now(),now(),'','','',''),
('10000000-0000-4000-8000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','other-owner@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Other Owner"}',now(),now(),'','','','')
on conflict(id) do update set encrypted_password=excluded.encrypted_password,updated_at=now();

insert into auth.identities(id,user_id,identity_data,provider,provider_id,last_sign_in_at,created_at,updated_at)
select id,id,jsonb_build_object('sub',id::text,'email',email),'email',email,now(),now(),now() from auth.users where id::text like '10000000-0000-4000-8000-%'
on conflict(provider,provider_id) do nothing;

insert into public.organizations(id,name,slug,industry,timezone,currency,country,created_by,created_at,updated_at) values
('20000000-0000-4000-8000-000000000001','Avyrova Home Services','avyrova-home-services','home_services','America/Chicago','USD','US','10000000-0000-4000-8000-000000000001','2026-07-01',now()),
('20000000-0000-4000-8000-000000000002','Isolation Test Company','isolation-test-company','home_services','America/New_York','USD','US','10000000-0000-4000-8000-000000000005','2026-07-01',now())
on conflict(id) do update set name=excluded.name,updated_at=now();
insert into public.organization_members(id,organization_id,user_id,role,status,joined_at) values
('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner','active','2026-07-01'),
('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','manager','active','2026-07-01'),
('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','agent','active','2026-07-01'),
('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','agent','active','2026-07-01'),
('30000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000005','owner','active','2026-07-01')
on conflict(organization_id,user_id) do update set role=excluded.role,status='active';

insert into public.organization_settings(organization_id,ai_name,ai_enabled,tone,greeting_message) values
('20000000-0000-4000-8000-000000000001','Ava',true,'professional','Hi! I’m Ava, Avyrova’s AI receptionist. How can I help today?'),
('20000000-0000-4000-8000-000000000002','Ava',true,'professional','Hello from the isolation workspace.') on conflict(organization_id) do nothing;
insert into public.subscriptions(organization_id,plan,status,billing_cycle_start,billing_cycle_end,conversation_limit,extra_conversation_credits) values
('20000000-0000-4000-8000-000000000001','growth','trialing','2026-07-01','2026-07-31',2000,50),
('20000000-0000-4000-8000-000000000002','growth','trialing','2026-07-01','2026-07-31',2000,0) on conflict(organization_id) do nothing;
insert into public.usage_cycles(id,organization_id,starts_at,ends_at,included_conversations,used_conversations,extra_credits_used,status) values
('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2026-07-01','2026-07-31',2000,1284,0,'active'),
('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','2026-07-01','2026-07-31',2000,0,0,'active') on conflict(id) do nothing;

insert into public.services(id,organization_id,name,category,description,starting_price,duration_minutes,active,booking_enabled) values
('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','AC Repair','HVAC','Fast diagnostics and reliable cooling repairs.',149,90,true,true),
('50000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','AC Installation','HVAC','High-efficiency system installation and setup.',3200,300,true,true),
('50000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','House Cleaning','Cleaning','Thorough recurring and one-time home cleaning.',180,120,true,true),
('50000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','Plumbing','Home Services','Repairs for leaks, clogs, fixtures, and pipes.',129,90,true,true),
('50000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000002','Private Service','Other','Visible only to organization B.',99,60,true,true)
on conflict(id) do update set name=excluded.name;

insert into public.customers(id,organization_id,full_name,email,phone,location,preferred_channel,tags,status,lifetime_value,last_contact_at,created_at) values
('60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Sarah Johnson','sarah.johnson@example.test','(512) 555-1100','Austin, TX','WhatsApp',array['urgent','residential'],'active',780,'2026-07-16 10:27-05','2026-07-10'),
('60000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Mike Thompson','mike.thompson@example.test','(512) 555-1101','Round Rock, TX','Website',array['residential'],'active',4200,'2026-07-16 10:20-05','2026-07-11'),
('60000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','Emma Wilson','emma.wilson@example.test','(512) 555-1102','Pflugerville, TX','Instagram',array['residential'],'active',360,'2026-07-16 10:14-05','2026-07-12'),
('60000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','Tenant B Customer','private@example.test',null,'New York, NY','Website','{}','active',100,'2026-07-16','2026-07-16')
on conflict(id) do update set full_name=excluded.full_name;
insert into public.leads(id,organization_id,customer_id,service_id,source,status,estimated_value,assigned_to,created_at) values
('70000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','WhatsApp','qualified',780,'10000000-0000-4000-8000-000000000003','2026-07-16 10:20-05'),
('70000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','Website','contacted',4200,'10000000-0000-4000-8000-000000000002','2026-07-16 10:10-05'),
('70000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000003','Instagram','new',360,null,'2026-07-16 10:00-05') on conflict(id) do nothing;
insert into public.conversations(id,organization_id,customer_id,channel,status,assigned_to,ai_handling_enabled,unread_count,last_message_at,created_at) values
('80000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','WhatsApp','open','10000000-0000-4000-8000-000000000003',true,2,'2026-07-16 10:27-05','2026-07-16 10:24-05'),
('80000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','Website','open','10000000-0000-4000-8000-000000000002',true,1,'2026-07-16 10:20-05','2026-07-16 10:10-05') on conflict(id) do nothing;
insert into public.messages(id,organization_id,conversation_id,sender_type,body,created_at) values
('90000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','customer','My AC stopped cooling this morning. Can someone take a look?','2026-07-16 10:24-05'),
('90000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','ai','I’m Ava. I can help with AC repair. Could you confirm your preferred appointment time?','2026-07-16 10:25-05'),
('90000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','customer','Tomorrow afternoon works. I’m in Austin.','2026-07-16 10:26-05'),
('90000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','system','Lead qualified by Ava','2026-07-16 10:27-05') on conflict(id) do nothing;
insert into public.appointments(id,organization_id,customer_id,service_id,assigned_to,starts_at,ends_at,status,location) values
('a0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','2026-07-16 09:00-05','2026-07-16 10:00-05','confirmed','Austin, TX'),
('a0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','2026-07-16 11:30-05','2026-07-16 13:30-05','pending','Round Rock, TX') on conflict(id) do nothing;
insert into public.knowledge_base_entries(id,organization_id,category,title,content,sort_order) values
('b0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','business','Business information','Avyrova Home Services provides trusted HVAC, plumbing, and cleaning services across greater Austin.',1),
('b0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','hours','Opening hours','Monday–Friday 8:00 AM–6:00 PM · Saturday 9:00 AM–3:00 PM.',2) on conflict(id) do nothing;
insert into public.faqs(id,organization_id,question,answer,sort_order) values
('c0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Do you offer emergency service?','Yes, urgent HVAC requests are triaged to the on-call team.',1),
('c0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Which areas do you serve?','Austin, Round Rock, Pflugerville, and Cedar Park.',2) on conflict(id) do nothing;
insert into public.notifications(id,organization_id,user_id,type,title,body,created_at) values
('d0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','lead.qualified','New qualified lead','Sarah asked Ava about AC repair in Austin.','2026-07-16 10:27-05'),
('d0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','appointment.created','Appointment requested','Mike requested an installation assessment.','2026-07-16 10:20-05') on conflict(id) do nothing;
insert into public.usage_events(id,organization_id,conversation_id,event_type,quantity,idempotency_key,metadata,created_at) values
('e0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','ai_conversation_session',1,'seed-session-sarah-2026-07-16','{"rolling_window_hours":24}','2026-07-16 10:25-05') on conflict(idempotency_key) do nothing;
