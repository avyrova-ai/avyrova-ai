"use server";
import { z } from "zod";
import { repositoryContext } from "@/repositories/context";
import { databaseFailure, validationFailed } from "@/lib/errors";
import { writeAuditEvent } from "@/actions/audit";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const query = (supabase: any) => supabase;
const originSchema = z
  .string()
  .trim()
  .superRefine((value, context) => {
    if (value.startsWith("file://"))
      context.addIssue({
        code: "custom",
        message:
          "Local files cannot host the widget. Use the Avyrova preview or a localhost web server.",
      });
    else {
      try {
        const url = new URL(value);
        if (
          !["http:", "https:"].includes(url.protocol) ||
          url.origin !== value.replace(/\/$/, "")
        )
          throw new Error();
      } catch {
        context.addIssue({
          code: "custom",
          message:
            "Use a complete website origin such as https://example.com (without a path).",
        });
      }
    }
  });
const schema = z.object({
  enabled: z.boolean(),
  welcomeMessage: z.string().trim().min(2).max(500),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  position: z.enum(["bottom-right", "bottom-left"]),
  launcherLabel: z.string().trim().min(1).max(60),
  size: z.enum(["compact", "standard", "large"]),
  allowedOrigins: z.array(originSchema).max(20),
});
export async function getWidgetSettingsAction() {
  const { supabase, organizationId } = await repositoryContext();
  const { data, error } = await query(supabase)
    .from("widget_settings")
    .select("*")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw databaseFailure(error);
  const { data: org, error: orgError } = await supabase
    .from("organizations")
    .select("public_id")
    .eq("id", organizationId)
    .single();
  if (orgError) throw databaseFailure(orgError);
  return {
    enabled: data?.enabled ?? false,
    welcomeMessage: data?.welcome_message ?? "Hi! How can Ava help today?",
    color: data?.color ?? "#00A86B",
    position: data?.position ?? "bottom-right",
    launcherLabel: data?.launcher_label ?? "Ava AI Assistant",
    size: data?.widget_size ?? "standard",
    allowedOrigins: data?.allowed_origins ?? [],
    publicId: org.public_id,
  };
}
export async function saveWidgetSettingsAction(raw: unknown) {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0].message);
  const { supabase, organizationId } = await repositoryContext();
  // widget_settings rows are created for every workspace by the create_workspace_widget_settings
  // trigger, so this is always an UPDATE — matching organization_settings. An upsert would require
  // an INSERT RLS policy the table intentionally does not grant.
  const { error } = await query(supabase)
    .from("widget_settings")
    .update({
      enabled: parsed.data.enabled,
      welcome_message: parsed.data.welcomeMessage,
      color: parsed.data.color,
      position: parsed.data.position,
      launcher_label: parsed.data.launcherLabel,
      widget_size: parsed.data.size,
      allowed_origins: parsed.data.allowedOrigins,
    })
    .eq("organization_id", organizationId);
  if (error) throw databaseFailure(error);
  await writeAuditEvent(
    supabase,
    organizationId,
    "widget.settings.updated",
    "widget_settings",
    organizationId,
    {
      enabled: parsed.data.enabled,
      position: parsed.data.position,
      size: parsed.data.size,
      approved_origin_count: parsed.data.allowedOrigins.length,
    },
  );
  return { success: true };
}
