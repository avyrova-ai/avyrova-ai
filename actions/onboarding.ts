"use server";
import { z } from "zod";
import { repositoryContext } from "@/repositories/context";
import { databaseFailure, validationFailed } from "@/lib/errors";
import {
  ONBOARDING_STEPS,
  REQUIRED_ONBOARDING_STEPS,
  type OnboardingStatus,
} from "@/lib/onboarding";
import { writeAuditEvent } from "@/actions/audit";

const stepSchema = z.enum(ONBOARDING_STEPS);
const defaults: OnboardingStatus = {
  currentStep: "business_profile",
  completedSteps: [],
  completedAt: null,
};

export async function getOnboardingStatusAction(): Promise<OnboardingStatus> {
  const { supabase, organizationId } = await repositoryContext();
  const { data, error } = await supabase
    .from("onboarding_status")
    .select("current_step,completed_steps,completed_at")
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (error) throw databaseFailure(error);
  return data
    ? {
        currentStep: data.current_step,
        completedSteps: data.completed_steps,
        completedAt: data.completed_at,
      }
    : defaults;
}

/** Marks a wizard step complete and advances to the next incomplete step; sets completed_at once every required step is done. */
export async function completeOnboardingStepAction(
  raw: unknown,
): Promise<OnboardingStatus> {
  const parsed = stepSchema.safeParse(raw);
  if (!parsed.success) throw validationFailed("Unknown onboarding step.");
  const { supabase, organizationId } = await repositoryContext();
  const current = await getOnboardingStatusAction();
  const completedSteps = current.completedSteps.includes(parsed.data)
    ? current.completedSteps
    : [...current.completedSteps, parsed.data];
  const allRequiredDone = REQUIRED_ONBOARDING_STEPS.every((step) =>
    completedSteps.includes(step),
  );
  const nextStep = allRequiredDone
    ? "completed"
    : (ONBOARDING_STEPS.find(
        (step) =>
          !completedSteps.includes(step) &&
          ONBOARDING_STEPS.indexOf(step) >
            ONBOARDING_STEPS.indexOf(parsed.data),
      ) ??
      ONBOARDING_STEPS.find((step) => !completedSteps.includes(step)) ??
      "completed");
  const completedAt =
    current.completedAt ?? (allRequiredDone ? new Date().toISOString() : null);
  const { error } = await supabase
    .from("onboarding_status")
    .upsert({
      organization_id: organizationId,
      current_step: nextStep,
      completed_steps: completedSteps,
      completed_at: completedAt,
    });
  if (error) throw databaseFailure(error);
  await writeAuditEvent(
    supabase,
    organizationId,
    "onboarding.step.completed",
    "onboarding",
    organizationId,
    { step: parsed.data },
  );
  if (allRequiredDone && !current.completedAt)
    await writeAuditEvent(
      supabase,
      organizationId,
      "onboarding.completed",
      "onboarding",
      organizationId,
    );
  return { currentStep: nextStep, completedSteps, completedAt };
}

/** Persists the step a user navigated to (back or skip) so incomplete setup resumes in the right place. */
export async function setOnboardingStepAction(
  raw: unknown,
): Promise<OnboardingStatus> {
  const parsed = stepSchema.safeParse(raw);
  if (!parsed.success) throw validationFailed("Unknown onboarding step.");
  const { supabase, organizationId } = await repositoryContext();
  const current = await getOnboardingStatusAction();
  const nextStep = current.completedAt ? "completed" : parsed.data;
  const { error } = await supabase
    .from("onboarding_status")
    .upsert({
      organization_id: organizationId,
      current_step: nextStep,
      completed_steps: current.completedSteps,
      completed_at: current.completedAt,
    });
  if (error) throw databaseFailure(error);
  return { ...current, currentStep: nextStep };
}
