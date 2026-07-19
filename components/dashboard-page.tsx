"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  Bot,
  CalendarCheck,
  CircleDollarSign,
  MessageSquare,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { chartData } from "@/data/mock";
import { ONBOARDING_STEPS, onboardingProgress } from "@/lib/onboarding";
import { useAppStore } from "@/store/app-store";
import { useBackend } from "@/components/backend-provider";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { AddLeadModal } from "@/components/forms";
import type { Lead } from "@/types";
import { formatCurrency } from "@/lib/localization";

const HONORIFICS = new Set([
  "dr",
  "mr",
  "mrs",
  "ms",
  "miss",
  "prof",
  "professor",
]);

export function displayFirstName(fullName?: string | null) {
  const parts = fullName?.trim().split(/\s+/).filter(Boolean) ?? [];
  if (!parts.length) return "there";
  const first = parts[0].replace(/\.$/, "").toLowerCase();
  return HONORIFICS.has(first) && parts[1] ? parts[1] : parts[0];
}

const statusTone = (status: string) =>
  status === "Confirmed" || status === "Converted" || status === "Qualified"
    ? "green"
    : status === "Pending" || status === "Contacted"
      ? "amber"
      : status === "Cancelled" || status === "Lost"
        ? "red"
        : "blue";
/** Safely reads revenue.by_ava from the persisted analytics payload; null when unavailable. */
function avaRevenueFromPayload(
  revenue: Record<string, unknown> | null | undefined,
): number | null {
  if (!revenue || typeof revenue !== "object") return null;
  const section = (revenue as Record<string, unknown>).revenue;
  if (!section || typeof section !== "object" || Array.isArray(section))
    return null;
  const value = Number((section as Record<string, unknown>).by_ava);
  return Number.isFinite(value) ? value : null;
}
export function DashboardPage() {
  // Onboarding status contract: onboarding?.completedAt ? `Ava is active
  const router = useRouter();
  const { payload } = useBackend();
  const conversations = useAppStore((s) => s.conversations);
  const leads = useAppStore((s) => s.leads);
  const appointments = useAppStore((s) => s.appointments);
  const selectConversation = useAppStore((s) => s.selectConversation);
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [leadOpen, setLeadOpen] = useState(false);
  const [range, setRange] = useState("7");
  useEffect(() => {
    const action = (event: Event) => {
      if ((event as CustomEvent).detail === "/dashboard") setLeadOpen(true);
    };
    window.addEventListener("page-action", action);
    return () => window.removeEventListener("page-action", action);
  }, []);
  const isDemo = !payload;
  const visibleChart = useMemo(() => (isDemo ? chartData : []), [isDemo]);

  // KPI intelligence (presentation-only derivations from existing store data)
  const aiHandled = conversations.filter((c) => c.aiActive).length;
  const aiResolution = conversations.length
    ? Math.round((aiHandled / conversations.length) * 100)
    : 0;
  const newLeads = leads.filter((l) => l.status === "New").length;
  const converted = leads.filter((l) => l.status === "Converted");
  const conversionRate = leads.length
    ? Math.round((converted.length / leads.length) * 100)
    : 0;
  const pipelineValue = leads
    .filter((l) => l.status !== "Converted" && l.status !== "Lost")
    .reduce((sum, l) => sum + l.value, 0);
  const closedValue = converted.reduce((sum, l) => sum + l.value, 0);
  const bookedToday = appointments.filter(
    (a) => a.date === "2026-07-16",
  ).length;
  const upcoming = appointments.filter(
    (a) => a.status === "Confirmed" || a.status === "Pending",
  ).length;
  const completedAppointments = appointments.filter(
    (a) => a.status === "Completed",
  ).length;
  const completionRate = appointments.length
    ? Math.round((completedAppointments / appointments.length) * 100)
    : 0;
  const attention = conversations.filter((c) => c.unread > 0).length;
  // Business Growth: Ava-attributed revenue comes from persisted analytics (real, never invented); the rest derive from live store data.
  const avaRevenue = avaRevenueFromPayload(payload?.revenue);
  const money = (value: number) =>
    formatCurrency(
      value,
      payload?.localization.currencyCode ?? "USD",
      payload?.localization.locale ?? "en-US",
    );
  const growth = [
    {
      key: "leads",
      label: "New leads",
      value: newLeads.toLocaleString(),
      hint: "captured this week",
      icon: UserPlus,
      onClick: () => router.push("/leads"),
    },
    {
      key: "appointments",
      label: "Upcoming appointments",
      value: upcoming.toLocaleString(),
      hint: "confirmed & pending",
      icon: CalendarCheck,
      onClick: () => router.push("/appointments"),
    },
    {
      key: "revenue",
      label: "Ava generated revenue",
      value: avaRevenue === null ? "—" : money(Math.round(avaRevenue)),
      hint:
        avaRevenue === null
          ? "estimate unavailable"
          : "estimated, last 30 days",
      icon: CircleDollarSign,
      onClick: () => router.push("/analytics"),
    },
    {
      key: "attention",
      label: "Needs attention",
      value: attention.toLocaleString(),
      hint: attention ? "conversations waiting" : "all caught up",
      icon: MessageSquare,
      onClick: () => router.push("/conversations"),
    },
  ] as const;

  const metrics = [
    {
      label: "Conversations",
      note: "this week",
      value: conversations.length.toLocaleString(),
      change: null,
      icon: MessageSquare,
      stats: [
        ["AI resolution", `${aiResolution}%`],
        ["Human takeover", `${100 - aiResolution}%`],
      ],
    },
    {
      label: "Lead capture",
      note: "new this week",
      value: newLeads.toLocaleString(),
      change: null,
      icon: UserPlus,
      stats: [
        ["Conversion rate", `${conversionRate}%`],
        ["Estimated value", money(pipelineValue)],
      ],
    },
    {
      label: "Appointments",
      note: "booked today",
      value: bookedToday.toLocaleString(),
      change: null,
      icon: CalendarCheck,
      stats: [
        ["Upcoming", upcoming.toLocaleString()],
        ["Completion rate", `${completionRate}%`],
      ],
    },
    {
      label: "Pipeline value",
      note: "estimated open pipeline",
      value: money(pipelineValue),
      change: null,
      icon: CircleDollarSign,
      stats: [
        ["Closed value", money(closedValue)],
        [
          "Open opportunities",
          leads
            .filter((l) => l.status !== "Converted" && l.status !== "Lost")
            .length.toLocaleString(),
        ],
      ],
    },
  ] as const;

  // Lead analytics: fixed source order plus conversion funnel
  const sourceCounts = leads.reduce<Record<string, number>>(
    (result, lead) => ({
      ...result,
      [lead.source]: (result[lead.source] ?? 0) + 1,
    }),
    {},
  );
  const sources = ["Website", "WhatsApp", "Phone", "Manual"].map(
    (name) => [name, sourceCounts[name] ?? 0] as const,
  );
  const sourceMax = Math.max(
    1,
    ...sources.map(([, count]) => count),
    ...Object.values(sourceCounts),
  );
  const isBooked = (lead: Lead) =>
    appointments.some(
      (a) => a.customerId === lead.customerId && a.status !== "Cancelled",
    );
  const booked = leads.filter(isBooked).length;
  const funnel = [
    ["Captured", leads.length],
    [
      "Qualified",
      leads.filter(
        (l) => ["Qualified", "Converted"].includes(l.status) || isBooked(l),
      ).length,
    ],
    ["Booked", booked],
    ["Converted", converted.length],
  ] as const;
  const funnelMax = Math.max(1, ...funnel.map(([, count]) => count));

  const activity = [
    ...leads.slice(0, 2).map((lead) => ({
      key: `lead-${lead.id}`,
      name: lead.name,
      action: "New lead captured",
      detail: `Asked about ${lead.service.toLowerCase()}`,
      time: lead.activity,
      ai: true,
      onClick: () => setSelectedLead(lead),
    })),
    ...appointments.slice(0, 1).map((a) => ({
      key: `appointment-${a.id}`,
      name: a.customer,
      action: `Appointment ${a.status.toLowerCase()}`,
      detail: `${a.service} · ${a.time}`,
      time: a.time,
      ai: true,
      onClick: () => router.push(`/appointments?selected=${a.id}`),
    })),
    ...conversations.slice(0, 2).map((c) => ({
      key: `conversation-${c.id}`,
      name: c.name,
      action: `${c.name} sent a message`,
      detail: c.preview,
      time: c.time,
      ai: c.aiActive,
      onClick: () => router.push(`/conversations?selected=${c.id}`),
    })),
  ];

  const hour = Number(
    new Intl.DateTimeFormat("en", {
      hour: "numeric",
      hourCycle: "h23",
      timeZone: payload?.localization.timezone ?? "UTC",
    }).format(new Date()),
  );
  const greeting = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  const firstName = displayFirstName(payload?.userName);
  // First-time onboarding: show setup progress until every required wizard step is complete.
  const onboarding = payload?.onboarding;
  const setupIncomplete = Boolean(onboarding && !onboarding.completedAt);
  const setupProgress = onboarding ? onboardingProgress(onboarding) : 0;
  return (
    <div className="page dashboard-page">
      <PageHeader
        eyebrow="Command center"
        title={`Good ${greeting}, ${firstName}`}
        description="Here’s what’s happening with your business today."
        aside={
          <div className="ai-live">
            <span />
            <Bot size={16} />{" "}
            {onboarding?.completedAt
              ? `Ava is active · ${aiHandled} conversations handled today`
              : `Ava handled ${aiHandled} conversations today`}
          </div>
        }
      />
      {setupIncomplete && (
        <Card className="onboarding-progress-card">
          <div className="onboarding-progress-copy">
            <span className="onboarding-progress-icon">
              <Sparkles size={19} />
            </span>
            <div>
              <h3>Welcome to Avyrova 👋</h3>
              <p>
                Let’s get Ava ready for your business. Complete Ava setup to
                start answering customers automatically.
              </p>
            </div>
          </div>
          <div className="onboarding-progress-meter">
            <div
              className="wizard-progress-track"
              role="progressbar"
              aria-valuenow={setupProgress}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Ava setup progress"
            >
              {ONBOARDING_STEPS.map((step) => (
                <i
                  key={step}
                  className={
                    onboarding!.completedSteps.includes(step) ? "filled" : ""
                  }
                />
              ))}
            </div>
            <small>{setupProgress}% complete</small>
            <Button onClick={() => router.push("/onboarding")}>
              Complete Ava setup <ArrowUpRight size={15} />
            </Button>
          </div>
        </Card>
      )}
      <section className="growth-section" aria-label="Business growth">
        <div className="growth-heading">
          <h3>Business growth</h3>
          <button
            className="text-button"
            onClick={() => router.push("/analytics")}
          >
            View analytics
          </button>
        </div>
        <div className="growth-strip">
          {growth.map(({ key, label, value, hint, icon: Icon, onClick }) => (
            <button key={key} className="growth-tile" onClick={onClick}>
              <span className="growth-icon">
                <Icon size={18} />
              </span>
              <span className="growth-copy">
                <small>{label}</small>
                <b>{value}</b>
                <em>{hint}</em>
              </span>
            </button>
          ))}
        </div>
      </section>
      <div className="metric-grid">
        {metrics.map(({ label, note, value, change, icon: Icon, stats }) => (
          <Card key={label} className="metric-card">
            <div className="metric-top">
              <span className="metric-icon">
                <Icon size={19} />
              </span>
              {change ? (
                <Badge>
                  <ArrowUpRight size={12} /> {change}
                </Badge>
              ) : (
                <small className="comparison-unavailable">
                  No comparison data
                </small>
              )}
            </div>
            <strong>{value}</strong>
            <div className="metric-label">
              {label}
              <small>{note}</small>
            </div>
            <dl className="metric-substats">
              {stats.map(([stat, statValue]) => (
                <div key={stat}>
                  <dt>{stat}</dt>
                  <dd>{statValue}</dd>
                </div>
              ))}
            </dl>
          </Card>
        ))}
      </div>
      <div className="dashboard-grid">
        <Card className="chart-card chart-large">
          <div className="card-heading">
            <div>
              <h3>Conversations overview</h3>
              <p>Ava and human-handled conversations</p>
            </div>
            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              aria-label="Chart date range"
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="quarter">This quarter</option>
            </select>
          </div>
          <div className="chart-area">
            {visibleChart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={visibleChart}
                  margin={{ left: 0, right: 8, top: 12 }}
                >
                  <defs>
                    <linearGradient id="aiFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#079455" stopOpacity=".16" />
                      <stop offset="1" stopColor="#079455" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="#eef1ef" vertical={false} />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#66736d", fontSize: 12 }}
                    dy={6}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#7b8781", fontSize: 12 }}
                    width={34}
                  />
                  <Tooltip
                    cursor={{ stroke: "#cfe0d7", strokeDasharray: "4 4" }}
                    contentStyle={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: 12,
                      boxShadow: "var(--shadow-floating)",
                      padding: "10px 14px",
                      fontSize: 13,
                      color: "var(--text-primary)",
                    }}
                    labelStyle={{
                      fontWeight: 600,
                      marginBottom: 6,
                      color: "var(--text-primary)",
                    }}
                    itemStyle={{ padding: "1px 0" }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ paddingBottom: 14, fontSize: 12 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="all"
                    name="All conversations"
                    stroke="#05603a"
                    strokeWidth={2.4}
                    fill="url(#aiFill)"
                  />
                  <Line
                    type="monotone"
                    dataKey="ai"
                    name="Ava handled"
                    stroke="#2fbd7b"
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="human"
                    name="Human handled"
                    stroke="#98a29d"
                    strokeWidth={2}
                    dot={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState
                icon={<MessageSquare size={22} />}
                title="No conversation data yet"
                body="Once Ava starts handling conversations, volume trends appear here."
              />
            )}
          </div>
        </Card>
        <Card className="live-panel">
          <div className="card-heading">
            <div>
              <h3>Live conversations</h3>
              <p>
                {attention
                  ? `${attention} need your attention`
                  : "All caught up"}
              </p>
            </div>
            <button
              className="text-button"
              onClick={() => router.push("/conversations")}
            >
              View all
            </button>
          </div>
          <div className="conversation-list compact">
            {conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  selectConversation(c.id);
                  router.push(`/conversations?selected=${c.id}`);
                }}
              >
                <span className="avatar-wrap">
                  <Avatar name={c.name} />
                  {c.online && <i />}
                </span>
                <span className="conversation-copy">
                  <b>{c.name}</b>
                  <small>{c.preview}</small>
                </span>
                <span className="conversation-meta">
                  <time>{c.time}</time>
                  <em className={`channel channel-${c.channel.toLowerCase()}`}>
                    {c.channel[0]}
                  </em>
                  {c.unread > 0 && (
                    <i
                      className="unread-count"
                      aria-label={`${c.unread} unread`}
                    >
                      {c.unread}
                    </i>
                  )}
                </span>
              </button>
            ))}
          </div>
        </Card>
      </div>
      <div className="dashboard-bottom">
        <Card className="activity-card">
          <div className="card-heading">
            <div>
              <h3>Recent activity</h3>
              <p>Customer, lead, and Ava updates</p>
            </div>
            <button
              className="text-button"
              onClick={() => router.push("/conversations")}
            >
              View all
            </button>
          </div>
          {activity.length ? (
            <div className="activity-feed activity-timeline">
              {activity.map((item) => (
                <button key={item.key} onClick={item.onClick}>
                  <span className="activity-avatar">
                    <Avatar name={item.name} small />
                  </span>
                  <span>
                    <b>{item.action}</b>
                    <small>{item.detail}</small>
                  </span>
                  <span className="activity-meta">
                    <Badge tone={item.ai ? "green" : "gray"}>
                      {item.ai ? (
                        <>
                          <Bot size={10} /> Ava
                        </>
                      ) : (
                        "Human"
                      )}
                    </Badge>
                    <time>{item.time}</time>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<MessageSquare size={22} />}
              title="No activity yet"
              body="Customer conversations, leads, and bookings will appear here."
              action={
                <Button
                  variant="secondary"
                  onClick={() => router.push("/conversations")}
                >
                  Open conversations
                </Button>
              }
            />
          )}
        </Card>
        <Card>
          <div className="card-heading">
            <div>
              <h3>Upcoming appointments</h3>
              <p>Your next scheduled jobs</p>
            </div>
            <button
              className="text-button"
              onClick={() => router.push("/appointments")}
            >
              View all
            </button>
          </div>
          <div className="appointment-list">
            {appointments.slice(0, 3).map((a) => (
              <button
                key={a.id}
                onClick={() => router.push(`/appointments?selected=${a.id}`)}
              >
                <span className="date-tile">
                  <b>{a.date.slice(-2)}</b>
                  <small>JUL</small>
                </span>
                <span>
                  <b>{a.customer}</b>
                  <small>
                    {a.service} · {a.time}
                  </small>
                </span>
                <Badge tone={statusTone(a.status)}>{a.status}</Badge>
              </button>
            ))}
            {!appointments.length && (
              <EmptyState
                icon={<CalendarCheck size={22} />}
                title="No appointments"
                body="Bookings created by Ava will show up here."
                action={
                  <Button
                    variant="secondary"
                    onClick={() => router.push("/appointments")}
                  >
                    Open calendar
                  </Button>
                }
              />
            )}
          </div>
        </Card>
        <Card className="performance-card">
          <div className="card-heading">
            <div>
              <h3>Ava performance</h3>
              <p>This week</p>
            </div>
            <Badge tone="green">
              <Sparkles size={11} /> Operational
            </Badge>
          </div>
          <div className="performance-body">
            <div className="donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={
                      conversations.length
                        ? [{ v: aiResolution }, { v: 100 - aiResolution }]
                        : [{ v: 100 }]
                    }
                    dataKey="v"
                    innerRadius={46}
                    outerRadius={58}
                    startAngle={90}
                    endAngle={-270}
                    stroke="none"
                    cornerRadius={6}
                  >
                    <Cell fill={conversations.length ? "#079455" : "#d8dfdb"} />
                    {conversations.length && (
                      <Cell fill="#8a9a90" fillOpacity={0.28} />
                    )}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <span>
                <b>{conversations.length ? `${aiResolution}%` : "—"}</b>
                <small>
                  {conversations.length ? "AI resolved" : "No data"}
                </small>
              </span>
            </div>
            <dl className="ava-stats">
              <div>
                <dt>Conversations handled</dt>
                <dd>{aiHandled}</dd>
              </div>
              <div>
                <dt>Resolution rate</dt>
                <dd>{conversations.length ? `${aiResolution}%` : "—"}</dd>
              </div>
              <div>
                <dt>Avg response time</dt>
                <dd>
                  — <small>No response data</small>
                </dd>
              </div>
              <div>
                <dt>Customer satisfaction</dt>
                <dd>
                  — <small>No rating data</small>
                </dd>
              </div>
            </dl>
          </div>
          <Button variant="secondary" onClick={() => router.push("/analytics")}>
            View full analytics
          </Button>
        </Card>
        <Card className="lead-analytics-card">
          <div className="card-heading">
            <div>
              <h3>Lead analytics</h3>
              <p>Sources and conversion funnel</p>
            </div>
            <button
              className="text-button"
              onClick={() => router.push("/leads")}
            >
              View leads
            </button>
          </div>
          <div className="source-breakdown">
            <div className="source-title">
              <span>Leads by source</span>
            </div>
            {sources.map(([source, count]) => (
              <div className="source-row" key={source}>
                <span>{source}</span>
                <i>
                  <b style={{ width: `${(count / sourceMax) * 100}%` }} />
                </i>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
          <div className="conversion-funnel">
            <div className="source-title">
              <span>Conversion funnel</span>
            </div>
            {funnel.map(([stage, count]) => (
              <div className="funnel-step" key={stage}>
                <span>{stage}</span>
                <i>
                  <b
                    style={{
                      width: `${count === 0 ? 0 : (count / funnelMax) * 100}%`,
                    }}
                  />
                </i>
                <strong>{count}</strong>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <Drawer
        open={Boolean(selectedLead)}
        title={selectedLead?.name ?? "Lead details"}
        onClose={() => setSelectedLead(null)}
      >
        {selectedLead && (
          <div className="drawer-content">
            <div className="profile-hero">
              <Avatar name={selectedLead.name} />
              <div>
                <h3>{selectedLead.name}</h3>
                <p>{selectedLead.service}</p>
              </div>
              <Badge tone={statusTone(selectedLead.status)}>
                {selectedLead.status}
              </Badge>
            </div>
            <dl className="detail-list">
              <div>
                <dt>Email</dt>
                <dd>{selectedLead.email}</dd>
              </div>
              <div>
                <dt>Phone</dt>
                <dd>{selectedLead.phone}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{selectedLead.location}</dd>
              </div>
              <div>
                <dt>Estimated job value</dt>
                <dd>{money(selectedLead.value)}</dd>
              </div>
              <div>
                <dt>Assigned to</dt>
                <dd>{selectedLead.assignee}</dd>
              </div>
            </dl>
            <Button
              onClick={() =>
                router.push(
                  `/conversations?selected=${conversations.find((c) => c.customerId === selectedLead.customerId)?.id ?? ""}`,
                )
              }
            >
              Open conversation
            </Button>
          </div>
        )}
      </Drawer>
      <AddLeadModal open={leadOpen} onClose={() => setLeadOpen(false)} />
    </div>
  );
}
