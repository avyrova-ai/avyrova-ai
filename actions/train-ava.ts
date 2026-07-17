"use server";

import { z } from "zod";
import { repositoryContext } from "@/repositories/context";
import { databaseFailure, notFound, validationFailed } from "@/lib/errors";
import { KnowledgeRetriever } from "@/ai/knowledge/knowledge-retriever";
import { ContextKnowledgeService } from "@/ai/knowledge/knowledge-service";
import { AvaDecisionEngine } from "@/ai/agent/ava-decision";
import { buildAvaSystemPrompt } from "@/ai/prompts/ava-system";
import { createAvaConfiguration } from "@/ai/agent/conversation-context";
import { createDefaultToolRegistry } from "@/ai/tools/tool-registry";
import { getAIFallbackProvider, getAIProvider, readAIProviderConfiguration } from "@/ai/providers/provider-registry";
import { ResilientAIProvider } from "@/ai/providers/resilient-provider";
import type { AvaContext } from "@/ai/types";
import type { Json } from "@/types/database";

const uuid = z.string().uuid();
const profileSchema = z.object({ name:z.string().trim().min(2).max(120), description:z.string().trim().max(2000), industry:z.string().trim().min(2).max(100), location:z.string().trim().max(250), phone:z.string().trim().max(50), website:z.string().trim().url().or(z.literal("")), tone:z.enum(["friendly","professional","casual"]) });
const faqSchema = z.object({ question:z.string().trim().min(3).max(500), answer:z.string().trim().min(1).max(5000), category:z.string().trim().min(2).max(80), active:z.boolean().default(true) });
const policySchema = z.object({ title:z.string().trim().min(2).max(200), content:z.string().trim().min(1).max(10000), category:z.string().trim().min(2).max(80), active:z.boolean().default(true) });
const windowsSchema = z.array(z.object({ dayOfWeek:z.number().int().min(0).max(6), startTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/), endTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/) })).max(42).superRefine((windows,ctx)=>{ for(const [index,window] of windows.entries()) if(window.endTime<=window.startTime) ctx.addIssue({code:"custom",message:"Closing time must be after opening time.",path:[index,"endTime"]}); for(let a=0;a<windows.length;a++) for(let b=a+1;b<windows.length;b++) if(windows[a].dayOfWeek===windows[b].dayOfWeek&&windows[a].startTime<windows[b].endTime&&windows[b].startTime<windows[a].endTime) ctx.addIssue({code:"custom",message:"Availability windows cannot overlap.",path:[b]}); });

const parse = <T>(schema:z.ZodType<T>, value:unknown):T => { const result=schema.safeParse(value); if(!result.success) throw validationFailed(result.error.issues[0].message); return result.data; };

export async function saveBusinessProfileAction(raw:unknown){
  const values=parse(profileSchema,raw); const {supabase,organizationId}=await repositoryContext();
  const {data,error}=await supabase.from("organizations").update({name:values.name,description:values.description,industry:values.industry,location:values.location,phone:values.phone||null,website:values.website||null}).eq("id",organizationId).select().maybeSingle();
  if(error)throw databaseFailure(error); if(!data)throw notFound("Organization");
  const {error:settingsError}=await supabase.from("organization_settings").update({tone:values.tone}).eq("organization_id",organizationId); if(settingsError)throw databaseFailure(settingsError);
  return {success:true};
}

export async function saveBusinessFaqAction(faqId:string|null,raw:unknown){ const values=parse(faqSchema,raw); const {supabase,organizationId}=await repositoryContext(); const query=faqId?supabase.from("business_faqs").update(values).eq("id",uuid.parse(faqId)).eq("organization_id",organizationId):supabase.from("business_faqs").insert({...values,organization_id:organizationId}); const {data,error}=await query.select().maybeSingle(); if(error)throw databaseFailure(error); if(!data)throw notFound("FAQ"); return data; }
export async function deleteBusinessFaqAction(faqId:string){ const {supabase,organizationId}=await repositoryContext(); const {error}=await supabase.from("business_faqs").delete().eq("id",uuid.parse(faqId)).eq("organization_id",organizationId); if(error)throw databaseFailure(error); }
export async function saveBusinessPolicyAction(policyId:string|null,raw:unknown){ const values=parse(policySchema,raw); const {supabase,organizationId}=await repositoryContext(); const query=policyId?supabase.from("business_policies").update(values).eq("id",uuid.parse(policyId)).eq("organization_id",organizationId):supabase.from("business_policies").insert({...values,organization_id:organizationId}); const {data,error}=await query.select().maybeSingle(); if(error)throw databaseFailure(error); if(!data)throw notFound("Policy"); return data; }
export async function deleteBusinessPolicyAction(policyId:string){ const {supabase,organizationId}=await repositoryContext(); const {error}=await supabase.from("business_policies").delete().eq("id",uuid.parse(policyId)).eq("organization_id",organizationId); if(error)throw databaseFailure(error); }
export async function replaceBusinessAvailabilityAction(raw:unknown){ const windows=parse(windowsSchema,raw); const {supabase,organizationId}=await repositoryContext(); const {error}=await supabase.rpc("replace_business_availability",{p_organization_id:organizationId,p_windows:windows.map(window=>({day_of_week:window.dayOfWeek,start_time:window.startTime,end_time:window.endTime})) as Json}); if(error)throw databaseFailure(error); return {success:true}; }

export async function testAvaTrainingAction(raw:unknown){
  const question=parse(z.string().trim().min(2).max(1000),raw); const {supabase,organizationId}=await repositoryContext();
  const [organizationResult,settingsResult,knowledgeResult,faqResult,policyResult,serviceResult]=await Promise.all([
    supabase.from("organizations").select("name,industry,timezone,description,location,phone,website").eq("id",organizationId).single(),
    supabase.from("organization_settings").select("ai_name,ai_enabled,tone,greeting_message,response_length,emergency_keywords,human_handoff_rules").eq("organization_id",organizationId).single(),
    supabase.from("knowledge_base_entries").select("title,content").eq("organization_id",organizationId).eq("active",true),
    supabase.from("business_faqs").select("question,answer").eq("organization_id",organizationId).eq("active",true),
    supabase.from("business_policies").select("title,content").eq("organization_id",organizationId).eq("active",true),
    supabase.from("services").select("name,description,starting_price,duration_minutes").eq("organization_id",organizationId).eq("active",true),
  ]); const failure=[organizationResult,settingsResult,knowledgeResult,faqResult,policyResult,serviceResult].find(result=>result.error)?.error; if(failure)throw databaseFailure(failure);
  const organization=organizationResult.data,settings=settingsResult.data; if(!organization||!settings)throw notFound("Ava training configuration");
  const knowledge=[{title:"Business profile",content:[organization.description,organization.location&&`Location: ${organization.location}`,organization.phone&&`Phone: ${organization.phone}`,organization.website&&`Website: ${organization.website}`].filter(Boolean).join(". ")},...(knowledgeResult.data??[]),...(faqResult.data??[]).map(item=>({title:`FAQ: ${item.question}`,content:item.answer})),...(policyResult.data??[]),...(serviceResult.data??[]).map(item=>({title:`Service: ${item.name}`,content:`${item.description}. Price: ${Number(item.starting_price).toLocaleString()}. Duration: ${item.duration_minutes} minutes.`}))].filter(item=>item.title&&item.content);
  const context:AvaContext={conversationId:crypto.randomUUID(),customer:{id:crypto.randomUUID(),fullName:"Test customer"},messages:[{role:"user",content:question}],business:{organizationId,name:organization.name,industry:organization.industry,timezone:organization.timezone,knowledge},appointments:[],rules:createAvaConfiguration({name:settings.ai_name,personality:settings.tone as "friendly"|"professional"|"casual",responseStyle:settings.response_length as "short"|"balanced"|"detailed",greetingMessage:settings.greeting_message,emergencyKeywords:settings.emergency_keywords,handoffRules:[settings.human_handoff_rules],aiEnabled:settings.ai_enabled})};
  const config=readAIProviderConfiguration(); const provider=new ResilientAIProvider(getAIProvider(config),getAIFallbackProvider(config)); const retrieval=await new KnowledgeRetriever(new ContextKnowledgeService()).retrieve(question,context.business); const decision=await new AvaDecisionEngine(provider).decide(context,createDefaultToolRegistry()); const completion=await provider.sendMessage({messages:[{role:"system",content:buildAvaSystemPrompt(context,retrieval,undefined,decision)},...context.messages],temperature:.2,metadata:{purpose:"ava_training_sandbox",organizationId}});
  return {response:completion.message.content,sources:retrieval.items.map(item=>({title:item.title,type:item.type})),tool:decision.action,confidence:retrieval.confidence,decisionConfidence:decision.confidence,provider:completion.model.provider,model:completion.model.id};
}
