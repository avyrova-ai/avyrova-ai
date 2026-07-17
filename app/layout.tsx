import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { headers } from "next/headers";
import { ToastProvider } from "@/components/toast-provider";
import "./globals.css";
import "./design-system.css";
import "./auth-design.css";
import "./product-experience.css";
import "./conversation-experience.css";
import "./crm-experience.css";
import "./business-experience.css";
import "./train-ava.css";
import "./onboarding-setup.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const origin = `${protocol}://${host}`;
  return {
    metadataBase: new URL(origin),
    title: { default: "Avyrova · AI Receptionist", template: "%s · Avyrova" },
    description: "Every lead answered. Every opportunity captured.",
    icons: { icon: "/favicon.svg" },
    openGraph: { title: "Avyrova · AI Receptionist", description: "Every lead answered. Every opportunity captured.", type: "website", url: origin, images: [{ url: `${origin}/og.png`, width: 1536, height: 1024, alt: "Avyrova AI Receptionist" }] },
    twitter: { card: "summary_large_image", title: "Avyrova · AI Receptionist", description: "Every lead answered. Every opportunity captured.", images: [`${origin}/og.png`] },
  };
}
const themeInitScript = `try{var t=localStorage.getItem("avyrova:theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={inter.variable} suppressHydrationWarning>
    <body><script dangerouslySetInnerHTML={{ __html: themeInitScript }} />{children}<ToastProvider/></body>
  </html>;
}
