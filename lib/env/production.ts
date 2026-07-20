import "server-only";

export interface ProductionEnvironmentCheck { ready: boolean; missing: string[]; invalid: string[]; }

/** Returns variable names only. Values and secrets are never included in diagnostics. */
export function checkProductionEnvironment(env: Record<string,string|undefined> = process.env): ProductionEnvironmentCheck {
  const missing: string[] = [], invalid: string[] = [];
  const requireValue = (name: string) => { if (!env[name]?.trim()) missing.push(name); };
  ["NEXT_PUBLIC_SUPABASE_URL","NEXT_PUBLIC_SUPABASE_ANON_KEY","SUPABASE_SERVICE_ROLE_KEY","NEXT_PUBLIC_APP_URL","AI_PROVIDER","WHATSAPP_PROVIDER","META_VERIFY_TOKEN","META_APP_SECRET"].forEach(requireValue);
  if (env.NEXT_PUBLIC_APP_URL && !isHttpsUrl(env.NEXT_PUBLIC_APP_URL)) invalid.push("NEXT_PUBLIC_APP_URL");
  if (env.NEXT_PUBLIC_SUPABASE_URL && !isHttpsUrl(env.NEXT_PUBLIC_SUPABASE_URL)) invalid.push("NEXT_PUBLIC_SUPABASE_URL");

  const provider = env.AI_PROVIDER?.toLowerCase();
  if (provider !== "openai" && provider !== "groq") invalid.push("AI_PROVIDER");
  if (provider === "openai") requireValue("OPENAI_API_KEY");
  if (provider === "groq") requireValue("GROQ_API_KEY");
  const fallback = env.AI_FALLBACK_PROVIDER?.toLowerCase();
  if (fallback && fallback !== "openai" && fallback !== "groq") invalid.push("AI_FALLBACK_PROVIDER");
  if (fallback === provider) invalid.push("AI_FALLBACK_PROVIDER");
  if (fallback === "openai") requireValue("OPENAI_API_KEY");
  if (fallback === "groq") requireValue("GROQ_API_KEY");

  if (env.WHATSAPP_PROVIDER === "mock") invalid.push("WHATSAPP_PROVIDER");
  if (env.WHATSAPP_PROVIDER !== "mock") {
    requireValue("META_WHATSAPP_TOKEN");
    requireValue("META_PHONE_NUMBER_ID");
  }
  if (env.META_GRAPH_VERSION && !/^v\d+\.\d+$/.test(env.META_GRAPH_VERSION)) invalid.push("META_GRAPH_VERSION");
  return { ready: missing.length === 0 && invalid.length === 0, missing: [...new Set(missing)], invalid: [...new Set(invalid)] };
}

const isHttpsUrl = (value: string) => { try { return new URL(value).protocol === "https:"; } catch { return false; } };
