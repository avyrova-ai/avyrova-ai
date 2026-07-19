"use client";

import { usePathname } from "next/navigation";
import { DashboardPage } from "@/components/dashboard-page";
import { ConversationsPage } from "@/components/conversations-page";
import { AppointmentsPage, ServicesPage } from "@/components/records-pages";
import { CustomersCrmPage, LeadsCrmPage } from "@/components/crm-pages";
import {
  AnalyticsPage,
  KnowledgeBasePage,
  SettingsPage,
} from "@/components/admin-pages";
import { IntegrationsPage } from "@/components/integrations-experience";
import { TrainAvaPage } from "@/components/train-ava-page";
import { SystemHealthPage } from "@/components/system-health-page";
import { WidgetPreviewPage } from "@/components/widget-preview-page";

const pages: Record<string, React.ComponentType> = {
  dashboard: DashboardPage,
  conversations: ConversationsPage,
  leads: LeadsCrmPage,
  appointments: AppointmentsPage,
  customers: CustomersCrmPage,
  services: ServicesPage,
  "knowledge-base": KnowledgeBasePage,
  analytics: AnalyticsPage,
  integrations: IntegrationsPage,
  "train-ava": TrainAvaPage,
  "system-health": SystemHealthPage,
  "widget-preview": WidgetPreviewPage,
  settings: SettingsPage,
};

export function ProductRouter() {
  const pathname = usePathname();
  const slug = pathname.split("/").filter(Boolean)[0] ?? "dashboard";
  const Page = pages[slug] ?? DashboardPage;
  return <Page />;
}
