// Shared onboarding step definitions used by the setup wizard, server actions, and dashboard.
export const ONBOARDING_STEPS = ["business_profile", "services", "availability", "knowledge", "test_ava", "widget_setup"] as const;
export type OnboardingStep = (typeof ONBOARDING_STEPS)[number];
export const REQUIRED_ONBOARDING_STEPS: readonly OnboardingStep[] = ["business_profile", "services", "availability", "widget_setup"];

export interface OnboardingStatus { currentStep: string; completedSteps: string[]; completedAt: string | null }

export const onboardingProgress = (status: Pick<OnboardingStatus, "completedSteps" | "completedAt">) =>
  status.completedAt ? 100 : Math.round(status.completedSteps.filter(step => (ONBOARDING_STEPS as readonly string[]).includes(step)).length / ONBOARDING_STEPS.length * 100);
