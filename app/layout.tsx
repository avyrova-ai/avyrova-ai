import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { headers } from "next/headers";
import { ToastProvider } from "@/components/toast-provider";
import "./globals.css";
const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;
  return {
    metadataBase: new URL(origin),
    title: { default: "LeadPilot AI", template: "%s · LeadPilot AI" },
    description: "Premium AI receptionist and lead management for home-service businesses.",
    icons: { icon: "/favicon.svg" },
    openGraph: { title: "LeadPilot AI", description: "AI Receptionist for Home-Service Businesses", type: "website", url: origin, images: [{ url: `${origin}/og.png`, width: 1536, height: 1024, alt: "LeadPilot AI dashboard" }] },
    twitter: { card: "summary_large_image", title: "LeadPilot AI", description: "Never miss your next best lead.", images: [`${origin}/og.png`] },
  };
}
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body className={inter.variable}>{children}<ToastProvider/></body></html>; }
