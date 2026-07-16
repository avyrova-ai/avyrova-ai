import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { hasSupabaseEnv, publicSupabaseEnv } from "./env";

const authRoutes=["/login","/signup","/forgot-password","/reset-password"];
const publicRoutes=[...authRoutes,"/auth/callback","/api/webhooks/whatsapp"];
export async function updateSession(request:NextRequest){
  if(!hasSupabaseEnv())return NextResponse.next({request});
  let response=NextResponse.next({request});const {url,key}=publicSupabaseEnv();
  const supabase=createServerClient<Database>(url,key,{cookies:{getAll(){return request.cookies.getAll()},setAll(values){values.forEach(({name,value})=>request.cookies.set(name,value));response=NextResponse.next({request});values.forEach(({name,value,options})=>response.cookies.set(name,value,options))}}});
  const {data}=await supabase.auth.getClaims();const authenticated=Boolean(data?.claims?.sub);const path=request.nextUrl.pathname;const isPublic=publicRoutes.some(route=>path.startsWith(route));
  if(!authenticated&&!isPublic){const url=request.nextUrl.clone();url.pathname="/login";url.searchParams.set("next",`${path}${request.nextUrl.search}`);return NextResponse.redirect(url)}
  if(authenticated&&authRoutes.some(route=>path.startsWith(route))){const url=request.nextUrl.clone();url.pathname="/dashboard";url.search="";return NextResponse.redirect(url)}
  response.headers.set("Cache-Control","private, no-store");return response;
}
