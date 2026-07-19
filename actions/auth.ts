"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export type AuthState = { error?: string; success?: string };
const email = z.string().email("Enter a valid email address");
const password = z
  .string()
  .min(8, "Use at least 8 characters")
  .regex(/[A-Z]/, "Include an uppercase letter")
  .regex(/[a-z]/, "Include a lowercase letter")
  .regex(/[0-9]/, "Include a number");
const safeNext = (value: FormDataEntryValue | null) => {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
};
export async function loginAction(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  if (!hasSupabaseEnv())
    return {
      error: "Supabase is not configured. See the development setup notice.",
    };
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password") })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error: authError } = await supabase.auth.signInWithPassword(
    parsed.data,
  );
  if (authError) return { error: "Email or password is incorrect." };
  redirect(safeNext(formData.get("next")));
}
export async function signupAction(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  if (!hasSupabaseEnv())
    return {
      error:
        "Supabase is not configured. Add environment variables before signing up.",
    };
  const parsed = z
    .object({
      fullName: z.string().min(2, "Enter your full name"),
      email,
      password,
      confirmPassword: z.string(),
    })
    .refine((x) => x.password === x.confirmPassword, {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  const { data, error: authError } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${appUrl}/auth/callback?next=/onboarding`,
    },
  });
  if (authError)
    return {
      error: authError.message.includes("registered")
        ? "An account already exists for this email."
        : "The account could not be created.",
    };
  if (!data.session)
    return {
      success:
        "Check your email to confirm your account, then continue to onboarding.",
    };
  redirect("/onboarding");
}
export async function forgotPasswordAction(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  if (!hasSupabaseEnv()) return { error: "Supabase is not configured." };
  const parsed = email.safeParse(formData.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${appUrl}/auth/callback?next=/reset-password`,
  });
  return {
    success: "If an account exists, a password reset link has been sent.",
  };
}
export async function resetPasswordAction(
  _: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = z
    .object({ password, confirmPassword: z.string() })
    .refine((x) => x.password === x.confirmPassword, {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error)
    return {
      error: "Your reset session expired. Request a new password reset link.",
    };
  return { success: "Password updated. You can now sign in." };
}
export async function changePasswordAction(input: unknown) {
  const parsed = z
    .object({ password, confirmPassword: z.string() })
    .refine((x) => x.password === x.confirmPassword, {
      message: "Passwords do not match",
      path: ["confirmPassword"],
    })
    .safeParse(input);
  if (!parsed.success) throw new Error(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error)
    throw new Error(
      "Password could not be updated. Please sign in again and retry.",
    );
  return { success: true };
}
export async function logoutAction() {
  if (hasSupabaseEnv()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
