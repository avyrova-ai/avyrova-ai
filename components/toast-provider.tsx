"use client";
import { useEffect, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Toast, type ToastTone } from "@/components/ui";

type ToastDetail = string | { message: string; tone?: ToastTone };

export function ToastProvider() {
  const [toast, setToast] = useState<{ message: string; tone: ToastTone } | null>(null);
  useEffect(() => {
    let timer: number | undefined;
    const listener = (event: Event) => {
      const detail = (event as CustomEvent<ToastDetail>).detail;
      const next = typeof detail === "string" ? { message: detail, tone: "success" as ToastTone } : { message: detail.message, tone: detail.tone ?? "success" };
      setToast(next);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setToast(null), next.tone === "error" ? 4200 : 3000);
    };
    window.addEventListener("toast", listener);
    return () => { window.clearTimeout(timer); window.removeEventListener("toast", listener); };
  }, []);
  return <AnimatePresence>{toast && <Toast tone={toast.tone}>{toast.message}</Toast>}</AnimatePresence>;
}
