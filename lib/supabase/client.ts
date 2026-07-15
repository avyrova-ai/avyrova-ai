"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { publicSupabaseEnv } from "./env";

let browserClient: ReturnType<typeof createBrowserClient<Database>> | undefined;
export function createClient(){const {url,key}=publicSupabaseEnv();browserClient??=createBrowserClient<Database>(url,key);return browserClient;}
