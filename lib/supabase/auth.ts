import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "./server";
import { hasSupabaseEnv } from "./env";

export const getCurrentUser=cache(async function getCurrentUser(){if(!hasSupabaseEnv())return null;const supabase=await createClient();const {data,error}=await supabase.auth.getUser();if(error)return null;return data.user});
export async function requireUser(){const user=await getCurrentUser();if(!user)redirect("/login");return user}
export const getActiveOrganization=cache(async function getActiveOrganization(){
  const user=await requireUser();const supabase=await createClient();const cookieStore=await cookies();const hint=cookieStore.get("avyrova-organization")?.value;
  const {data,error}=await supabase.from("organization_members").select("organization_id,role,organizations(id,name,slug,logo_url)").eq("user_id",user.id).eq("status","active");
  if(error||!data?.length)return {user,active:null,memberships:[]};const active=data.find(item=>item.organization_id===hint)??data[0];
  try{cookieStore.set("avyrova-organization",active.organization_id,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:60*60*24*365})}catch{}
  return {user,active,memberships:data};
});
