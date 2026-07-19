"use client";
import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ScrollText,
  Filter as FilterIcon,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  Bot,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Coffee,
  GripVertical,
  Info,
  KeyRound,
  Loader2,
  MessageSquare,
  Plus,
  Save,
  Shield,
  Smile,
  Trash2,
  Users,
  Zap,
} from "lucide-react";
import { useAppStore } from "@/store/app-store";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  PasswordInput,
} from "@/components/ui";
import { getAnalyticsAction } from "@/actions/analytics";
import { getAuditLogsAction, type AuditLogEntry } from "@/actions/audit-logs";
import type {
  AnalyticsRange,
  BusinessAnalytics,
} from "@/src/analytics/analytics-types";
import { TeamSettings } from "@/components/backend-settings";
import { BillingSettings } from "@/components/billing-experience";
import { OrganizationLogoUpload } from "@/components/image-upload";
import { useBackend } from "@/components/backend-provider";
import {
  deleteFaqAction,
  saveAvaSettingsAction,
  saveFaqAction,
  saveKnowledgeEntryAction,
} from "@/actions/data";
import { createAvaConfiguration } from "@/ai";
import { saveUserProfileAction } from "@/actions/profile";
import { AvatarUpload } from "@/components/image-upload";
import { formatCurrency } from "@/lib/localization";
import {
  countryOptions,
  currencyOptions,
  timezoneOptions,
} from "@/lib/localization";
import { IndustryPicker } from "@/components/industry-picker";
import { saveBusinessProfileAction } from "@/actions/train-ava";
import { changePasswordAction } from "@/actions/auth";
import { useSessionPreference } from "@/components/use-session-preference";

const notify = (
  text: string,
  tone: "success" | "error" | "warning" | "info" = "success",
) =>
  window.dispatchEvent(
    new CustomEvent("toast", { detail: { message: text, tone } }),
  );

export function KnowledgeBasePage() {
  const { payload } = useBackend();
  const initialSections: Array<{
    id?: string;
    title: string;
    icon: typeof Building2;
    copy: string;
  }> = payload
    ? payload.knowledge.map((x) => ({
        id: x.id,
        title: x.title,
        icon: Building2,
        copy: x.content,
      }))
    : [
        {
          title: "Business Information",
          icon: Building2,
          copy: "Add a concise description of your business, customers, and service area.",
        },
        {
          title: "Services and Pricing",
          icon: CircleDollarSign,
          copy: "Six active services include transparent starting prices and estimated durations.",
        },
        {
          title: "Service Areas",
          icon: Info,
          copy: "Add the cities, regions, or remote areas your business serves.",
        },
        {
          title: "Opening Hours",
          icon: Clock3,
          copy: "Monday–Friday 8:00 AM–6:00 PM · Saturday 9:00 AM–3:00 PM",
        },
        {
          title: "Policies",
          icon: Shield,
          copy: "Free cancellation up to 24 hours before a scheduled appointment.",
        },
        {
          title: "Emergency Instructions",
          icon: AlertTriangle,
          copy: "For urgent safety concerns, instruct the customer to leave the property and call emergency services before escalation.",
        },
        {
          title: "Custom Ava Instructions",
          icon: Bot,
          copy: "Always confirm the service address and preferred time before offering an appointment.",
        },
      ];
  const [sections, setSections] = useState(initialSections);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [dirty, setDirty] = useState(false);
  const [faqOpen, setFaqOpen] = useState(false);
  const [faqEdit, setFaqEdit] = useState<number | null>(null);
  const [faqQuery, setFaqQuery] = useState("");
  const [faqs, setFaqs] = useState<
    Array<{ id?: string; q: string; a: string }>
  >(
    payload
      ? payload.faqs.map((x) => ({ id: x.id, q: x.question, a: x.answer }))
      : [
          {
            q: "Do you offer emergency service?",
            a: "Yes, Ava can triage urgent requests and notify the on-call team.",
          },
          {
            q: "Which areas do you serve?",
            a: "Update this answer with the locations your business serves.",
          },
          {
            q: "Is there a diagnostic fee?",
            a: "Our standard diagnostic visit starts at 89 in your configured currency.",
          },
        ],
  );
  useEffect(() => {
    const h = (e: Event) => {
      if ((e as CustomEvent).detail === "/knowledge-base") {
        setFaqEdit(null);
        setFaqOpen(true);
      }
    };
    window.addEventListener("page-action", h);
    return () => window.removeEventListener("page-action", h);
  }, []);
  const health = Math.round(
    ((sections.filter((s) => s.copy.trim().length > 30).length /
      sections.length) *
      0.75 +
      (Math.min(faqs.length, 5) / 5) * 0.25) *
      100,
  );
  const recommendations = [
    sections.some((s) => s.copy.length < 30) &&
      "Complete short knowledge sections",
    faqs.length < 5 && `Add ${5 - faqs.length} more FAQs`,
  ].filter(Boolean);
  const startEdit = (index: number) => {
    setEditing(index);
    setDraft(sections[index].copy);
    setDirty(false);
  };
  const saveSection = async () => {
    if (editing === null || draft.trim().length < 20) return;
    try {
      if (sections[editing].id)
        await saveKnowledgeEntryAction(sections[editing].id, {
          content: draft.trim(),
        });
      setSections(
        sections.map((s, i) =>
          i === editing ? { ...s, copy: draft.trim() } : s,
        ),
      );
      setEditing(null);
      setDirty(false);
      notify("Knowledge section saved");
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Unable to save knowledge",
        "error",
      );
    }
  };
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h2>Knowledge base</h2>
          <p>Teach Ava how to represent your business accurately.</p>
        </div>
        {dirty && <Badge tone="amber">Unsaved changes</Badge>}
      </div>
      <div className="knowledge-layout">
        <div className="knowledge-main">
          {sections.map(({ title, icon: Icon, copy }, index) => (
            <Card className="knowledge-card" key={title}>
              <div className="knowledge-icon">
                <Icon size={18} />
              </div>
              <div>
                <h3>{title}</h3>
                <p>{copy}</p>
              </div>
              <Button variant="secondary" onClick={() => startEdit(index)}>
                Edit
              </Button>
            </Card>
          ))}
          <Card>
            <div className="card-heading">
              <div>
                <h3>Frequently asked questions</h3>
                <p>Common questions Ava can answer instantly.</p>
              </div>
              <Button
                onClick={() => {
                  setFaqEdit(null);
                  setFaqOpen(true);
                }}
              >
                <Plus size={15} />
                Add FAQ
              </Button>
            </div>
            <div className="data-toolbar">
              <div className="search-box">
                <input
                  value={faqQuery}
                  onChange={(e) => setFaqQuery(e.target.value)}
                  placeholder="Search FAQs"
                  aria-label="Search FAQs"
                />
              </div>
            </div>
            <div className="faq-list">
              {faqs
                .map((faq, i) => ({ faq, i }))
                .filter(({ faq }) =>
                  `${faq.q} ${faq.a}`
                    .toLowerCase()
                    .includes(faqQuery.toLowerCase()),
                )
                .map(({ faq, i }) => (
                  <div key={faq.q}>
                    <GripVertical size={16} />
                    <span>
                      <b>{faq.q}</b>
                      <small>{faq.a}</small>
                    </span>
                    <button
                      className="icon-button"
                      aria-label={`Edit ${faq.q}`}
                      onClick={() => {
                        setFaqEdit(i);
                        setFaqOpen(true);
                      }}
                    >
                      <Save size={15} />
                    </button>
                    <button
                      className="icon-button"
                      aria-label={`Delete ${faq.q}`}
                      onClick={async () => {
                        if (confirm("Delete this FAQ?")) {
                          if (faq.id) await deleteFaqAction(faq.id);
                          setFaqs(faqs.filter((_, j) => j !== i));
                          notify("FAQ deleted");
                        }
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                    <button
                      className="icon-button"
                      disabled={i === 0}
                      aria-label="Move FAQ up"
                      onClick={() => {
                        const x = [...faqs];
                        [x[i - 1], x[i]] = [x[i], x[i - 1]];
                        setFaqs(x);
                      }}
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      className="icon-button"
                      disabled={i === faqs.length - 1}
                      aria-label="Move FAQ down"
                      onClick={() => {
                        const x = [...faqs];
                        [x[i], x[i + 1]] = [x[i + 1], x[i]];
                        setFaqs(x);
                      }}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                ))}
            </div>
          </Card>
        </div>
        <aside>
          <Card className="health-card">
            <div
              className="health-ring"
              style={{
                background: `conic-gradient(#079455 ${health * 3.6}deg,var(--surface-subtle) 0)`,
              }}
            >
              <span>
                <b>{health}%</b>
                <small>complete</small>
              </span>
            </div>
            <h3>Ava Knowledge Health</h3>
            <p>
              {health >= 90
                ? "Ava has strong coverage for common customer questions."
                : "A few details could improve Ava’s accuracy."}
            </p>
            <ul>
              {recommendations.length ? (
                recommendations.map((item) => (
                  <li key={String(item)}>
                    <AlertTriangle size={15} />
                    {item}
                  </li>
                ))
              ) : (
                <li>
                  <Check size={15} />
                  Core knowledge is complete
                </li>
              )}
            </ul>
            <Button
              variant="secondary"
              onClick={() =>
                document
                  .querySelector(".knowledge-main")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              Review knowledge
            </Button>
          </Card>
        </aside>
      </div>
      <Modal
        open={editing !== null}
        title={editing === null ? "Edit knowledge" : sections[editing].title}
        onClose={() => {
          setEditing(null);
          setDirty(false);
        }}
      >
        <div className="form-grid">
          <Field label="Information">
            <textarea
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setDirty(true);
              }}
              rows={7}
              minLength={20}
              maxLength={600}
            />
          </Field>
          <small>{draft.length}/600 characters</small>
          <div className="modal-actions">
            <Button
              variant="secondary"
              onClick={() => {
                setEditing(null);
                setDirty(false);
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={draft.trim().length < 20 || !dirty}
              onClick={saveSection}
            >
              Save changes
            </Button>
          </div>
        </div>
      </Modal>
      <Modal
        open={faqOpen}
        title={faqEdit === null ? "Add FAQ" : "Edit FAQ"}
        onClose={() => setFaqOpen(false)}
      >
        <form
          className="form-grid"
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const faq = {
              q: String(f.get("q")).trim(),
              a: String(f.get("a")).trim(),
            };
            const existingFaq = faqEdit === null ? undefined : faqs[faqEdit];
            const saved = payload
              ? await saveFaqAction(existingFaq?.id ?? null, {
                  question: faq.q,
                  answer: faq.a,
                  active: true,
                  sort_order: faqEdit ?? faqs.length,
                })
              : null;
            const next = { ...faq, id: saved?.id ?? existingFaq?.id };
            setFaqs(
              faqEdit === null
                ? [...faqs, next]
                : faqs.map((x, i) => (i === faqEdit ? next : x)),
            );
            setFaqOpen(false);
            notify(faqEdit === null ? "FAQ added" : "FAQ updated");
          }}
        >
          <Field label="Question">
            <input
              name="q"
              required
              minLength={5}
              defaultValue={faqEdit === null ? "" : faqs[faqEdit]?.q}
            />
          </Field>
          <Field label="Answer">
            <textarea
              name="a"
              rows={4}
              required
              minLength={10}
              defaultValue={faqEdit === null ? "" : faqs[faqEdit]?.a}
            />
          </Field>
          <Button type="submit">
            {faqEdit === null ? "Add FAQ" : "Save FAQ"}
          </Button>
        </form>
      </Modal>
    </div>
  );
}

const ANALYTIC_RANGES = [
  ["today", "Today"],
  ["7d", "Last 7 days"],
  ["30d", "Last 30 days"],
  ["90d", "Last 90 days"],
  ["all", "All time"],
] as const;
const isAnalyticsRange = (value: string): value is AnalyticsRange =>
  ANALYTIC_RANGES.some(([candidate]) => candidate === value);
const SOURCE_LABELS: Record<string, string> = {
  website_widget: "Website widget",
  ava: "Ava",
  manual: "Manual",
  whatsapp: "WhatsApp",
  sms: "SMS",
};
const demoAnalytics: BusinessAnalytics = {
  range: "30d",
  start: "",
  end: "",
  conversations: {
    total: 128,
    aiHandled: 104,
    humanTakeover: 24,
    needsAttention: 3,
  },
  messages: { total: 1240, aiMessages: 640, humanMessages: 180 },
  averageResponseSeconds: 9,
  leads: {
    total: 42,
    qualified: 24,
    booked: 11,
    converted: 8,
    bySource: { website_widget: 26, manual: 16 },
  },
  appointments: {
    total: 24,
    byAva: 15,
    completed: 14,
    cancelled: 2,
    upcoming: 6,
  },
  revenue: {
    estimatedTotal: 6240,
    byAva: 4180,
    completedTotal: 3350,
    unpricedAppointments: 0,
    byService: { "AC Repair": 2850, "Deep Cleaning": 1890, Plumbing: 1500 },
    bySource: { ava: 4180, manual: 2060 },
  },
  widget: { visitors: 412, chatsStarted: 96 },
  events: {},
};
export function AnalyticsPage() {
  const { payload } = useBackend();
  const isDemo = !payload;
  const money = (value: number) =>
    formatCurrency(
      Math.round(value),
      payload?.localization.currencyCode ?? "USD",
      payload?.localization.locale ?? "en-US",
    );
  const [range, setRange] = useSessionPreference<AnalyticsRange>(
    "avyrova:analytics-range",
    "30d",
    isAnalyticsRange,
  );
  // `loaded.range` tracks which range the current data belongs to, so loading is derived (no setState in effect).
  const [loaded, setLoaded] = useState<{
    range: AnalyticsRange | null;
    data: BusinessAnalytics | null;
    error: string;
  }>({
    range: isDemo ? range : null,
    data: isDemo ? demoAnalytics : null,
    error: "",
  });
  useEffect(() => {
    if (isDemo) return;
    let cancelled = false;
    getAnalyticsAction(range)
      .then((data) => {
        if (!cancelled) setLoaded({ range, data, error: "" });
      })
      .catch((error) => {
        if (!cancelled)
          setLoaded({
            range,
            data: null,
            error:
              error instanceof Error
                ? error.message
                : "Unable to load analytics",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [range, isDemo]);
  const ready = isDemo || loaded.range === range;
  const loading = !ready;
  const loadError = ready ? loaded.error : "";
  const stats = loaded.data ?? demoAnalytics;
  const revenueUnavailable =
    stats.revenue.estimatedTotal === 0 &&
    stats.revenue.unpricedAppointments > 0;
  const conversionRate =
    stats.leads.total > 0
      ? Math.round(
          (100 * (stats.leads.booked + stats.leads.converted)) /
            stats.leads.total,
        )
      : 0;
  const chatConversion =
    stats.widget.chatsStarted > 0
      ? Math.round(
          (100 * (stats.leads.bySource.website_widget ?? 0)) /
            stats.widget.chatsStarted,
        )
      : 0;
  const sources = Object.entries(stats.leads.bySource).map(([name, value]) => ({
    name: SOURCE_LABELS[name] ?? name,
    value,
  }));
  const revenueByService = Object.entries(stats.revenue.byService).map(
    ([name, value]) => ({ name, value }),
  );
  const funnel: [string, string][] = [
    ["Visitors", stats.widget.visitors.toLocaleString()],
    ["Conversations", stats.conversations.total.toLocaleString()],
    ["Leads", stats.leads.total.toLocaleString()],
    ["Appointments", stats.appointments.total.toLocaleString()],
    [
      "Revenue",
      revenueUnavailable
        ? "Estimate unavailable"
        : money(stats.revenue.estimatedTotal),
    ],
  ];
  const funnelMax = Math.max(
    stats.widget.visitors,
    stats.conversations.total,
    stats.leads.total,
    stats.appointments.total,
    1,
  );
  const funnelWidths = [
    stats.widget.visitors,
    stats.conversations.total,
    stats.leads.total,
    stats.appointments.total,
    stats.appointments.total,
  ].map((value) => (value === 0 ? 0 : Math.round((100 * value) / funnelMax)));
  const exportReport = () => {
    const rows = [
      ["Avyrova Analytics"],
      ["Range", range],
      ["Conversations", String(stats.conversations.total)],
      ["AI handled", String(stats.conversations.aiHandled)],
      ["Human takeovers", String(stats.conversations.humanTakeover)],
      ["Leads", String(stats.leads.total)],
      ["Appointments", String(stats.appointments.total)],
      ["Ava appointments", String(stats.appointments.byAva)],
      ["Estimated revenue", String(stats.revenue.estimatedTotal)],
      ["Ava revenue", String(stats.revenue.byAva)],
    ];
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.join(",")).join("\r\n")], {
        type: "text/csv",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "avyrova-analytics.csv";
    a.click();
    URL.revokeObjectURL(url);
  };
  useEffect(() => {
    const h = (e: Event) => {
      if ((e as CustomEvent).detail === "/analytics") exportReport();
    };
    window.addEventListener("page-action", h);
    return () => window.removeEventListener("page-action", h);
  });
  const tooltip = {
    contentStyle: {
      background: "var(--surface)",
      border: "1px solid var(--border)",
      borderRadius: 12,
      boxShadow: "var(--shadow-floating)",
      color: "var(--text-primary)",
    },
    labelStyle: { fontWeight: 700, color: "var(--text-primary)" },
  };
  const overview = [
    [
      "Conversations handled",
      stats.conversations.total.toLocaleString(),
      MessageSquare,
    ],
    ["Leads captured", stats.leads.total.toLocaleString(), Users],
    [
      "Appointments booked",
      stats.appointments.total.toLocaleString(),
      CalendarDays,
    ],
    ["Lead conversion", `${conversionRate}%`, Zap],
  ] as const;
  const activity = [
    ["AI conversations", stats.conversations.aiHandled.toLocaleString(), Bot],
    [
      "Human takeovers",
      stats.conversations.humanTakeover.toLocaleString(),
      Users,
    ],
    [
      "Ava responses sent",
      stats.messages.aiMessages.toLocaleString(),
      MessageSquare,
    ],
    ["Avg. response time", `${stats.averageResponseSeconds}s`, Clock3],
  ] as const;
  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h2>Analytics</h2>
          <p>The value Ava creates for your business.</p>
        </div>
        <div>
          {isDemo && <Badge tone="amber">Demo data</Badge>}
          <select
            value={range}
            onChange={(e) => setRange(e.target.value as AnalyticsRange)}
            aria-label="Analytics time range"
            disabled={isDemo}
          >
            {ANALYTIC_RANGES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {loading ? (
        <div
          className="skeleton-wrap analytics-loading"
          aria-label="Loading analytics"
        >
          <span className="skeleton" style={{ height: 120 }} />
          <span className="skeleton" style={{ height: 90 }} />
          <span className="skeleton" style={{ height: 260 }} />
        </div>
      ) : loadError ? (
        <div className="notice" role="alert">
          {loadError}
        </div>
      ) : (
        <>
          <Card className="revenue-hero">
            <div>
              <small>Ava generated</small>
              <strong>
                {revenueUnavailable
                  ? "Estimate unavailable"
                  : money(stats.revenue.byAva)}
              </strong>
              <p>
                {revenueUnavailable
                  ? `${stats.revenue.unpricedAppointments} booked appointment${stats.revenue.unpricedAppointments === 1 ? "" : "s"} have no service price yet — add prices in Services to see revenue.`
                  : `estimated revenue from ${stats.appointments.byAva} Ava-booked appointment${stats.appointments.byAva === 1 ? "" : "s"} · ${money(stats.revenue.estimatedTotal)} total estimated`}
              </p>
            </div>
            <span className="revenue-hero-icon">
              <CircleDollarSign size={26} />
            </span>
          </Card>
          <div className="analytics-metrics">
            {overview.map(([label, value, Icon]) => (
              <Card key={label}>
                <span>
                  <Icon size={17} />
                </span>
                <small>{label}</small>
                <b>{value}</b>
                <em>{isDemo ? "Demo" : "Live"}</em>
              </Card>
            ))}
          </div>
          <h3 className="analytics-section-title">Ava activity</h3>
          <div className="analytics-metrics">
            {activity.map(([label, value, Icon]) => (
              <Card key={label}>
                <span>
                  <Icon size={17} />
                </span>
                <small>{label}</small>
                <b>{value}</b>
                <em>{isDemo ? "Demo" : "Live"}</em>
              </Card>
            ))}
          </div>
          <div className="analytics-grid">
            <Chart title="Lead funnel">
              <div className="funnel-list">
                {funnel.map(([label, value], index) => (
                  <div key={label}>
                    <span>
                      <b>{label}</b>
                      <small>{value}</small>
                    </span>
                    <i style={{ width: `${funnelWidths[index]}%` }} />
                  </div>
                ))}
              </div>
            </Chart>
            <Chart title="Leads by source">
              {sources.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sources}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={82}
                      paddingAngle={3}
                    >
                      {["#079455", "#36b37e", "#75d5a6", "#8a9a90"].map((c) => (
                        <Cell key={c} fill={c} />
                      ))}
                    </Pie>
                    <Tooltip {...tooltip} />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState
                  icon={<Users size={22} />}
                  title="No leads yet"
                  body="Lead sources appear once Ava starts capturing leads."
                />
              )}
            </Chart>
            <Chart title="Revenue by service">
              {revenueByService.length ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={revenueByService}>
                    <CartesianGrid vertical={false} stroke="#edf1ef" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => money(Number(v))}
                    />
                    <Tooltip
                      {...tooltip}
                      formatter={(value) => [
                        money(Number(value)),
                        "Estimated revenue",
                      ]}
                    />
                    <Bar
                      dataKey="value"
                      name="Estimated revenue"
                      fill="#079455"
                      radius={[7, 7, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <EmptyState
                  icon={<CircleDollarSign size={22} />}
                  title="No priced bookings yet"
                  body="Revenue appears once booked appointments have service prices."
                />
              )}
            </Chart>
            <Chart title="Sources">
              <div className="source-compare">
                {[
                  ["website_widget", "Website widget", true],
                  ["manual", "Manual", true],
                  ["whatsapp", "WhatsApp", false],
                  ["sms", "SMS", false],
                ].map(([key, label, available]) => {
                  const leadCount = stats.leads.bySource[key as string] ?? 0;
                  const revenueValue =
                    stats.revenue.bySource[key as string] ?? 0;
                  return (
                    <div key={String(key)} className="source-compare-row">
                      <span>
                        <b>{String(label)}</b>
                        <small>
                          {available
                            ? `${leadCount} lead${leadCount === 1 ? "" : "s"} · ${money(revenueValue)} revenue`
                            : "Coming soon"}
                        </small>
                      </span>
                      {available ? (
                        <Badge tone={leadCount > 0 ? "green" : "gray"}>
                          {leadCount > 0 ? "Active" : "No activity"}
                        </Badge>
                      ) : (
                        <Badge tone="gray">Planned</Badge>
                      )}
                    </div>
                  );
                })}
                <div className="source-compare-row">
                  <span>
                    <b>Widget conversion</b>
                    <small>
                      {stats.widget.visitors.toLocaleString()} visitors ·{" "}
                      {stats.widget.chatsStarted.toLocaleString()} chats ·{" "}
                      {chatConversion}% chat → lead
                    </small>
                  </span>
                </div>
              </div>
            </Chart>
          </div>
        </>
      )}
    </div>
  );
}
function Chart({
  title,
  children,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <Card className={`chart-card analytics-chart ${wide ? "wide" : ""}`}>
      <div className="card-heading">
        <h3>{title}</h3>
      </div>
      <div className="chart-area">{children}</div>
    </Card>
  );
}

const settingTabs = [
  ["Profile", Users, "Your name & preferences"],
  ["Workspace", Building2, "Identity, hours & contact"],
  ["Ava AI", Bot, "Personality & rules"],
  ["Team", Users, "Members & roles"],
  ["Notifications", Bell, "Alerts & email"],
  ["Usage & Billing", CircleDollarSign, "Plan & quota"],
  ["Audit Logs", ScrollText, "Activity & event history"],
  ["Security", Shield, "Account protection"],
] as const;
export function SettingsPage() {
  const [tab, setTab] = useState<string>("Profile");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const setGlobalDirty = useAppStore((s) => s.setSettingsDirty);
  useEffect(() => {
    setGlobalDirty(dirty);
    return () => setGlobalDirty(false);
  }, [dirty, setGlobalDirty]);
  useEffect(() => {
    const before = (event: BeforeUnloadEvent) => {
      if (dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", before);
    return () => window.removeEventListener("beforeunload", before);
  }, [dirty]);
  const save = async (form?: HTMLFormElement) => {
    if (saving) return;
    setSaving(true);
    try {
      if (tab === "Ava AI" && form) {
        const data = new FormData(form);
        await saveAvaSettingsAction({
          ai_name: data.get("ai_name"),
          tone: data.get("tone"),
          greeting_message: data.get("greeting_message"),
          response_length: data.get("response_length"),
          emergency_keywords: String(data.get("emergency_keywords") ?? "")
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
        });
      } else if (tab === "Profile" && form) {
        const data = new FormData(form);
        await saveUserProfileAction({
          fullName: data.get("full_name"),
          displayName: data.get("display_name"),
          locale: data.get("profile_locale"),
          timeFormat: data.get("time_format"),
        });
      } else if (tab === "Workspace" && form) {
        const data = new FormData(form);
        await saveBusinessProfileAction({
          name: data.get("workspace_name"),
          description: data.get("workspace_description"),
          industry: data.get("workspace_industry"),
          industryCustomName: data.get("workspace_industry_custom"),
          location: data.get("workspace_location"),
          phone: data.get("workspace_phone"),
          website: data.get("workspace_website"),
          tone: data.get("workspace_tone"),
          countryCode: data.get("workspace_country"),
          currencyCode: data.get("workspace_currency"),
          locale: data.get("workspace_locale"),
          timezone: data.get("workspace_timezone"),
        });
      } else {
        await new Promise((resolve) => window.setTimeout(resolve, 300));
      }
      setDirty(false);
      setGlobalDirty(false);
      notify(`${tab} settings saved`);
    } catch (error) {
      notify(
        error instanceof Error ? error.message : "Unable to save settings",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };
  const switchTab = (next: string) => {
    if (next === tab) return;
    if (dirty && !confirm("Discard unsaved changes?")) return;
    setDirty(false);
    setTab(next);
  };
  return (
    <div className="page settings-page">
      <div className="page-heading">
        <div>
          <h2>Settings</h2>
          <p>Configure your workspace, team, and Ava.</p>
        </div>
        {dirty && <Badge tone="amber">Unsaved changes</Badge>}
      </div>
      <div className="settings-layout">
        <Card className="settings-nav premium-settings-nav">
          {settingTabs.map(([name, Icon, hint]) => (
            <button
              className={tab === name ? "active" : ""}
              onClick={() => switchTab(name)}
              key={name}
              aria-current={tab === name ? "true" : undefined}
            >
              <span className="settings-nav-icon">
                <Icon size={16} />
              </span>
              <span className="settings-nav-copy">
                <b>{name}</b>
                <small>{hint}</small>
              </span>
              <ChevronRight size={14} />
            </button>
          ))}
        </Card>
        <Card className="settings-panel">
          <form
            key={tab}
            onChange={() => setDirty(true)}
            onSubmit={(e) => {
              e.preventDefault();
              void save(e.currentTarget);
            }}
          >
            <SettingsContent tab={tab} markDirty={() => setDirty(true)} />
            {!["Team", "Usage & Billing", "Audit Logs"].includes(tab) && (
              <div className="settings-save-row">
                <Button type="submit" disabled={!dirty || saving}>
                  {saving ? (
                    <Loader2 className="spin" size={15} />
                  ) : (
                    <Save size={15} />
                  )}
                  {saving ? "Saving…" : "Save changes"}
                </Button>
                {dirty && !saving && <small>You have unsaved changes</small>}
              </div>
            )}
          </form>
        </Card>
      </div>
    </div>
  );
}
const AUDIT_EVENT_TYPES = [
  ["", "All events"],
  ["workspace.created", "Workspace created"],
  ["onboarding.step.completed", "Onboarding step completed"],
  ["onboarding.completed", "Onboarding completed"],
  ["business.profile.updated", "Business profile changed"],
  ["service.created", "Service created"],
  ["service.updated", "Service edited"],
  ["service.deleted", "Service deleted"],
  ["knowledge.faq.created", "FAQ created"],
  ["knowledge.faq.updated", "FAQ edited"],
  ["knowledge.faq.deleted", "FAQ deleted"],
  ["knowledge.policy.created", "Policy created"],
  ["knowledge.policy.updated", "Policy edited"],
  ["knowledge.policy.deleted", "Policy deleted"],
  ["knowledge.document.created", "Document created"],
  ["knowledge.document.deleted", "Document deleted"],
  ["availability.updated", "Availability changed"],
  ["widget.settings.updated", "Widget settings changed"],
  ["integration.connected", "Integration connected"],
  ["integration.disconnected", "Integration disconnected"],
  ["customer.created", "Customer created"],
  ["customer.updated", "Customer updated"],
  ["customer.deleted", "Customer deleted"],
  ["lead.updated", "Lead edited"],
  ["lead.qualified", "Lead qualified"],
  ["lead.converted", "Lead converted"],
  ["lead.deleted", "Lead deleted"],
  ["ava.tool.create_appointment", "Ava booked appointment"],
  ["appointment.booked_by_ava", "Appointment created"],
  ["appointment.created", "Appointment created"],
  ["appointment.updated", "Appointment updated"],
  ["appointment.cancelled", "Appointment cancelled"],
  ["revenue.attributed", "Revenue attributed"],
  ["lead.created", "Lead created"],
  ["handoff.requested", "Human takeover"],
  ["handoff.human_takeover", "Human takeover"],
  ["conversation.returned_to_ava", "Conversation returned to Ava"],
  ["conversation.started", "Conversation started"],
  ["ava.test.requested", "Ava test requested"],
  ["ava.response.completed", "Ava response completed"],
  ["ava.error", "Ava error"],
] as const;
const auditLabels = Object.fromEntries(
  AUDIT_EVENT_TYPES.filter(([value]) => value),
) as Record<string, string>;
const auditTone = (action: string) =>
  action.includes("error")
    ? "red"
    : action.includes("handoff")
      ? "amber"
      : action.includes("revenue") ||
          action.includes("booked") ||
          action.includes("appointment")
        ? "green"
        : "gray";
const demoAuditEntries: AuditLogEntry[] = [
  {
    id: "1",
    action: "appointment.booked_by_ava",
    entityType: "appointment",
    actorName: "Ava / system",
    createdAt: new Date().toISOString(),
    summary: "service: AC Repair",
  },
  {
    id: "2",
    action: "lead.created",
    entityType: "lead",
    actorName: "Ava / system",
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    summary: "source: website_widget",
  },
  {
    id: "3",
    action: "handoff.requested",
    entityType: "conversation",
    actorName: "Ava / system",
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    summary: "",
  },
  {
    id: "4",
    action: "ava.error",
    entityType: "conversation",
    actorName: "Ava / system",
    createdAt: new Date(Date.now() - 10800000).toISOString(),
    summary: "error: provider_timeout",
  },
];
function AuditLogViewer() {
  const { payload } = useBackend();
  const isDemo = !payload;
  const [eventType, setEventType] = useState("");
  const [from, setFrom] = useState("");
  const [actor, setActor] = useState("");
  const [page, setPage] = useState(1);
  const filterKey = `${eventType}|${from}|${actor}|${page}`;
  // loaded.key tracks the filter its data belongs to, so loading is derived (no setState in effect).
  const [loaded, setLoaded] = useState<{
    key: string;
    entries: AuditLogEntry[];
    pages: number;
    total: number;
    actors: Array<{ id: string; name: string }>;
    error: string;
  } | null>(
    isDemo
      ? {
          key: "demo",
          entries: demoAuditEntries,
          pages: 1,
          total: demoAuditEntries.length,
          actors: [],
          error: "",
        }
      : null,
  );
  useEffect(() => {
    if (isDemo) return;
    let cancelled = false;
    const key = `${eventType}|${from}|${actor}|${page}`;
    getAuditLogsAction({
      action: eventType || undefined,
      from: from ? new Date(from).toISOString() : undefined,
      actorUserId: actor || undefined,
      page,
      limit: 25,
    })
      .then((result) => {
        if (!cancelled)
          setLoaded({
            key,
            entries: result.entries,
            pages: result.pages,
            total: result.total,
            actors: result.actors,
            error: "",
          });
      })
      .catch((err) => {
        if (!cancelled)
          setLoaded({
            key,
            entries: [],
            pages: 1,
            total: 0,
            actors: [],
            error:
              err instanceof Error ? err.message : "Unable to load audit logs",
          });
      });
    return () => {
      cancelled = true;
    };
  }, [isDemo, eventType, from, actor, page]);
  const ready = isDemo || loaded?.key === filterKey;
  const error = ready ? (loaded?.error ?? "") : "";
  const shown = !ready
    ? null
    : isDemo
      ? demoAuditEntries.filter(
          (entry) => !eventType || entry.action === eventType,
        )
      : (loaded?.entries ?? []);
  return (
    <>
      <SettingsHeading
        title="Audit logs"
        body="Every Ava action, booking, takeover, error, and change — tenant scoped."
      />
      <div className="audit-filters">
        <span className="audit-filter">
          <FilterIcon size={14} />
          <select
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
            aria-label="Event type"
          >
            {AUDIT_EVENT_TYPES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </span>
        {!isDemo && Boolean(loaded?.actors.length) && (
          <span className="audit-filter">
            <select
              value={actor}
              onChange={(event) => {
                setActor(event.target.value);
                setPage(1);
              }}
              aria-label="Actor"
            >
              <option value="">All actors</option>
              {loaded?.actors.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </span>
        )}
        <span className="audit-filter">
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            aria-label="From date"
          />
        </span>
        {isDemo && <Badge tone="amber">Demo data</Badge>}
      </div>
      {error && (
        <div className="notice" role="alert">
          {error}
        </div>
      )}
      {shown === null ? (
        <div className="skeleton-wrap">
          <span className="skeleton" style={{ height: 44 }} />
          <span className="skeleton" style={{ height: 44 }} />
          <span className="skeleton" style={{ height: 44 }} />
        </div>
      ) : shown.length === 0 ? (
        <EmptyState
          icon={<ScrollText size={22} />}
          title="No events found"
          body="Try a different event type or date range."
        />
      ) : (
        <div className="audit-list">
          {shown.map((entry) => (
            <div className="audit-row" key={entry.id}>
              <Badge tone={auditTone(entry.action)}>
                {auditLabels[entry.action] ??
                  entry.action.replace(/[._]/g, " ")}
              </Badge>
              <span className="audit-copy">
                <b>{entry.actorName}</b>
                <small>{entry.entityType.replaceAll("_", " ")}</small>
              </span>
              <time>
                {new Intl.DateTimeFormat(
                  payload?.localization.locale ?? "en-US",
                  {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: payload?.localization.timezone ?? "UTC",
                  },
                ).format(new Date(entry.createdAt))}
              </time>
              {entry.summary && (
                <details className="audit-details">
                  <summary>Details</summary>
                  <p>{entry.summary}</p>
                </details>
              )}
            </div>
          ))}
        </div>
      )}
      {!isDemo && shown !== null && (loaded?.pages ?? 1) > 1 && (
        <div className="audit-pagination">
          <span>{loaded?.total ?? 0} events</span>
          <div>
            <Button
              type="button"
              variant="secondary"
              disabled={page <= 1}
              onClick={() => setPage((value) => value - 1)}
            >
              Previous
            </Button>
            <span>
              Page {page} of {loaded?.pages ?? 1}
            </span>
            <Button
              type="button"
              variant="secondary"
              disabled={page >= (loaded?.pages ?? 1)}
              onClick={() => setPage((value) => value + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
function SettingsContent({
  tab,
  markDirty,
}: {
  tab: string;
  markDirty: () => void;
}) {
  if (tab === "Profile") return <ProfileSettings />;
  if (tab === "Team") return <TeamSettings />;
  if (tab === "Usage & Billing") return <BillingSettings />;
  if (tab === "Audit Logs") return <AuditLogViewer />;
  if (tab === "Security") return <SecuritySettings markDirty={markDirty} />;
  if (tab === "Notifications")
    return (
      <>
        <SettingsHeading
          title="Notifications"
          body="Choose which alerts reach you and your team."
        />
        {(
          [
            [
              "Email notifications",
              "A daily email digest of workspace activity.",
            ],
            ["Conversation alerts", "A new customer conversation starts."],
            ["Lead alerts", "Ava qualifies a new lead."],
            [
              "Appointment alerts",
              "An appointment is booked, changed, or cancelled.",
            ],
            ["Human takeover alerts", "A conversation needs a human response."],
          ] as const
        ).map(([title, body]) => (
          <Toggle key={title} title={title} body={body} markDirty={markDirty} />
        ))}
      </>
    );
  if (tab === "Ava AI") return <AvaSettings markDirty={markDirty} />;
  return <WorkspaceSettings markDirty={markDirty} />;
}
function SecuritySettings({ markDirty }: { markDirty: () => void }) {
  const [open, setOpen] = useState(false),
    [pending, setPending] = useState(false);
  return (
    <>
      <SettingsHeading
        title="Security"
        body="Protect your account and active sessions."
      />
      <Section
        title="Password"
        body="Use a unique password with uppercase, lowercase, and a number."
      >
        <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
          <KeyRound size={15} />
          Change password
        </Button>
      </Section>
      <Toggle
        title="Two-factor authentication"
        body="Add another layer of security to your account."
        markDirty={markDirty}
      />
      <Modal open={open} title="Change password" onClose={() => setOpen(false)}>
        <form
          className="form-grid"
          onSubmit={async (event) => {
            event.preventDefault();
            setPending(true);
            const data = new FormData(event.currentTarget);
            try {
              await changePasswordAction({
                password: data.get("password"),
                confirmPassword: data.get("confirmPassword"),
              });
              notify("Password updated.");
              setOpen(false);
            } catch (error) {
              notify(
                error instanceof Error
                  ? error.message
                  : "Unable to update password",
                "error",
              );
            } finally {
              setPending(false);
            }
          }}
        >
          <Field label="New password">
            <PasswordInput
              name="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
          <Field label="Confirm password">
            <PasswordInput
              name="confirmPassword"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </Field>
          <Button disabled={pending}>
            {pending ? "Updating…" : "Update password"}
          </Button>
        </form>
      </Modal>
    </>
  );
}
function ProfileSettings() {
  const { payload } = useBackend();
  return (
    <>
      <SettingsHeading
        title="Your profile"
        body="Keep your identity consistent across the dashboard, team, notifications, and audit history."
      />
      <div className="settings-form">
        <AvatarUpload />
        <div className="form-row">
          <Field label="Full name">
            <input
              name="full_name"
              defaultValue={payload?.userName ?? ""}
              autoComplete="name"
              required
            />
          </Field>
          <Field label="Display name">
            <input
              name="display_name"
              defaultValue={payload?.userName ?? ""}
              autoComplete="nickname"
            />
          </Field>
        </div>
        <div className="form-row">
          <Field label="Locale">
            <input
              name="profile_locale"
              defaultValue={payload?.localization.locale ?? "en-US"}
              placeholder="en-PK"
            />
          </Field>
          <Field label="Time format">
            <select
              name="time_format"
              defaultValue={payload?.localization.timeFormat ?? "12h"}
            >
              <option value="12h">12-hour</option>
              <option value="24h">24-hour</option>
            </select>
          </Field>
        </div>
      </div>
    </>
  );
}
function WorkspaceSettings({ markDirty }: { markDirty: () => void }) {
  const { payload } = useBackend();
  const profile = payload?.training.profile;
  const [industry, setIndustry] = useState(profile?.industry ?? "other"),
    [customIndustry, setCustomIndustry] = useState(
      profile?.industryCustomName ?? "",
    ),
    [timezone, setTimezone] = useState(profile?.timezone ?? "UTC"),
    [locale, setLocale] = useState(profile?.locale ?? "en-US"),
    [currency, setCurrency] = useState(profile?.currencyCode ?? "USD");
  const hasFutureBookings = Boolean(
    payload?.appointments.some(
      (appointment) =>
        appointment.status !== "Cancelled" &&
        appointment.date >= new Date().toISOString().slice(0, 10),
    ),
  );
  return (
    <>
      <SettingsHeading
        title="Workspace"
        body="Your business identity, hours, and contact details."
      />
      <div className="settings-form">
        <OrganizationLogoUpload />
        <input type="hidden" name="workspace_industry" value={industry} />
        <input
          type="hidden"
          name="workspace_industry_custom"
          value={customIndustry}
        />
        <Field label="Business name">
          <input name="workspace_name" defaultValue={profile?.name ?? ""} />
        </Field>
        <Field label="Business description">
          <textarea
            name="workspace_description"
            rows={3}
            defaultValue={profile?.description ?? ""}
          />
        </Field>
        <div className="form-row">
          <Field label="Industry">
            <IndustryPicker
              value={industry}
              customValue={customIndustry}
              onChange={(value, custom) => {
                setIndustry(value);
                setCustomIndustry(custom);
                markDirty();
              }}
            />
          </Field>
          <Field label="Time zone">
            <select
              name="workspace_timezone"
              value={timezone}
              onChange={(event) => {
                if (
                  hasFutureBookings &&
                  !window.confirm(
                    "Changing the timezone affects how future bookings are displayed. Existing appointment instants will not move. Continue?",
                  )
                )
                  return;
                setTimezone(event.target.value);
                markDirty();
              }}
            >
              {timezoneOptions().map((timezone) => (
                <option key={timezone}>{timezone}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="form-row">
          <Field label="Country">
            <select
              name="workspace_country"
              defaultValue={profile?.countryCode ?? "US"}
            >
              {countryOptions(profile?.locale).map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  suppressHydrationWarning
                >
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Currency">
            <select
              name="workspace_currency"
              value={currency}
              onChange={(event) => {
                setCurrency(event.target.value);
                markDirty();
              }}
            >
              {currencyOptions(profile?.locale).map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  suppressHydrationWarning
                >
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="form-row">
          <Field label="Locale">
            <input
              name="workspace_locale"
              value={locale}
              onChange={(event) => {
                setLocale(event.target.value);
                markDirty();
              }}
              placeholder="en-PK"
            />
          </Field>
          <Field label="Business tone">
            <select
              name="workspace_tone"
              defaultValue={profile?.tone ?? "professional"}
            >
              <option value="friendly">Friendly</option>
              <option value="professional">Professional</option>
              <option value="casual">Casual</option>
            </select>
          </Field>
        </div>
        <div className="localization-preview" role="status">
          <small>Formatting preview</small>
          <b>{formatCurrency(1234.56, currency, locale)}</b>
          <span>
            {new Intl.DateTimeFormat(locale, {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: timezone,
            }).format(new Date())}
          </span>
        </div>
        <h4 className="settings-subheading">Contact information</h4>
        <div className="form-row">
          <Field label="Phone">
            <input
              name="workspace_phone"
              type="tel"
              autoComplete="tel"
              defaultValue={profile?.phone ?? ""}
            />
          </Field>
        </div>
        <Field label="Location / service area">
          <input
            name="workspace_location"
            defaultValue={profile?.location ?? ""}
          />
        </Field>
        <div className="form-row">
          <Field label="Website">
            <input
              name="workspace_website"
              type="url"
              defaultValue={profile?.website ?? ""}
            />
          </Field>
        </div>
      </div>
    </>
  );
}
const weekDefaults = [
  { day: "Monday", open: true, from: "08:00", to: "18:00" },
  { day: "Tuesday", open: true, from: "08:00", to: "18:00" },
  { day: "Wednesday", open: true, from: "08:00", to: "18:00" },
  { day: "Thursday", open: true, from: "08:00", to: "18:00" },
  { day: "Friday", open: true, from: "08:00", to: "18:00" },
  { day: "Saturday", open: true, from: "09:00", to: "15:00" },
  { day: "Sunday", open: false, from: "09:00", to: "15:00" },
];
// Retained for existing settings-layout compatibility; availability is managed in Train Ava.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function BusinessHours({ markDirty }: { markDirty: () => void }) {
  const [rows, setRows] = useState(weekDefaults);
  const update = (
    index: number,
    patch: Partial<(typeof weekDefaults)[number]>,
  ) => {
    setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
    markDirty();
  };
  return (
    <section className="hours-card">
      <div className="hours-head">
        <b>Business hours</b>
        <small>Ava only offers appointments inside these hours.</small>
      </div>
      {rows.map((row, index) => (
        <div className={`hours-row ${row.open ? "" : "closed"}`} key={row.day}>
          <label className="switch-line">
            <input
              type="checkbox"
              checked={row.open}
              onChange={(e) => update(index, { open: e.target.checked })}
            />
            <span />
            <b>{row.day}</b>
          </label>
          {row.open ? (
            <span className="hours-times">
              <input
                type="time"
                value={row.from}
                onChange={(e) => update(index, { from: e.target.value })}
                aria-label={`${row.day} opening time`}
              />
              <i>–</i>
              <input
                type="time"
                value={row.to}
                onChange={(e) => update(index, { to: e.target.value })}
                aria-label={`${row.day} closing time`}
              />
            </span>
          ) : (
            <em>Closed</em>
          )}
        </div>
      ))}
    </section>
  );
}
const personalities = [
  [
    "Friendly",
    Smile,
    "Warm and personable. Uses the customer’s name and reassures them.",
  ],
  [
    "Professional",
    Briefcase,
    "Polished and precise. Best for premium or B2B services.",
  ],
  [
    "Casual",
    Coffee,
    "Relaxed and conversational, like texting a helpful neighbor.",
  ],
] as const;
const responseStyles = {
  Short: "Quick, to-the-point answers. Best for busy channels like SMS.",
  Balanced: "A helpful middle ground — clear answers with just enough detail.",
  Detailed: "Thorough explanations with next steps. Best for complex services.",
} as const;
const avaPersonalities = {
  Friendly: "friendly",
  Professional: "professional",
  Casual: "casual",
} as const;
const avaResponseStyles = {
  Short: "short",
  Balanced: "balanced",
  Detailed: "detailed",
} as const;
function AvaSettings({ markDirty }: { markDirty: () => void }) {
  const { payload } = useBackend();
  const saved = payload?.avaSettings;
  const initialPersonality = (
    saved?.tone
      ? Object.entries(avaPersonalities).find(
          ([, value]) => value === saved.tone,
        )?.[0]
      : undefined
  ) as keyof typeof avaPersonalities | undefined;
  const initialStyle = (
    saved?.responseLength
      ? Object.entries(avaResponseStyles).find(
          ([, value]) => value === saved.responseLength,
        )?.[0]
      : undefined
  ) as keyof typeof responseStyles | undefined;
  const [personality, setPersonality] = useState<keyof typeof avaPersonalities>(
    initialPersonality ?? "Friendly",
  );
  const [style, setStyle] = useState<keyof typeof responseStyles>(
    initialStyle ?? "Balanced",
  );
  const [collect, setCollect] = useState<string[]>([
    "Full name",
    "Phone number",
    "Service address",
  ]);
  const configuration = createAvaConfiguration({
    personality: avaPersonalities[personality],
    responseStyle: avaResponseStyles[style],
    informationToCollect: collect,
  });
  const toggleCollect = (item: string) => {
    setCollect((value) =>
      value.includes(item) ? value.filter((x) => x !== item) : [...value, item],
    );
    markDirty();
  };
  return (
    <>
      <SettingsHeading
        title="Ava configuration"
        body="Shape how Ava represents your business."
        action={
          <Badge tone="gray">
            {configuration.personality} · {configuration.responseStyle}
          </Badge>
        }
      />
      <div className="settings-form">
        <input
          type="hidden"
          name="tone"
          value={avaPersonalities[personality]}
        />
        <input
          type="hidden"
          name="response_length"
          value={avaResponseStyles[style]}
        />
        <div className="form-row">
          <Field label="AI name">
            <input name="ai_name" defaultValue={saved?.aiName ?? "Ava"} />
          </Field>
          <Field label="Emergency keywords">
            <input
              name="emergency_keywords"
              defaultValue={
                saved?.emergencyKeywords.join(", ") ??
                "gas leak, fire, sparking, carbon monoxide"
              }
            />
          </Field>
        </div>
        <Field label="Greeting message">
          <textarea
            name="greeting_message"
            rows={3}
            defaultValue={
              saved?.greetingMessage ??
              "Hi! I’m Ava, Avyrova’s AI receptionist. How can I help today?"
            }
          />
        </Field>
        <OptionBlock title="Personality" body="How Ava sounds in conversation.">
          <div
            className="option-grid"
            role="radiogroup"
            aria-label="Personality"
          >
            {personalities.map(([name, Icon, copy]) => (
              <button
                type="button"
                role="radio"
                aria-checked={personality === name}
                className={`option-card ${personality === name ? "selected" : ""}`}
                key={name}
                onClick={() => {
                  setPersonality(name);
                  markDirty();
                }}
              >
                <span className="option-icon">
                  <Icon size={17} />
                </span>
                <b>{name}</b>
                <small>{copy}</small>
                {personality === name && (
                  <i className="option-check">
                    <Check size={12} />
                  </i>
                )}
              </button>
            ))}
          </div>
        </OptionBlock>
        <OptionBlock
          title="Response style"
          body="How much detail Ava includes."
        >
          <div
            className="segmented"
            role="radiogroup"
            aria-label="Response style"
          >
            {(
              Object.keys(responseStyles) as Array<keyof typeof responseStyles>
            ).map((name) => (
              <button
                type="button"
                role="radio"
                aria-checked={style === name}
                className={style === name ? "selected" : ""}
                key={name}
                onClick={() => {
                  setStyle(name);
                  markDirty();
                }}
              >
                {name}
              </button>
            ))}
          </div>
          <p className="segment-hint">{responseStyles[style]}</p>
        </OptionBlock>
        <OptionBlock
          title="Information to collect"
          body="Details Ava gathers before booking an appointment."
        >
          <div className="chip-row">
            {[
              "Full name",
              "Phone number",
              "Email address",
              "Service address",
              "Preferred time",
              "Budget range",
            ].map((item) => (
              <button
                type="button"
                className={`choice-chip ${collect.includes(item) ? "selected" : ""}`}
                key={item}
                aria-pressed={collect.includes(item)}
                onClick={() => toggleCollect(item)}
              >
                {collect.includes(item) && <Check size={12} />}
                {item}
              </button>
            ))}
          </div>
        </OptionBlock>
        <OptionBlock
          title="Escalation rules"
          body="When Ava should hand the conversation to your team."
        >
          {[
            "Customer asks for a human",
            "Customer sounds frustrated",
            "Emergency keywords detected",
            "Estimated value above the configured escalation threshold",
          ].map((x) => (
            <Toggle
              key={x}
              title={x}
              body="Ava alerts your team and pauses automatic replies."
              markDirty={markDirty}
            />
          ))}
          <Field label="Escalation notes for the team">
            <textarea
              rows={2}
              defaultValue="Include the customer’s callback number and a one-line summary."
            />
          </Field>
        </OptionBlock>
      </div>
    </>
  );
}
function OptionBlock({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <section className="option-block">
      <b>{title}</b>
      <small>{body}</small>
      {children}
    </section>
  );
}
function SettingsHeading({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="settings-heading">
      <div>
        <h3>{title}</h3>
        <p>{body}</p>
      </div>
      {action}
    </div>
  );
}
function Toggle({
  title,
  body,
  markDirty,
}: {
  title: string;
  body: string;
  markDirty: () => void;
}) {
  const [on, setOn] = useState(true);
  return (
    <label className="setting-toggle">
      <span>
        <b>{title}</b>
        <small>{body}</small>
      </span>
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          setOn(e.target.checked);
          markDirty();
        }}
      />
      <i />
    </label>
  );
}
function Section({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <div className="settings-section">
      <span>
        <b>{title}</b>
        <small>{body}</small>
      </span>
      {children}
    </div>
  );
}
