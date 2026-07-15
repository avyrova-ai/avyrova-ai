import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/onboarding-form";
import { getActiveOrganization, requireUser } from "@/lib/supabase/auth";
import { hasSupabaseEnv } from "@/lib/supabase/env";
export const dynamic="force-dynamic";
export default async function OnboardingPage(){if(!hasSupabaseEnv())return <main className="onboarding-page"><section className="onboarding-card"><h1>Supabase setup required</h1><p>Copy <code>.env.example</code> to <code>.env.local</code>, add your Supabase credentials, and restart the app.</p></section></main>;await requireUser();const session=await getActiveOrganization();if(session.active)redirect("/dashboard");return <OnboardingForm/>}
