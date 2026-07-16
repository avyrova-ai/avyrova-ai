import "server-only";
import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { publicSupabaseEnv } from "./env";

export const createClient=cache(async function createClient(){
  const cookieStore=await cookies();const {url,key}=publicSupabaseEnv();
  return createServerClient<Database>(url,key,{cookies:{getAll(){return cookieStore.getAll()},setAll(values){try{values.forEach(({name,value,options})=>cookieStore.set(name,value,options))}catch{/* Server Components cannot write cookies; proxy refreshes them. */}}}});
});
