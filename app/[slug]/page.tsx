import { notFound, redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { BackendProvider } from "@/components/backend-provider";
import { ProductRouter } from "@/components/product-router";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import {
  loadWorkspace,
  loadWorkspaceShell,
} from "@/lib/backend/load-workspace";

const productSlugs = [
  "dashboard",
  "conversations",
  "leads",
  "appointments",
  "customers",
  "train-ava",
  "services",
  "knowledge-base",
  "analytics",
  "integrations",
  "settings",
  "system-health",
  "widget-preview",
];
const supportedSlugs = new Set(productSlugs);

export function generateStaticParams() {
  return productSlugs.map((slug) => ({ slug }));
}

export const dynamic = "force-dynamic";

export default async function RoutePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!supportedSlugs.has(slug)) notFound();

  const configured = hasSupabaseEnv();
  const payload = configured
    ? await (slug === "system-health" ? loadWorkspaceShell() : loadWorkspace())
    : null;
  if (configured && !payload) redirect("/onboarding");

  return (
    <BackendProvider configured={configured} payload={payload}>
      <AppShell>
        <ProductRouter />
      </AppShell>
    </BackendProvider>
  );
}
