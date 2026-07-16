import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getActiveOrganization } from "@/lib/supabase/auth";
import type { Appointment, Conversation, Customer, Lead, Notification, Service } from "@/types";

export interface WorkspaceMembership { organizationId:string; name:string; slug:string; role:string }
export interface WorkspacePayload {
  organizationId:string; userId:string; userName:string; role:string; workspaces:WorkspaceMembership[];
  conversations:Conversation[]; customers:Customer[]; leads:Lead[]; appointments:Appointment[]; services:Service[]; notifications:Notification[];
  billing:{plan:string;status:string;included:number;used:number;extraCredits:number;extraUsed:number;cycleEndsAt:string}|null;
  analytics:Record<string,unknown>|null;
  knowledge:Array<{id:string;title:string;content:string;category:string;active:boolean;sortOrder:number}>;
  faqs:Array<{id:string;question:string;answer:string;active:boolean;sortOrder:number}>;
  members:Array<{id:string;userId:string;name:string;email:string;role:string;status:string}>;
  invitations:Array<{id:string;email:string;role:string;status:string;expiresAt:string}>;
  whatsappIntegration:{id:string;provider:string;status:"connected"|"disconnected"|"error";phoneNumber:string;phoneNumberId:string;recipientId:string;connectedAt:string;lastActivity:string;verifyTokenConfigured:boolean}|null;
  avaSettings:{aiName:string;tone:"friendly"|"professional"|"casual";greetingMessage:string;responseLength:"short"|"balanced"|"detailed";emergencyKeywords:string[]}|null;
}

const title=(value:string)=>value.split("_").map(x=>x[0]?.toUpperCase()+x.slice(1)).join(" ");
const when=(value:string|null)=>value?new Intl.DateTimeFormat("en",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(value)):"Never";
const initials=(name:string)=>name.split(/\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase();
const configurationObject=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};

async function loadWorkspaceUncached():Promise<WorkspacePayload|null>{
  const session=await getActiveOrganization();if(!session.active)return null;
  const supabase=await createClient();const organizationId=session.active.organization_id;
  const end=new Date(),start=new Date(end.getTime()-30*86400000);
  const [orgsResult,profilesResult,membersResult,invitationsResult,customersResult,servicesResult,leadsResult,conversationsResult,messagesResult,appointmentsResult,notificationsResult,subscriptionResult,cycleResult,analyticsResult,knowledgeResult,faqsResult,integrationResult,settingsResult]=await Promise.all([
    supabase.from("organizations").select("id,name,slug").in("id",session.memberships.map(x=>x.organization_id)),
    supabase.from("profiles").select("id,full_name"),
    supabase.from("organization_members").select("*").eq("organization_id",organizationId),
    supabase.from("team_invitations").select("*").eq("organization_id",organizationId).order("created_at",{ascending:false}),
    supabase.from("customers").select("*").eq("organization_id",organizationId).order("created_at",{ascending:false}),
    supabase.from("services").select("*").eq("organization_id",organizationId).order("created_at",{ascending:false}),
    supabase.from("leads").select("*").eq("organization_id",organizationId).order("created_at",{ascending:false}),
    supabase.from("conversations").select("*").eq("organization_id",organizationId).order("last_message_at",{ascending:false}),
    supabase.from("messages").select("*").eq("organization_id",organizationId).order("created_at"),
    supabase.from("appointments").select("*").eq("organization_id",organizationId).order("starts_at"),
    supabase.from("notifications").select("*").eq("organization_id",organizationId).order("created_at",{ascending:false}),
    supabase.from("subscriptions").select("*").eq("organization_id",organizationId).maybeSingle(),
    supabase.from("usage_cycles").select("*").eq("organization_id",organizationId).eq("status","active").maybeSingle(),
    supabase.rpc("get_organization_analytics",{p_organization_id:organizationId,p_start:start.toISOString(),p_end:end.toISOString()}),
    supabase.from("knowledge_base_entries").select("*").eq("organization_id",organizationId).order("sort_order"),
    supabase.from("faqs").select("*").eq("organization_id",organizationId).order("sort_order"),
    supabase.from("integrations").select("id,provider,status,configuration,created_at,updated_at,last_synced_at").eq("organization_id",organizationId).in("provider",["whatsapp","mock"]).order("created_at",{ascending:false}).limit(1).maybeSingle(),
    supabase.from("organization_settings").select("ai_name,tone,greeting_message,response_length,emergency_keywords").eq("organization_id",organizationId).maybeSingle(),
  ]);
  const failure=[orgsResult,customersResult,servicesResult,leadsResult,conversationsResult,messagesResult,appointmentsResult,notificationsResult,integrationResult].find(x=>x.error)?.error;
  if(failure)throw new Error(`Unable to load workspace: ${failure.message}`);
  const orgs=orgsResult.data??[],profiles=new Map((profilesResult.data??[]).map(x=>[x.id,x.full_name]));
  const customerRows=customersResult.data??[],serviceRows=servicesResult.data??[],leadRows=leadsResult.data??[],conversationRows=conversationsResult.data??[],appointmentRows=appointmentsResult.data??[];
  const customerMap=new Map(customerRows.map(x=>[x.id,x])),serviceMap=new Map(serviceRows.map(x=>[x.id,x]));
  const conversationCounts=new Map<string,number>(),appointmentCounts=new Map<string,number>(),serviceAppointmentCounts=new Map<string,number>();
  conversationRows.forEach(x=>conversationCounts.set(x.customer_id,(conversationCounts.get(x.customer_id)??0)+1));appointmentRows.forEach(x=>{appointmentCounts.set(x.customer_id,(appointmentCounts.get(x.customer_id)??0)+1);serviceAppointmentCounts.set(x.service_id,(serviceAppointmentCounts.get(x.service_id)??0)+1)});
  const services:Service[]=serviceRows.map(x=>({id:x.id,name:x.name,category:x.category,description:x.description,price:Number(x.starting_price),duration:`${x.duration_minutes} min`,active:x.active,bookings:serviceAppointmentCounts.get(x.id)??0}));
  const customers:Customer[]=customerRows.map(x=>({id:x.id,name:x.full_name,email:x.email??"",phone:x.phone??"",location:x.location??"",conversations:conversationCounts.get(x.id)??0,appointments:appointmentCounts.get(x.id)??0,value:Number(x.lifetime_value),lastContact:when(x.last_contact_at),status:x.status==="active"?"Active":"Inactive"}));
  const leads:Lead[]=leadRows.map(x=>{const c=customerMap.get(x.customer_id);return{id:x.id,customerId:x.customer_id,name:c?.full_name??"Unknown customer",email:c?.email??"",phone:c?.phone??"",service:serviceMap.get(x.service_id??"")?.name??"General enquiry",location:c?.location??"",source:title(x.source),status:title(x.status) as Lead["status"],value:Number(x.estimated_value),activity:when(x.updated_at),assignee:x.assigned_to?profiles.get(x.assigned_to)??"Assigned":"Unassigned"}});
  const leadByCustomer=new Map<string,(typeof leadRows)[number]>();leadRows.forEach(lead=>{if(!leadByCustomer.has(lead.customer_id))leadByCustomer.set(lead.customer_id,lead)});const messageRows=messagesResult.data??[],messagesByConversation=new Map<string,typeof messageRows>();messageRows.forEach(message=>{const rows=messagesByConversation.get(message.conversation_id)??[];rows.push(message);messagesByConversation.set(message.conversation_id,rows)});
  const conversations:Conversation[]=conversationRows.map(x=>{const c=customerMap.get(x.customer_id),lead=leadByCustomer.get(x.customer_id),rows=messagesByConversation.get(x.id)??[];return{id:x.id,customerId:x.customer_id,name:c?.full_name??"Unknown customer",initials:initials(c?.full_name??"Customer"),email:c?.email??"",phone:c?.phone??"",location:c?.location??"",service:serviceMap.get(lead?.service_id??"")?.name??"General enquiry",leadStatus:title(lead?.status??"new") as Conversation["leadStatus"],estimatedValue:Number(lead?.estimated_value??0),assignee:x.assigned_to?profiles.get(x.assigned_to)??"Assigned":"Unassigned",summary:lead?.notes??"No summary yet.",tags:c?.tags??[],preview:rows.at(-1)?.body??"No messages yet",time:when(x.last_message_at),channel:title(x.channel) as Conversation["channel"],unread:x.unread_count,online:false,status:x.status==="open"?"Open":"Resolved",aiActive:x.ai_handling_enabled,messages:rows.map(m=>({id:m.id,sender:m.sender_type,text:m.body,time:when(m.created_at)}))}});
  const appointments:Appointment[]=appointmentRows.map(x=>{const start=new Date(x.starts_at),end=new Date(x.ends_at),c=customerMap.get(x.customer_id),s=serviceMap.get(x.service_id),minutes=Math.max(1,Math.round((end.getTime()-start.getTime())/60000));return{id:x.id,customerId:x.customer_id,serviceId:x.service_id,customer:c?.full_name??"Unknown customer",service:s?.name??"Service",date:start.toISOString().slice(0,10),time:start.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),duration:`${minutes} min`,durationMinutes:minutes,location:x.location??c?.location??"",technician:x.assigned_to?profiles.get(x.assigned_to)??"Assigned":"Unassigned",status:title(x.status) as Appointment["status"]}});
  const subscription=subscriptionResult.data,cycle=cycleResult.data;
  const integration=integrationResult.data,configuration=configurationObject(integration?.configuration);
  const whatsappIntegration=integration?{id:integration.id,provider:integration.provider,status:integration.status,phoneNumber:typeof configuration.phone_number==="string"?configuration.phone_number:"Not configured",phoneNumberId:typeof configuration.phone_number_id==="string"?configuration.phone_number_id:"",recipientId:typeof configuration.recipient_id==="string"?configuration.recipient_id:"",connectedAt:typeof configuration.connected_at==="string"?configuration.connected_at:integration.created_at,lastActivity:integration.last_synced_at??integration.updated_at,verifyTokenConfigured:configuration.verify_token_configured===true}:null;
  const settings=settingsResult.data;
  return {organizationId,userId:session.user.id,userName:profiles.get(session.user.id)??session.user.email??"Account",role:session.active.role,workspaces:session.memberships.map(m=>{const org=orgs.find(o=>o.id===m.organization_id);return{organizationId:m.organization_id,name:org?.name??"Workspace",slug:org?.slug??m.organization_id,role:m.role}}),conversations,customers,leads,appointments,services,notifications:(notificationsResult.data??[]).map(x=>({id:x.id,title:x.title,body:x.body,time:when(x.created_at),read:Boolean(x.read_at)})),billing:subscription&&cycle?{plan:title(subscription.plan),status:title(subscription.status),included:cycle.included_conversations,used:cycle.used_conversations,extraCredits:subscription.extra_conversation_credits,extraUsed:cycle.extra_credits_used,cycleEndsAt:cycle.ends_at}:null,analytics:analyticsResult.data&&!Array.isArray(analyticsResult.data)&&typeof analyticsResult.data==="object"?analyticsResult.data as Record<string,unknown>:null,knowledge:(knowledgeResult.data??[]).map(x=>({id:x.id,title:x.title,content:x.content,category:x.category,active:x.active,sortOrder:x.sort_order})),faqs:(faqsResult.data??[]).map(x=>({id:x.id,question:x.question,answer:x.answer,active:x.active,sortOrder:x.sort_order})),members:(membersResult.data??[]).map(m=>({id:m.id,userId:m.user_id,name:profiles.get(m.user_id)??"Team member",email:m.user_id===session.user.id?session.user.email??"":"Available in Auth",role:title(m.role),status:title(m.status)})),invitations:(invitationsResult.data??[]).map(i=>({id:i.id,email:i.email,role:title(i.role),status:title(i.status),expiresAt:i.expires_at})),whatsappIntegration,avaSettings:settings?{aiName:settings.ai_name,tone:settings.tone as "friendly"|"professional"|"casual",greetingMessage:settings.greeting_message,responseLength:settings.response_length as "short"|"balanced"|"detailed",emergencyKeywords:settings.emergency_keywords}:null};
}

export const loadWorkspace=cache(loadWorkspaceUncached);
