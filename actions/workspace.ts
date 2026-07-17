"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/supabase/auth";
import type { AuthState } from "./auth";

const workspace=z.object({name:z.string().min(2).max(120),slug:z.string().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/,"Use lowercase letters, numbers, and single hyphens"),industry:z.string().min(2),timezone:z.string().min(2)});
export async function createWorkspaceAction(_:AuthState,formData:FormData):Promise<AuthState>{await requireUser();const parsed=workspace.safeParse(Object.fromEntries(formData));if(!parsed.success)return{error:parsed.error.issues[0].message};const supabase=await createClient();const {data,error}=await supabase.rpc("create_workspace",{p_name:parsed.data.name,p_slug:parsed.data.slug,p_industry:parsed.data.industry,p_timezone:parsed.data.timezone});if(error)return{error:error.message.includes("slug")?"That workspace URL is already in use.":"The workspace could not be created."};const store=await cookies();store.set("avyrova-organization",data,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:31536000});redirect("/onboarding")}
export async function switchWorkspaceAction(organizationId:string){const user=await requireUser();const id=z.string().uuid().parse(organizationId);const supabase=await createClient();const {data}=await supabase.from("organization_members").select("organization_id").eq("organization_id",id).eq("user_id",user.id).eq("status","active").maybeSingle();if(!data)throw new Error("Workspace access is no longer available");const store=await cookies();store.set("avyrova-organization",id,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:31536000});redirect("/dashboard")}
