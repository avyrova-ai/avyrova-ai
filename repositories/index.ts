import "server-only";
import { databaseFailure, notFound, usageLimitReached } from "@/lib/errors";
import { repositoryContext } from "./context";
import type { Json } from "@/types/database";

type TenantTable="customers"|"leads"|"conversations"|"messages"|"appointments"|"services"|"knowledge_base_entries"|"faqs"|"notifications";
const list=async(table:TenantTable,order="created_at")=>{const {supabase,organizationId}=await repositoryContext();const {data,error}=await supabase.from(table).select("*").eq("organization_id",organizationId).order(order,{ascending:false});if(error)throw databaseFailure(error);return data};

export const organizationRepository={
  async listMemberships(){const {memberships}=await repositoryContext();return memberships},
  async settings(){const {supabase,organizationId}=await repositoryContext();const {data,error}=await supabase.from("organization_settings").select("*").eq("organization_id",organizationId).single();if(error)throw databaseFailure(error);return data},
  async members(){const {supabase,organizationId}=await repositoryContext();const {data,error}=await supabase.from("organization_members").select("*").eq("organization_id",organizationId);if(error)throw databaseFailure(error);return data},
};
export const customerRepository={list:()=>list("customers"),async get(id:string){const {supabase,organizationId}=await repositoryContext();const {data,error}=await supabase.from("customers").select("*").eq("organization_id",organizationId).eq("id",id).maybeSingle();if(error)throw databaseFailure(error);if(!data)throw notFound("Customer");return data}};
export const leadRepository={list:()=>list("leads")};
export const conversationRepository={async list(){return list("conversations","last_message_at")},async messages(conversationId:string){const {supabase,organizationId}=await repositoryContext();const {data,error}=await supabase.from("messages").select("*").eq("organization_id",organizationId).eq("conversation_id",conversationId).order("created_at");if(error)throw databaseFailure(error);return data}};
export const appointmentRepository={list:()=>list("appointments","starts_at")};
export const serviceRepository={list:()=>list("services")};
export const knowledgeBaseRepository={entries:()=>list("knowledge_base_entries","sort_order"),faqs:()=>list("faqs","sort_order")};
export const notificationRepository={list:()=>list("notifications")};
export const subscriptionRepository={async current(){const {supabase,organizationId}=await repositoryContext();const [{data:subscription,error:e1},{data:cycle,error:e2}]=await Promise.all([supabase.from("subscriptions").select("*").eq("organization_id",organizationId).single(),supabase.from("usage_cycles").select("*").eq("organization_id",organizationId).eq("status","active").single()]);if(e1||e2)throw databaseFailure(e1??e2);return {subscription,cycle}}};
export const usageRepository={async consume(conversationId:string,idempotencyKey:string){const {supabase,organizationId}=await repositoryContext();const {data,error}=await supabase.rpc("consume_ai_conversation_allowance",{p_organization_id:organizationId,p_conversation_id:conversationId,p_idempotency_key:idempotencyKey});if(error)throw databaseFailure(error);const result=data?.[0];if(!result?.allowed)throw usageLimitReached();return result}};
export const analyticsRepository={async summary(start:string,end:string){const {supabase,organizationId}=await repositoryContext();const {data,error}=await supabase.rpc("get_organization_analytics",{p_organization_id:organizationId,p_start:start,p_end:end});if(error)throw databaseFailure(error);return data as Json}};
