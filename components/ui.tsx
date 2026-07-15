"use client";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export function Button({ children, variant = "primary", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger" }) { return <button className={`button button-${variant} ${className}`} {...props}>{children}</button>; }
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) { return <motion.section initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`card ${className}`}>{children}</motion.section>; }
export function Badge({ children, tone = "green" }: { children: ReactNode; tone?: "green" | "amber" | "red" | "gray" | "blue" }) { return <span className={`badge badge-${tone}`}>{children}</span>; }
export function Avatar({ name, small = false }: { name: string; small?: boolean }) { return <span className={`avatar ${small ? "avatar-small" : ""}`} aria-hidden="true">{name.split(" ").map(part => part[0]).join("").slice(0, 2)}</span>; }

function useDialog(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!open) return; const previous = document.activeElement as HTMLElement | null; const node = ref.current; document.body.style.overflow = "hidden"; const focusable = () => Array.from(node?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []); focusable()[0]?.focus(); const keydown = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); if (event.key === "Tab") { const items = focusable(); if (!items.length) return; const first = items[0], last = items[items.length - 1]; if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); } } }; document.addEventListener("keydown", keydown); return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", keydown); previous?.focus(); }; }, [open, onClose]);
  return ref;
}

export function Modal({ open, title, children, onClose, wide = false }: { open: boolean; title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useDialog(open, onClose); const titleId = `modal-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return <AnimatePresence>{open && <motion.div className="overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={onClose}><motion.div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`modal ${wide ? "modal-wide" : ""}`} initial={{ opacity: 0, scale: .97, y: 12 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: .98 }} onMouseDown={event => event.stopPropagation()}><div className="modal-head"><h2 id={titleId}>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={18} /></button></div>{children}</motion.div></motion.div>}</AnimatePresence>;
}
export function Drawer({ open, title, children, onClose }: { open: boolean; title: string; children: ReactNode; onClose: () => void }) { const ref = useDialog(open, onClose); return <AnimatePresence>{open && <><motion.div className="drawer-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} /><motion.div ref={ref} role="dialog" aria-modal="true" aria-label={title} className="drawer" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", damping: 28, stiffness: 280 }}><div className="modal-head"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close drawer"><X size={18} /></button></div>{children}</motion.div></>}</AnimatePresence>; }
export function EmptyState({ title, body }: { title: string; body: string }) { return <div className="empty"><div>✦</div><h3>{title}</h3><p>{body}</p></div>; }
export function Skeleton({ rows = 3 }: { rows?: number }) { return <div className="skeleton-wrap" aria-label="Loading">{Array.from({ length: rows }).map((_, i) => <span className="skeleton" key={i} />)}</div>; }
export function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) { return <label className="field"><span>{label}</span>{children}{error && <small className="field-error" role="alert">{error}</small>}</label>; }
