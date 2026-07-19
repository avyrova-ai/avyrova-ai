"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { repositoryContext } from "@/repositories/context";
import { databaseFailure, validationFailed } from "@/lib/errors";
import { writeAuditEvent } from "@/actions/audit";

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  displayName: z.string().trim().max(80),
  locale: z.string().trim().min(2).max(35),
  timeFormat: z.enum(["12h", "24h"]),
});

export async function saveUserProfileAction(input: unknown) {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) throw validationFailed(parsed.error.issues[0].message);
  const { supabase, user, organizationId } = await repositoryContext();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      display_name: parsed.data.displayName || null,
      locale: parsed.data.locale,
      time_format: parsed.data.timeFormat,
    })
    .eq("id", user.id);
  if (error) throw databaseFailure(error);
  await supabase.auth.updateUser({
    data: {
      full_name: parsed.data.fullName,
      name: parsed.data.displayName || parsed.data.fullName,
    },
  });
  await writeAuditEvent(
    supabase,
    organizationId,
    "user.profile.updated",
    "profile",
    user.id,
    { locale: parsed.data.locale, time_format: parsed.data.timeFormat },
  );
  revalidatePath("/settings");
  revalidatePath("/dashboard");
  return { success: true };
}
