import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { DashboardPage } from "@/components/dashboard-page";
import { ConversationsPage } from "@/components/conversations-page";
import { AppointmentsPage, CustomersPage, LeadsPage, ServicesPage } from "@/components/records-pages";
import { AnalyticsPage, IntegrationsPage, KnowledgeBasePage, SettingsPage } from "@/components/admin-pages";
import { BackendProvider } from "@/components/backend-provider";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { loadWorkspace } from "@/lib/backend/load-workspace";
import { redirect } from "next/navigation";

const pages: Record<string, React.ComponentType> = { dashboard: DashboardPage, conversations: ConversationsPage, leads: LeadsPage, appointments: AppointmentsPage, customers: CustomersPage, services: ServicesPage, "knowledge-base": KnowledgeBasePage, analytics: AnalyticsPage, integrations: IntegrationsPage, settings: SettingsPage };
export function generateStaticParams() { return Object.keys(pages).map(slug => ({ slug })); }
export const dynamic="force-dynamic";
export default async function RoutePage({ params }: { params: Promise<{ slug: string }> }) { const { slug } = await params; const Page = pages[slug]; if (!Page) notFound(); const configured=hasSupabaseEnv();const payload=configured?await loadWorkspace():null;if(configured&&!payload)redirect("/onboarding");return <BackendProvider configured={configured} payload={payload}><AppShell><Page /></AppShell></BackendProvider>; }
