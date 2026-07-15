import "server-only";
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
}

const title=(value:string)=>value.split("_").map(x=>x[0]?.toUpperCase()+x.slice(1)).join(" ");
const when=(value:string|null)=>value?new Intl.DateTimeFormat("en",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}).format(new Date(value)):"Never";
const initials=(name:string)=>name.split(/\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase();

export async function loadWorkspace():Promise<WorkspacePayload|null>{
  const session=await getActiveOrganization();if(!session.active)return null;
  const supabase=await createClient();const organizationId=session.active.organization_id;
  const end=new Date(),start=new Date(end.getTime()-30*86400000);
  const [orgsResult,profilesResult,membersResult,invitationsResult,customersResult,servicesResult,leadsResult,conversationsResult,messagesResult,appointmentsResult,notificationsResult,subscriptionResult,cycleResult,analyticsResult,knowledgeResult,faqsResult]=await Promise.all([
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
  ]);
  const failure=[orgsResult,customersResult,servicesResult,leadsResult,conversationsResult,messagesResult,appointmentsResult,notificationsResult].find(x=>x.error)?.error;
  if(failure)throw new Error(`Unable to load workspace: ${failure.message}`);
  const orgs=orgsResult.data??[],profiles=new Map((profilesResult.data??[]).map(x=>[x.id,x.full_name]));
  const customerRows=customersResult.data??[],serviceRows=servicesResult.data??[],leadRows=leadsResult.data??[],conversationRows=conversationsResult.data??[],appointmentRows=appointmentsResult.data??[];
  const customerMap=new Map(customerRows.map(x=>[x.id,x])),serviceMap=new Map(serviceRows.map(x=>[x.id,x]));
  const conversationCounts=new Map<string,number>(),appointmentCounts=new Map<string,number>();
  conversationRows.forEach(x=>conversationCounts.set(x.customer_id,(conversationCounts.get(x.customer_id)??0)+1));appointmentRows.forEach(x=>appointmentCounts.set(x.customer_id,(appointmentCounts.get(x.customer_id)??0)+1));
  const services:Service[]=serviceRows.map(x=>({id:x.id,name:x.name,category:x.category,description:x.description,price:Number(x.starting_price),duration:`${x.duration_minutes} min`,active:x.active,bookings:appointmentRows.filter(a=>a.service_id===x.id).length}));
  const customers:Customer[]=customerRows.map(x=>({id:x.id,name:x.full_name,email:x.email??"",phone:x.phone??"",location:x.location??"",conversations:conversationCounts.get(x.id)??0,appointments:appointmentCounts.get(x.id)??0,value:Number(x.lifetime_value),lastContact:when(x.last_contact_at),status:x.status==="active"?"Active":"Inactive"}));
  const leads:Lead[]=leadRows.map(x=>{const c=customerMap.get(x.customer_id);return{id:x.id,customerId:x.customer_id,name:c?.full_name??"Unknown customer",email:c?.email??"",phone:c?.phone??"",service:serviceMap.get(x.service_id??"")?.name??"General enquiry",location:c?.location??"",source:title(x.source),status:title(x.status) as Lead["status"],value:Number(x.estimated_value),activity:when(x.updated_at),assignee:x.assigned_to?profiles.get(x.assigned_to)??"Assigned":"Unassigned"}});
  const conversations:Conversation[]=conversationRows.map(x=>{const c=customerMap.get(x.customer_id),lead=leadRows.find(l=>l.customer_id===x.customer_id),rows=(messagesResult.data??[]).filter(m=>m.conversation_id===x.id);return{id:x.id,customerId:x.customer_id,name:c?.full_name??"Unknown customer",initials:initials(c?.full_name??"Customer"),email:c?.email??"",phone:c?.phone??"",location:c?.location??"",service:serviceMap.get(lead?.service_id??"")?.name??"General enquiry",leadStatus:title(lead?.status??"new") as Conversation["leadStatus"],estimatedValue:Number(lead?.estimated_value??0),assignee:x.assigned_to?profiles.get(x.assigned_to)??"Assigned":"Unassigned",summary:lead?.notes??"No summary yet.",tags:c?.tags??[],preview:rows.at(-1)?.body??"No messages yet",time:when(x.last_message_at),channel:title(x.channel) as Conversation["channel"],unread:x.unread_count,online:false,status:x.status==="open"?"Open":"Resolved",aiActive:x.ai_handling_enabled,messages:rows.map(m=>({id:m.id,sender:m.sender_type,text:m.body,time:when(m.created_at)}))}});
  const appointments:Appointment[]=appointmentRows.map(x=>{const start=new Date(x.starts_at),end=new Date(x.ends_at),c=customerMap.get(x.customer_id),s=serviceMap.get(x.service_id),minutes=Math.max(1,Math.round((end.getTime()-start.getTime())/60000));return{id:x.id,customerId:x.customer_id,serviceId:x.service_id,customer:c?.full_name??"Unknown customer",service:s?.name??"Service",date:start.toISOString().slice(0,10),time:start.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),duration:`${minutes} min`,durationMinutes:minutes,location:x.location??c?.location??"",technician:x.assigned_to?profiles.get(x.assigned_to)??"Assigned":"Unassigned",status:title(x.status) as Appointment["status"]}});
  const subscription=subscriptionResult.data,cycle=cycleResult.data;
  return {organizationId,userId:session.user.id,userName:profiles.get(session.user.id)??session.user.email??"Account",role:session.active.role,workspaces:session.memberships.map(m=>{const org=orgs.find(o=>o.id===m.organization_id);return{organizationId:m.organization_id,name:org?.name??"Workspace",slug:org?.slug??m.organization_id,role:m.role}}),conversations,customers,leads,appointments,services,notifications:(notificationsResult.data??[]).map(x=>({id:x.id,title:x.title,body:x.body,time:when(x.created_at),read:Boolean(x.read_at)})),billing:subscription&&cycle?{plan:title(subscription.plan),status:title(subscription.status),included:cycle.included_conversations,used:cycle.used_conversations,extraCredits:subscription.extra_conversation_credits,extraUsed:cycle.extra_credits_used,cycleEndsAt:cycle.ends_at}:null,analytics:analyticsResult.data&&!Array.isArray(analyticsResult.data)&&typeof analyticsResult.data==="object"?analyticsResult.data as Record<string,unknown>:null,knowledge:(knowledgeResult.data??[]).map(x=>({id:x.id,title:x.title,content:x.content,category:x.category,active:x.active,sortOrder:x.sort_order})),faqs:(faqsResult.data??[]).map(x=>({id:x.id,question:x.question,answer:x.answer,active:x.active,sortOrder:x.sort_order})),members:(membersResult.data??[]).map(m=>({id:m.id,userId:m.user_id,name:profiles.get(m.user_id)??"Team member",email:m.user_id===session.user.id?session.user.email??"":"Available in Auth",role:title(m.role),status:title(m.status)})),invitations:(invitationsResult.data??[]).map(i=>({id:i.id,email:i.email,role:title(i.role),status:title(i.status),expiresAt:i.expires_at}))};
}
