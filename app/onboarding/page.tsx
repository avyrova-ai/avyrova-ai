import { redirect } from "next/navigation";
import { AlertCircle, FileCode2, MessageSquare, Sparkles } from "lucide-react";
import { OnboardingForm } from "@/components/onboarding-form";
import { Badge } from "@/components/ui";
import { getActiveOrganization, requireUser } from "@/lib/supabase/auth";
import { hasSupabaseEnv } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  if (!hasSupabaseEnv()) return <main className="onboarding-page setup-required-page">
    <header className="onboarding-topbar"><div className="auth-logo"><span className="logo-mark"><MessageSquare size={19} /><Sparkles size={10} /></span><span><b>Avyrova</b><small>Workspace setup</small></span></div></header>
    <section className="setup-required-card">
      <span className="setup-required-icon"><AlertCircle size={25} /></span>
      <Badge tone="amber">Development setup</Badge>
      <h1>Connect Supabase to continue</h1>
      <p>Avyrova needs your local or hosted Supabase project before it can create a secure workspace.</p>
      <div className="setup-required-code"><FileCode2 size={18} /><span>Copy <code>.env.example</code> to <code>.env.local</code>, add your credentials, then restart the app.</span></div>
    </section>
  </main>;
  await requireUser();
  const session = await getActiveOrganization();
  if (session.active) redirect("/dashboard");
  return <OnboardingForm />;
}
