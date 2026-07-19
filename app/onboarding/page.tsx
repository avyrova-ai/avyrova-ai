import { redirect } from "next/navigation";
import { AlertCircle, FileCode2, MessageSquare, Sparkles } from "lucide-react";
import { OnboardingForm } from "@/components/onboarding-form";
import {
  OnboardingWizard,
  type OnboardingWizardData,
} from "@/components/onboarding-wizard";
import { Badge } from "@/components/ui";
import { getActiveOrganization, requireUser } from "@/lib/supabase/auth";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { loadWorkspace } from "@/lib/backend/load-workspace";
import { getWidgetSettingsAction } from "@/actions/widget-settings";
import { getOnboardingStatusAction } from "@/actions/onboarding";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ celebrate?: string }>;
}) {
  if (!hasSupabaseEnv())
    return (
      <main className="onboarding-page setup-required-page">
        <header className="onboarding-topbar">
          <div className="auth-logo">
            <span className="logo-mark">
              <MessageSquare size={19} />
              <Sparkles size={10} />
            </span>
            <span>
              <b>Avyrova</b>
              <small>Workspace setup</small>
            </span>
          </div>
        </header>
        <section className="setup-required-card">
          <span className="setup-required-icon">
            <AlertCircle size={25} />
          </span>
          <Badge tone="amber">Development setup</Badge>
          <h1>Connect Supabase to continue</h1>
          <p>
            Avyrova needs your local or hosted Supabase project before it can
            create a secure workspace.
          </p>
          <div className="setup-required-code">
            <FileCode2 size={18} />
            <span>
              Copy <code>.env.example</code> to <code>.env.local</code>, add
              your credentials, then restart the app.
            </span>
          </div>
        </section>
      </main>
    );
  await requireUser();
  const session = await getActiveOrganization();
  if (!session.active) return <OnboardingForm />;

  // Workspace exists: resume the Ava setup wizard until every required step is complete.
  // The wizard swaps in ?celebrate=1 before the final step so the action's server
  // rerender shows the celebration screen instead of redirecting mid-completion.
  const status = await getOnboardingStatusAction();
  const { celebrate } = await searchParams;
  if (status.completedAt && celebrate !== "1") redirect("/dashboard");
  const [payload, widget] = await Promise.all([
    loadWorkspace(),
    getWidgetSettingsAction(),
  ]);
  if (!payload) redirect("/dashboard");
  const data: OnboardingWizardData = {
    status,
    profile: payload.training.profile,
    services: payload.services.map((service) => ({
      id: service.id,
      name: service.name,
      category: service.category,
      description: service.description,
      price: service.price,
      pricingType: service.pricingType ?? "starting_from",
      customPriceLabel: service.customPriceLabel,
      durationMinutes: service.durationMinutes ?? 60,
      active: service.active,
      bookingEnabled: service.bookingEnabled ?? true,
    })),
    availability: payload.training.availability.map(
      ({ dayOfWeek, startTime, endTime }) => ({
        dayOfWeek,
        startTime,
        endTime,
      }),
    ),
    knowledge: {
      faqs: payload.training.faqs.length,
      policies: payload.training.policies.length,
      documents: payload.training.documents.length,
    },
    widget,
  };
  return <OnboardingWizard data={data} />;
}
