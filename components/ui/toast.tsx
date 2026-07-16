"use client";

import { motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

export type ToastTone = "success" | "error" | "warning" | "info";

const icons: Record<ToastTone, React.ReactNode> = {
  success: <CheckCircle2 size={18} />,
  error: <XCircle size={18} />,
  warning: <AlertTriangle size={18} />,
  info: <Info size={18} />,
};

export function Toast({ children, tone = "success" }: { children: React.ReactNode; tone?: ToastTone }) {
  return <motion.div
    className={`toast toast-${tone}`}
    role={tone === "error" || tone === "warning" ? "alert" : "status"}
    initial={{ opacity: 0, y: 12, scale: .98 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    exit={{ opacity: 0, y: 6, scale: .98 }}
    transition={{ duration: .18, ease: [.2, .8, .2, 1] }}
  >
    <span className="toast-icon">{icons[tone]}</span>
    {children}
  </motion.div>;
}
