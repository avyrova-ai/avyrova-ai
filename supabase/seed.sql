-- Local development and sales-demo data. Password for every demo account: AvyrovaDemo2026!
-- All people, contact details, and conversations below are fictional.
insert into auth.users(id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
values
('10000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','owner@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Dr. Maya Hart"}',now(),now(),'','','',''),
('10000000-0000-4000-8000-000000000002','00000000-0000-0000-0000-000000000000','authenticated','authenticated','manager@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Jordan Lee"}',now(),now(),'','','',''),
('10000000-0000-4000-8000-000000000003','00000000-0000-0000-0000-000000000000','authenticated','authenticated','agent1@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Nina Brooks"}',now(),now(),'','','',''),
('10000000-0000-4000-8000-000000000004','00000000-0000-0000-0000-000000000000','authenticated','authenticated','agent2@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Evan Cole"}',now(),now(),'','','',''),
('10000000-0000-4000-8000-000000000005','00000000-0000-0000-0000-000000000000','authenticated','authenticated','other-owner@avyrova.local',extensions.crypt('AvyrovaDemo2026!',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{"full_name":"Isolation Owner"}',now(),now(),'','','','')
on conflict(id) do update set encrypted_password=excluded.encrypted_password,raw_user_meta_data=excluded.raw_user_meta_data,updated_at=now();

update public.profiles set full_name = case id
  when '10000000-0000-4000-8000-000000000001' then 'Dr. Maya Hart'
  when '10000000-0000-4000-8000-000000000002' then 'Jordan Lee'
  when '10000000-0000-4000-8000-000000000003' then 'Nina Brooks'
  when '10000000-0000-4000-8000-000000000004' then 'Evan Cole'
  when '10000000-0000-4000-8000-000000000005' then 'Isolation Owner'
  else full_name end
where id::text like '10000000-0000-4000-8000-%';

insert into auth.identities(id,user_id,identity_data,provider,provider_id,last_sign_in_at,created_at,updated_at)
select id,id,jsonb_build_object('sub',id::text,'email',email),'email',email,now(),now(),now() from auth.users where id::text like '10000000-0000-4000-8000-%'
on conflict(provider,provider_id) do nothing;

insert into public.organizations(id,name,slug,industry,timezone,currency,country,created_by,created_at,updated_at) values
('20000000-0000-4000-8000-000000000001','Bright Dental Clinic','bright-dental-clinic','dental','America/Chicago','USD','US','10000000-0000-4000-8000-000000000001','2026-07-01',now()),
('20000000-0000-4000-8000-000000000002','Isolation Test Company','isolation-test-company','testing','America/New_York','USD','US','10000000-0000-4000-8000-000000000005','2026-07-01',now())
on conflict(id) do update set name=excluded.name,slug=excluded.slug,industry=excluded.industry,updated_at=now();

delete from public.business_availability where organization_id in ('20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002');
insert into public.business_availability(organization_id,day_of_week,start_time,end_time) values
('20000000-0000-4000-8000-000000000001',1,'08:00','17:00'),
('20000000-0000-4000-8000-000000000001',2,'08:00','17:00'),
('20000000-0000-4000-8000-000000000001',3,'08:00','17:00'),
('20000000-0000-4000-8000-000000000001',4,'08:00','17:00'),
('20000000-0000-4000-8000-000000000001',5,'08:00','15:00'),
('20000000-0000-4000-8000-000000000002',1,'09:00','17:00'),
('20000000-0000-4000-8000-000000000002',2,'09:00','17:00'),
('20000000-0000-4000-8000-000000000002',3,'09:00','17:00'),
('20000000-0000-4000-8000-000000000002',4,'09:00','17:00'),
('20000000-0000-4000-8000-000000000002',5,'09:00','17:00');

insert into public.organization_members(id,organization_id,user_id,role,status,joined_at) values
('30000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','owner','active','2026-07-01'),
('30000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','manager','active','2026-07-01'),
('30000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','agent','active','2026-07-01'),
('30000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','agent','active','2026-07-01'),
('30000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000005','owner','active','2026-07-01')
on conflict(organization_id,user_id) do update set role=excluded.role,status='active';

insert into public.organization_settings(organization_id,ai_name,ai_enabled,tone,greeting_message,response_length,business_hours,human_handoff_rules,emergency_keywords) values
('20000000-0000-4000-8000-000000000001','Ava',true,'professional','Hi, I am Ava at Bright Dental Clinic. How can I help with your dental care today?','balanced','{"monday":{"open":"08:00","close":"17:00"},"tuesday":{"open":"08:00","close":"17:00"},"wednesday":{"open":"08:00","close":"17:00"},"thursday":{"open":"08:00","close":"17:00"},"friday":{"open":"08:00","close":"15:00"}}','Handoff when requested, for clinical advice, complaints, severe pain, swelling, bleeding, or emergencies.',array['severe pain','swelling','bleeding','knocked out tooth']),
('20000000-0000-4000-8000-000000000002','Ava',true,'professional','Hello from the isolation workspace.','short','{}','Always hand off.','{}')
on conflict(organization_id) do update set ai_name=excluded.ai_name,greeting_message=excluded.greeting_message,human_handoff_rules=excluded.human_handoff_rules;

insert into public.subscriptions(organization_id,plan,status,billing_cycle_start,billing_cycle_end,conversation_limit,extra_conversation_credits) values
('20000000-0000-4000-8000-000000000001','growth','trialing','2026-07-01','2026-07-31',2000,50),
('20000000-0000-4000-8000-000000000002','growth','trialing','2026-07-01','2026-07-31',2000,0)
on conflict(organization_id) do update set plan=excluded.plan,status=excluded.status,billing_cycle_end=excluded.billing_cycle_end;

insert into public.usage_cycles(id,organization_id,starts_at,ends_at,included_conversations,used_conversations,extra_credits_used,status) values
('40000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','2026-07-01','2026-07-31',2000,384,0,'active'),
('40000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','2026-07-01','2026-07-31',2000,0,0,'active')
on conflict(id) do update set used_conversations=excluded.used_conversations,status=excluded.status;

insert into public.services(id,organization_id,name,category,description,starting_price,duration_minutes,active,booking_enabled) values
('50000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','New Patient Exam','Preventive','Comprehensive exam with digital X-rays and a care-plan discussion.',149,60,true,true),
('50000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Dental Cleaning','Preventive','Routine professional cleaning for established patients.',120,45,true,true),
('50000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','Teeth Whitening Consultation','Cosmetic','Consultation to review whitening options and expected results.',75,30,true,true),
('50000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','Urgent Dental Exam','Emergency','Same-day assessment for pain, swelling, or a damaged tooth.',195,45,true,true),
('50000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000002','Private Service','Other','Visible only to organization B.',99,60,true,true)
on conflict(id) do update set name=excluded.name,category=excluded.category,description=excluded.description,starting_price=excluded.starting_price;

insert into public.customers(id,organization_id,full_name,email,phone,location,preferred_channel,tags,status,lifetime_value,last_contact_at,created_at) values
('60000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Avery Stone','avery.stone@example.test','+15125550110','Austin, TX','WhatsApp',array['new-patient','whitening'],'active',75,'2026-07-16 10:27-05','2026-07-10'),
('60000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Casey Morgan','casey.morgan@example.test','+15125550111','Round Rock, TX','Website',array['returning','preventive'],'active',480,'2026-07-16 11:20-05','2026-05-03'),
('60000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','Riley Quinn','riley.quinn@example.test','+15125550112','Cedar Park, TX','WhatsApp',array['urgent','handoff'],'active',195,'2026-07-16 12:14-05','2026-07-16'),
('60000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000002','Tenant B Customer','private@example.test',null,'New York, NY','Website','{}','active',100,'2026-07-16','2026-07-16')
on conflict(id) do update set full_name=excluded.full_name,email=excluded.email,phone=excluded.phone,tags=excluded.tags;

insert into public.leads(id,organization_id,customer_id,service_id,source,status,estimated_value,assigned_to,notes,created_at) values
('70000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000003','WhatsApp','qualified',450,'10000000-0000-4000-8000-000000000003','Ava collected whitening goals and preferred appointment times.','2026-07-16 10:20-05'),
('70000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','Website','converted',120,'10000000-0000-4000-8000-000000000002','Returning patient booked a routine cleaning.','2026-07-16 11:10-05'),
('70000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000004','WhatsApp','contacted',195,'10000000-0000-4000-8000-000000000003','Urgent request handed to the front desk.','2026-07-16 12:00-05')
on conflict(id) do update set status=excluded.status,estimated_value=excluded.estimated_value,notes=excluded.notes;

insert into public.conversations(id,organization_id,customer_id,channel,status,assigned_to,ai_handling_enabled,unread_count,last_message_at,created_at) values
('80000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','whatsapp','open','10000000-0000-4000-8000-000000000003',true,1,'2026-07-16 10:27-05','2026-07-16 10:20-05'),
('80000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','website','open','10000000-0000-4000-8000-000000000002',true,0,'2026-07-16 11:20-05','2026-07-16 11:10-05'),
('80000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','whatsapp','open','10000000-0000-4000-8000-000000000003',false,2,'2026-07-16 12:14-05','2026-07-16 12:00-05')
on conflict(id) do update set assigned_to=excluded.assigned_to,ai_handling_enabled=excluded.ai_handling_enabled,last_message_at=excluded.last_message_at;

insert into public.messages(id,organization_id,conversation_id,sender_type,sender_user_id,body,delivery_status,metadata,created_at) values
('90000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','customer',null,'How much does professional teeth whitening cost?','received','{"demo_flow":"lead_qualification"}','2026-07-16 10:20-05'),
('90000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','ai',null,'Whitening options vary by treatment. Consultations start at $75. Are you looking for an in-office treatment, and what days work best?','sent','{"demo_flow":"lead_qualification","confidence":"high"}','2026-07-16 10:21-05'),
('90000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','customer',null,'In-office sounds good. Tuesday or Thursday afternoon works.','received','{"demo_flow":"lead_qualification"}','2026-07-16 10:24-05'),
('90000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','system',null,'Lead qualified by Ava and assigned to Nina Brooks.','sent','{"tool":"create_lead"}','2026-07-16 10:27-05'),
('90000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','customer',null,'Can I book my regular cleaning for next Friday morning?','received','{"demo_flow":"booking"}','2026-07-16 11:10-05'),
('90000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','ai',null,'We have 9:30 AM available next Friday. Would you like me to reserve it?','sent','{"demo_flow":"booking","tool_status":"pending_confirmation"}','2026-07-16 11:12-05'),
('90000000-0000-4000-8000-000000000007','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','customer',null,'Yes, please book 9:30 AM.','received','{"demo_flow":"booking","approved":true}','2026-07-16 11:14-05'),
('90000000-0000-4000-8000-000000000008','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','ai',null,'Your dental cleaning is booked for Friday, July 24 at 9:30 AM.','sent','{"demo_flow":"booking","tool":"create_appointment","tool_status":"completed"}','2026-07-16 11:20-05'),
('90000000-0000-4000-8000-000000000009','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000003','customer',null,'I have severe tooth pain and swelling. I need to speak with someone.','received','{"demo_flow":"human_handoff"}','2026-07-16 12:00-05'),
('90000000-0000-4000-8000-000000000010','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000003','ai',null,'I am connecting you with our team now so they can help with this urgent concern.','sent','{"demo_flow":"human_handoff","tool":"request_human_handoff"}','2026-07-16 12:01-05'),
('90000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000003','human','10000000-0000-4000-8000-000000000003','Hi Riley, this is Nina at the front desk. I can arrange an urgent exam today.','sent','{"demo_flow":"human_handoff"}','2026-07-16 12:04-05')
on conflict(id) do update set body=excluded.body,metadata=excluded.metadata;

insert into public.appointments(id,organization_id,customer_id,service_id,assigned_to,starts_at,ends_at,status,location,notes) values
('a0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000002','50000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000004','2026-07-24 09:30-05','2026-07-24 10:15-05','confirmed','Bright Dental Clinic, Austin','Booked by Ava after explicit customer confirmation.'),
('a0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','50000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000003','2026-07-16 14:30-05','2026-07-16 15:15-05','confirmed','Bright Dental Clinic, Austin','Urgent exam scheduled by the front desk after Ava handoff.')
on conflict(id) do update set starts_at=excluded.starts_at,ends_at=excluded.ends_at,status=excluded.status,notes=excluded.notes;

insert into public.internal_notes(id,organization_id,customer_id,conversation_id,lead_id,author_id,body,created_at) values
('f0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','Interested in in-office whitening. Follow up with Tuesday and Thursday consultation availability.','2026-07-16 10:28-05'),
('f0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000003','80000000-0000-4000-8000-000000000003','70000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000003','Ava escalated correctly due to severe pain and swelling. Urgent exam confirmed for 2:30 PM.','2026-07-16 12:15-05')
on conflict(id) do update set body=excluded.body;

insert into public.knowledge_base_entries(id,organization_id,category,title,content,sort_order) values
('b0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','business','Clinic information','Bright Dental Clinic is a fictional family dental practice in Austin offering preventive, cosmetic, and urgent dental appointments.',1),
('b0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','hours','Opening hours','Monday through Thursday 8:00 AM to 5:00 PM and Friday 8:00 AM to 3:00 PM. The clinic is closed on weekends.',2),
('b0000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','policies','Booking and cancellation policy','Appointments may be cancelled without a fee up to 24 hours before the scheduled time. Ava must obtain confirmation before booking.',3),
('b0000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000001','safety','Clinical safety','Ava does not diagnose conditions. Severe pain, swelling, bleeding, trauma, or requests for clinical advice must be handed to the dental team.',4)
on conflict(id) do update set content=excluded.content,sort_order=excluded.sort_order;

insert into public.faqs(id,organization_id,question,answer,sort_order) values
('c0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Do you accept new patients?','Yes. New patient exams start at $149 and include digital X-rays and a care-plan discussion.',1),
('c0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','How much is a dental cleaning?','Routine dental cleanings start at $120. Final pricing depends on the care required.',2),
('c0000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','Can Ava give dental advice?','No. Ava can share clinic information and help with bookings, but clinical questions are transferred to the dental team.',3)
on conflict(id) do update set answer=excluded.answer,sort_order=excluded.sort_order;

insert into public.notifications(id,organization_id,user_id,type,title,body,created_at) values
('d0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','lead.qualified','New whitening lead','Ava qualified Avery for a whitening consultation.','2026-07-16 10:27-05'),
('d0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','appointment.created','Cleaning booked','Casey confirmed a July 24 cleaning through Ava.','2026-07-16 11:20-05'),
('d0000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003','handoff.requested','Urgent handoff','Riley requested a person for severe pain and swelling.','2026-07-16 12:01-05')
on conflict(id) do update set title=excluded.title,body=excluded.body;

insert into public.usage_events(id,organization_id,conversation_id,event_type,quantity,idempotency_key,metadata,created_at) values
('e0000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','ai_conversation_session',1,'bright-dental-session-avery-2026-07-16','{"rolling_window_hours":24}','2026-07-16 10:21-05'),
('e0000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','ai_conversation_session',1,'bright-dental-session-casey-2026-07-16','{"rolling_window_hours":24}','2026-07-16 11:12-05')
on conflict(idempotency_key) do nothing;

insert into public.ai_usage(id,organization_id,conversation_id,message_id,provider,model,input_tokens,output_tokens,total_tokens,estimated_cost,status,latency_ms,attempt_count,fallback_used,created_at) values
('ab000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002','openai','gpt-4o-mini',186,42,228,0.000044,'completed',842,1,false,'2026-07-16 10:21-05'),
('ab000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000002','90000000-0000-4000-8000-000000000006','openai','gpt-4o-mini',204,31,235,0.000040,'completed',731,1,false,'2026-07-16 11:12-05')
on conflict(id) do update set latency_ms=excluded.latency_ms,status=excluded.status;

update public.organizations set
  description='A welcoming family dental clinic offering preventive, cosmetic, and urgent care with clear pricing and thoughtful service.',
  location='Austin, Texas', phone='+1 512 555 0148', website='https://bright-dental.example', industry='Dental care'
where id='20000000-0000-4000-8000-000000000001';

insert into public.business_faqs(id,organization_id,question,answer,category) values
('bc000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Do you accept new patients?','Yes. New patient exams start at $149 and include digital X-rays and a care-plan discussion.','Appointments'),
('bc000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Do you offer urgent appointments?','Yes. Ava can collect the concern and connect urgent symptoms to the dental team for safe scheduling.','Urgent care')
on conflict(id) do update set answer=excluded.answer,category=excluded.category;

insert into public.business_policies(id,organization_id,title,content,category) values
('bd000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Cancellation policy','Appointments may be changed or cancelled without a fee at least 24 hours before the scheduled time.','Cancellation'),
('bd000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','Clinical advice policy','Ava shares approved clinic information but never diagnoses symptoms. Clinical questions are handed to the dental team.','Safety')
on conflict(id) do update set content=excluded.content,category=excluded.category;
