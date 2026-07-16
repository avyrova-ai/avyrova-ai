"use client";

import { useEffect, useRef, useState } from "react";

export function Dropdown({ trigger, children, align = "end", label = "Menu" }: { trigger: React.ReactNode; children: React.ReactNode; align?: "start" | "end"; label?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event instanceof MouseEvent && root.current?.contains(event.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);
  return <div className="dropdown" ref={root}>
    <button className="dropdown-trigger" type="button" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(value => !value)}>{trigger}</button>
    {open && <div className={`dropdown-menu dropdown-${align}`} role="menu" onClick={() => setOpen(false)}>{children}</div>}
  </div>;
}
