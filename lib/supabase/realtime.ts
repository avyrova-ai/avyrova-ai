"use client";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "./client";

export function subscribeToOrganization(organizationId:string,onChange:()=>void,conversationId?:string){
  const supabase=createClient();const channels:RealtimeChannel[]=[];
  channels.push(supabase.channel(`org:${organizationId}:operations`).on("postgres_changes",{event:"*",schema:"public",table:"conversations",filter:`organization_id=eq.${organizationId}`},onChange).on("postgres_changes",{event:"*",schema:"public",table:"appointments",filter:`organization_id=eq.${organizationId}`},onChange).on("postgres_changes",{event:"*",schema:"public",table:"notifications",filter:`organization_id=eq.${organizationId}`},onChange).subscribe());
  if(conversationId)channels.push(supabase.channel(`conversation:${conversationId}:messages`).on("postgres_changes",{event:"INSERT",schema:"public",table:"messages",filter:`conversation_id=eq.${conversationId}`},onChange).subscribe());
  return()=>{channels.forEach(channel=>void supabase.removeChannel(channel))};
}
