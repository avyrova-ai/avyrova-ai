"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Activity, BarChart3, Bell, BookOpen, Bot, CalendarDays, ChevronDown, Contact, Download, LayoutDashboard, Menu, MessageSquare, Moon, PanelLeftClose, PanelLeftOpen, Plug, Plus, Save, Search, Settings, Sparkles, Sun, Users, Wrench, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useAppStore } from "@/store/app-store";
import { Avatar, Button } from "@/components/ui";
import { useBackend } from "@/components/backend-provider";
import { switchWorkspaceAction } from "@/actions/workspace";
import { logoutAction } from "@/actions/auth";
import { DevelopmentPanel } from "@/components/development-panel";

const nav = [
  ["Dashboard", "/dashboard", LayoutDashboard], ["Conversations", "/conversations", MessageSquare], ["Leads", "/leads", Contact], ["Appointments", "/appointments", CalendarDays], ["Customers", "/customers", Users], ["Train Ava", "/train-ava", Bot], ["Services", "/services", Wrench], ["Knowledge Base", "/knowledge-base", BookOpen], ["Analytics", "/analytics", BarChart3], ["System Health", "/system-health", Activity], ["Integrations", "/integrations", Plug], ["Settings", "/settings", Settings],
] as const;
const titles: Record<string, string> = { "/dashboard": "Dashboard", "/conversations": "Conversations", "/leads": "Lead management", "/appointments": "Appointments", "/customers": "Customers", "/train-ava":"Train Ava", "/services": "Services", "/knowledge-base": "Knowledge base", "/analytics": "Analytics", "/system-health": "System health", "/integrations": "Integrations", "/settings": "Settings" };

const productPaths = new Set<string>(nav.map(([, href]) => href));
function navigateProductPath(href: string) {
  if (!productPaths.has(href) || window.location.pathname === href) return;
  window.history.pushState(null, "", href);
  window.scrollTo({ top: 0, behavior: "instant" });
}
function ProductLink({ href, children, onNavigate, ...props }: { href: string; children: React.ReactNode; onNavigate?: () => void } & Omit<React.ComponentProps<typeof Link>, "href" | "onClick">) {
  return <Link {...props} href={href} prefetch={false} onClick={event => {
    onNavigate?.();
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigateProductPath(href);
  }}>{children}</Link>;
}

function Logo() { return <ProductLink href="/dashboard" className="logo" aria-label="Avyrova dashboard"><span className="logo-mark"><MessageSquare size={18} /><Sparkles size={10} /></span><span><b>Avyrova</b><small>AI Receptionist</small></span></ProductLink>; }

function Sidebar({ mobile = false, collapsed = false, onCollapse }: { mobile?: boolean; collapsed?: boolean; onCollapse?: () => void }) {
  const path = usePathname(); const setMobileOpen = useAppStore(s => s.setMobileOpen); const clearTenantState=useAppStore(s=>s.clearTenantState);const {payload}=useBackend();const [pending,startTransition]=useTransition(); const [account, setAccount] = useState(false); const [workspaceOpen,setWorkspaceOpen]=useState(false); const accountRef = useRef<HTMLDivElement>(null); const workspaceRef=useRef<HTMLDivElement>(null);
  useEffect(() => { const close = (event: MouseEvent | KeyboardEvent) => { if (event instanceof KeyboardEvent && event.key !== "Escape") return; if (event instanceof MouseEvent && (accountRef.current?.contains(event.target as Node)||workspaceRef.current?.contains(event.target as Node))) return; setAccount(false);setWorkspaceOpen(false); }; document.addEventListener("mousedown", close); document.addEventListener("keydown", close); return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); }; }, []);
  const current=payload?.workspaces.find(x=>x.organizationId===payload.organizationId);
  return <aside className={`sidebar ${mobile ? "sidebar-mobile" : ""} ${collapsed && !mobile ? "sidebar-collapsed" : ""}`} aria-label="Workspace navigation">
    <div className="sidebar-top"><Logo />{mobile ? <button onClick={() => setMobileOpen(false)} className="icon-button" aria-label="Close navigation"><X size={19} /></button> : <button onClick={onCollapse} className="icon-button sidebar-collapse" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={collapsed}>{collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>}</div>
    <div className="workspace-label">Workspace</div>
    <div className="workspace-switcher-wrap" ref={workspaceRef}><button className="workspace-switcher" aria-haspopup="menu" aria-expanded={workspaceOpen} onClick={() => {setWorkspaceOpen(!workspaceOpen);setAccount(false)}}><span className="workspace-avatar">{(current?.name ?? "Demo").slice(0, 1)}</span><span className="workspace-copy"><b>{current?.name ?? "Demo workspace"}</b><small>{payload?.role ?? "Owner"}</small></span><ChevronDown size={15} /></button>{workspaceOpen&&<div className="workspace-menu" role="menu"><div className="account-menu-label">Your workspaces</div>{payload?.workspaces.map(workspace=><button role="menuitem" disabled={pending||workspace.organizationId===payload.organizationId} key={workspace.organizationId} onClick={()=>startTransition(async()=>{clearTenantState();await switchWorkspaceAction(workspace.organizationId)})}><span className="workspace-menu-mark">{workspace.organizationId===payload.organizationId?"✓":""}</span><span><b>{workspace.name}</b><small>{workspace.role}</small></span></button>)}</div>}</div>
    <nav aria-label="Main navigation">{nav.map(([label, href, Icon]) => <ProductLink key={href} href={href} title={label} aria-current={path === href ? "page" : undefined} onNavigate={() => setMobileOpen(false)} className={path === href ? "active" : ""}><Icon size={18} /><span>{label}</span></ProductLink>)}</nav>
    <div className="sidebar-bottom"><div className="ai-status"><span className="status-dot" /><div><b>Ava is online</b><small>{current?.name??"Demo workspace"}</small></div><button onClick={() => navigateProductPath("/analytics")}>View activity <Activity size={14} /></button></div><div className="account-wrap" ref={accountRef}><button className="account" aria-haspopup="menu" aria-expanded={account} onClick={() => {setAccount(!account);setWorkspaceOpen(false)}}><Avatar name={payload?.userName??"Ali Raza"} small /><span><b>{payload?.userName??"Ali Raza"}</b><small>{payload?`${payload.role} · ${current?.name}`:"Owner · Demo"}</small></span><ChevronDown size={16} /></button>{account && <div className="account-menu" role="menu"><button role="menuitem" onClick={()=>navigateProductPath("/settings")}>Business settings</button><button role="menuitem" onClick={()=>startTransition(async()=>logoutAction())}>Sign out</button></div>}</div></div>
  </aside>;
}

function resolveTheme(): "light" | "dark" {
  const explicit = document.documentElement.dataset.theme;
  if (explicit === "light" || explicit === "dark") return explicit;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
function subscribeTheme(onChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", onChange);
  window.addEventListener("avyrova:theme", onChange);
  return () => { media.removeEventListener("change", onChange); window.removeEventListener("avyrova:theme", onChange); };
}
export function ThemeToggle() {
  const theme = useSyncExternalStore<"light" | "dark" | null>(subscribeTheme, resolveTheme, () => null);
  const toggle = () => {
    const next = resolveTheme() === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { window.localStorage.setItem("avyrova:theme", next); } catch {}
    window.dispatchEvent(new Event("avyrova:theme"));
  };
  return <button className="icon-button" onClick={toggle} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} title={theme === "dark" ? "Light mode" : "Dark mode"}>
    {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
  </button>;
}

function Header() {
  const path = usePathname(); const [search, setSearch] = useState(""); const [notificationsOpen, setNotificationsOpen] = useState(false); const notifications = useAppStore(s => s.notifications); const conversations=useAppStore(s=>s.conversations);const leads=useAppStore(s=>s.leads);const customers=useAppStore(s=>s.customers);const settingsDirty = useAppStore(s => s.settingsDirty);
  const results = useMemo(() => { const q = search.toLowerCase(); if (!q) return []; return [...conversations.map(x => ({ type: "Conversation", name: x.name, detail: x.preview, href: `/conversations?selected=${x.id}` })), ...leads.map(x => ({ type: "Lead", name: x.name, detail: x.service, href: "/leads" })), ...customers.map(x => ({ type: "Customer", name: x.name, detail: x.location, href: "/customers" }))].filter(x => `${x.name} ${x.detail}`.toLowerCase().includes(q)).slice(0, 6); }, [search,conversations,leads,customers]);
  const actions: Record<string, { label: string; icon: typeof Plus }> = { "/dashboard": { label: "Add lead", icon: Plus }, "/conversations": { label: "New conversation", icon: Plus }, "/leads": { label: "Add lead", icon: Plus }, "/appointments": { label: "Create appointment", icon: Plus }, "/customers": { label: "Add customer", icon: Plus }, "/services": { label: "Add service", icon: Plus }, "/knowledge-base": { label: "Add FAQ", icon: Plus }, "/analytics": { label: "Export report", icon: Download }, "/integrations": { label: "Browse integrations", icon: Plug }, "/settings": { label: "Save changes", icon: Save } };
  const action = actions[path]; const ActionIcon = action?.icon ?? Plus; const showAction = path !== "/settings" || settingsDirty;
  return <header className="header"><div className="header-title"><button className="mobile-menu" onClick={() => useAppStore.getState().setMobileOpen(true)} aria-label="Open menu"><Menu size={21} /></button><div><small>Avyrova</small><h1>{titles[path] ?? "Avyrova"}</h1></div></div><div className="header-actions"><div className="global-search"><Search size={17} /><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search conversations, leads, or customers…" aria-label="Global search" />{search && <div className="search-results">{results.length ? results.map((item, index) => <button key={`${item.name}-${index}`} onClick={() => { navigateProductPath(item.href); setSearch(""); }}><span>{item.name}<small>{item.type} · {item.detail}</small></span></button>) : <p>No matching results</p>}</div>}</div>{path === "/dashboard" && <select className="date-select" aria-label="Dashboard date range"><option>Last 7 days</option><option>Last 30 days</option><option>This quarter</option></select>}<ThemeToggle /><div className="popover-wrap"><button className="icon-button notification-button" onClick={() => setNotificationsOpen(!notificationsOpen)} aria-label="Notifications"><Bell size={19} /><i /></button>{notificationsOpen && <div className="notifications-popover"><strong>Notifications</strong>{notifications.map(n => <button key={n.id}><span className={!n.read ? "unread-dot" : ""} /><span><b>{n.title}</b><small>{n.body}</small><em>{n.time}</em></span></button>)}</div>}</div>{action && showAction && <Button onClick={() => window.dispatchEvent(new CustomEvent("page-action", { detail: path }))}><ActionIcon size={17} />{action.label}</Button>}</div></header>;
}

const bottomNav = [
  ["Home", "/dashboard", LayoutDashboard], ["Inbox", "/conversations", MessageSquare], ["Leads", "/leads", Contact], ["Calendar", "/appointments", CalendarDays], ["Customers", "/customers", Users],
] as const;
function BottomNav() {
  const path = usePathname();
  return <nav className="bottom-nav" aria-label="Primary mobile navigation">{bottomNav.map(([label, href, Icon]) => <ProductLink key={href} href={href} aria-current={path === href ? "page" : undefined} className={path === href ? "active" : ""}><Icon size={20} /><span>{label}</span></ProductLink>)}</nav>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const mobileOpen = useAppStore(s => s.mobileOpen);const {configured}=useBackend(); const [collapsed,setCollapsed]=useState(false);
  useEffect(()=>{const frame=requestAnimationFrame(()=>setCollapsed(window.localStorage.getItem("avyrova:sidebar-collapsed")==="true"));return()=>cancelAnimationFrame(frame)},[]);
  useEffect(()=>{if(!mobileOpen)return;const previous=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.body.style.overflow=previous}},[mobileOpen]);
  const toggleCollapsed=()=>setCollapsed(value=>{const next=!value;window.localStorage.setItem("avyrova:sidebar-collapsed",String(next));return next});
  return <div className={`app-shell ${collapsed ? "shell-collapsed" : ""}`}><Sidebar collapsed={collapsed} onCollapse={toggleCollapsed} /><AnimatePresence>{mobileOpen && <motion.div className="mobile-nav-wrap" role="presentation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{duration:.18}} onClick={() => useAppStore.getState().setMobileOpen(false)}><motion.div initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }} transition={{duration:.22,ease:[.2,.8,.2,1]}} onClick={e => e.stopPropagation()}><Sidebar mobile /></motion.div></motion.div>}</AnimatePresence><div className="app-main">{!configured&&<div className="backend-notice" role="status">Supabase is not configured — showing an in-memory development workspace. Add the variables in <code>.env.example</code> to enable authentication and persistence.</div>}<Header /><motion.main key={usePathname()} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .2 }}>{children}</motion.main></div><BottomNav /><DevelopmentPanel/></div>;
}
