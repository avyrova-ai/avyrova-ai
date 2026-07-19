"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/supabase/auth";
import type { AuthState } from "./auth";
import { isIndustryValue } from "@/lib/catalog/industries";

const workspace = z
  .object({
    name: z.string().trim().min(2).max(120),
    slug: z
      .string()
      .min(3)
      .max(80)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Use lowercase letters, numbers, and single hyphens",
      ),
    industry: z
      .string()
      .refine(isIndustryValue, "Choose an industry from the list."),
    industryCustomName: z.string().trim().max(100).optional(),
    timezone: z.string().min(2).max(100),
    countryCode: z.string().regex(/^[A-Z]{2}$/),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    locale: z.string().min(2).max(35),
  })
  .refine(
    (value) => value.industry !== "other" || Boolean(value.industryCustomName),
    { message: "Enter your industry.", path: ["industryCustomName"] },
  );
export async function createWorkspaceAction(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  await requireUser();
  const parsed = workspace.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_workspace_localized", {
    p_name: parsed.data.name,
    p_slug: parsed.data.slug,
    p_industry: parsed.data.industry,
    p_industry_custom_name: parsed.data.industryCustomName || undefined,
    p_timezone: parsed.data.timezone,
    p_country_code: parsed.data.countryCode,
    p_currency_code: parsed.data.currencyCode,
    p_locale: parsed.data.locale,
  });
  if (error)
    return {
      error: error.message.includes("slug")
        ? "That workspace URL is already in use."
        : "The workspace could not be created. Check the workspace details and try again.",
    };
  const store = await cookies();
  store.set("avyrova-organization", data, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 31536000,
  });
  redirect("/onboarding");
}
export async function switchWorkspaceAction(organizationId: string) {
  const user = await requireUser();
  const id = z.string().uuid().parse(organizationId);
  const supabase = await createClient();
  const { data } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("organization_id", id)
    .eq("user_id", user.id)
    .eq("status", "active")
    .maybeSingle();
  if (!data) throw new Error("Workspace access is no longer available");
  const store = await cookies();
  store.set("avyrova-organization", id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 31536000,
  });
  redirect("/dashboard");
}
