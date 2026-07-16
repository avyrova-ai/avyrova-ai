"use client";

import { motion } from "framer-motion";

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <motion.section initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .18 }} className={`card ${className}`.trim()}>{children}</motion.section>;
}
