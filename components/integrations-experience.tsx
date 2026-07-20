"use client";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Database,
  Globe,
  Instagram,
  Loader2,
  LockKeyhole,
  Mail,
  MessageCircle,
  MessageSquare,
  Plug,
  RefreshCw,
  ScrollText,
  Search,
  Settings2,
  Sparkles,
  Webhook,
} from "lucide-react";
import { Badge, Button, EmptyState, Field, Modal } from "@/components/ui";
import { useBackend } from "@/components/backend-provider";
import {
  connectWhatsAppAction,
  disconnectWhatsAppAction,
  sendWhatsAppTestMessageAction,
  validateWhatsAppConnectionAction,
} from "@/actions/whatsapp-integration";
import { maskPhoneNumber } from "@/integrations/whatsapp/phone-display";
import { WhatsAppTemplatesPanel } from "@/components/whatsapp-templates-panel";
import type { WorkspacePayload } from "@/lib/backend/load-workspace";

const notify = (
  message: string,
  tone: "success" | "error" | "warning" | "info" = "success",
) =>
  window.dispatchEvent(new CustomEvent("toast", { detail: { message, tone } }));

type Status =
  | "Connected"
  | "Connecting"
  | "Not configured"
  | "Development only"
  | "Error"
  | "Coming soon";
type Category = "Communication" | "Scheduling" | "CRM";
type TabName = "Overview" | "Configuration" | "Activity" | "Logs";

interface IntegrationDef {
  id: string;
  name: string;
  icon: LucideIcon;
  category: Category;
  description: string;
  features: string[];
  facts: Array<[string, string]>;
  activity: Array<{ text: string; time: string }>;
  logs: string[];
}
interface IntegrationState {
  status: Status;
  lastSynced?: string;
}
type WhatsAppConnection = WorkspacePayload["whatsappIntegration"];

const catalog: IntegrationDef[] = [
  {
    id: "whatsapp",
    name: "WhatsApp Business",
    icon: MessageCircle,
    category: "Communication",
    description:
      "Connect your business WhatsApp number and let Ava respond automatically.",
    features: [
      "Ava replies to WhatsApp messages in seconds",
      "Lead capture straight into your CRM",
      "Human takeover from the Avyrova inbox",
      "Booking confirmations over WhatsApp",
    ],
    facts: [
      ["Business number", "—"],
      ["Message limit", "1,000 / day"],
      ["Webhook status", "Pending setup"],
      ["Template messages", "Available after review"],
    ],
    activity: [
      { text: "WhatsApp connection attempted", time: "Today · 9:41 AM" },
      { text: "Setup guide opened", time: "Today · 9:39 AM" },
    ],
    logs: [
      "09:41:12 INFO  connection attempt started (demo)",
      "09:41:13 WARN  webhook not configured — placeholder",
      "09:41:13 INFO  awaiting phone number selection",
    ],
  },
  {
    id: "website-chat",
    name: "Website Chat",
    icon: Globe,
    category: "Communication",
    description:
      "Add the Avyrova widget to your site and greet every visitor instantly.",
    features: [
      "Customizable launcher and welcome message",
      "Ava answers FAQs and books appointments",
      "Works on any website with one snippet",
    ],
    facts: [
      ["Widget status", "Live on avyrova.example"],
      ["Conversations this week", "48"],
      ["Widget version", "1.4.2"],
      ["Average response", "3.8s"],
    ],
    activity: [
      { text: "Widget installed", time: "Jul 12 · 4:18 PM" },
      { text: "Welcome message updated", time: "Jul 14 · 10:02 AM" },
      { text: "Widget synced", time: "Today · 8:56 AM" },
    ],
    logs: [
      "08:56:02 INFO  widget heartbeat ok",
      "08:56:02 INFO  config version 1.4.2 served",
      "07:30:44 INFO  42 sessions initialized today",
    ],
  },
  {
    id: "instagram",
    name: "Instagram Messages",
    icon: Instagram,
    category: "Communication",
    description: "Let Ava answer Instagram DMs for your business profile.",
    features: [
      "Auto-replies to story mentions and DMs",
      "Unified inbox with every other channel",
    ],
    facts: [
      ["Availability", "Coming soon"],
      ["Waitlist", "Open"],
    ],
    activity: [],
    logs: [],
  },
  {
    id: "messenger",
    name: "Facebook Messenger",
    icon: MessageSquare,
    category: "Communication",
    description: "Respond to Facebook Page messages automatically with Ava.",
    features: [
      "Page inbox automation",
      "Instant lead qualification",
      "Seamless human handoff",
    ],
    facts: [
      ["Page", "—"],
      ["Status", "Not connected"],
    ],
    activity: [],
    logs: [],
  },
  {
    id: "email",
    name: "Email",
    icon: Mail,
    category: "Communication",
    description:
      "Forward business email to Ava for instant, polite replies and triage.",
    features: [
      "Auto-acknowledge every inquiry",
      "Smart routing to the right teammate",
      "Daily digest of handled email",
    ],
    facts: [["Availability", "Coming soon"]],
    activity: [],
    logs: [],
  },
  {
    id: "google-calendar",
    name: "Google Calendar",
    icon: Calendar,
    category: "Scheduling",
    description:
      "Sync availability so Ava can schedule appointments without double-booking.",
    features: [
      "Two-way availability sync",
      "Ava books directly into technician calendars",
      "Automatic reminders and reschedule links",
    ],
    facts: [
      ["Account", "hello@avyrova.com"],
      ["Calendars", "Primary · Field team"],
      ["Events synced", "36 this week"],
      ["Direction", "Two-way"],
    ],
    activity: [
      { text: "Calendar synced", time: "Today · 9:12 AM" },
      { text: "Booking preferences updated", time: "Jul 13 · 2:25 PM" },
      { text: "Calendar connected", time: "Jul 10 · 9:00 AM" },
    ],
    logs: [
      "09:12:33 INFO  synced 4 events",
      "09:12:33 INFO  availability window updated",
      "08:00:01 INFO  daily sync completed",
    ],
  },
  {
    id: "crm-sync",
    name: "Avyrova CRM Sync",
    icon: Database,
    category: "CRM",
    description:
      "Keep leads, customers, and conversations flowing into your existing CRM.",
    features: [
      "Real-time lead export",
      "Two-way contact enrichment",
      "Field mapping without code",
    ],
    facts: [
      ["Destination", "Built-in CRM"],
      ["Records synced", "342 leads"],
      ["Mode", "Two-way"],
      ["Conflicts", "0"],
    ],
    activity: [
      { text: "CRM records synced", time: "Today · 9:45 AM" },
      { text: "Field mapping saved", time: "Jul 11 · 3:30 PM" },
    ],
    logs: [
      "09:45:20 INFO  12 records upserted",
      "09:45:20 INFO  0 conflicts detected",
    ],
  },
];

const defaultStates: Record<string, IntegrationState> = {
  whatsapp: {
    status:
      process.env.NODE_ENV === "production"
        ? "Not configured"
        : "Development only",
  },
  "website-chat": { status: "Connected" },
  instagram: { status: "Coming soon" },
  messenger: { status: "Coming soon" },
  email: { status: "Coming soon" },
  "google-calendar": { status: "Coming soon" },
  "crm-sync": { status: "Connected" },
};
const categories: Category[] = ["Communication", "Scheduling", "CRM"];
const statusSlug = (status: Status) => status.toLowerCase().replace(/ /g, "-");
const productionCatalog = catalog.map((item): IntegrationDef => {
  if (item.id === "website-chat")
    return {
      ...item,
      facts: [
        ["Status", "Managed in Train Ava"],
        ["Runtime", "Public website widget"],
      ],
      activity: [],
      logs: [],
    };
  if (item.id === "crm-sync")
    return {
      ...item,
      facts: [
        ["Status", "Built-in CRM"],
        ["Data", "Tenant-scoped workspace records"],
      ],
      activity: [],
      logs: [],
    };
  if (item.id === "whatsapp")
    return {
      ...item,
      facts: [
        ["Production provider", "Not configured"],
        ["Availability", "Coming soon"],
      ],
      activity: [],
      logs: [],
    };
  return {
    ...item,
    facts: [["Availability", "Coming soon"]],
    activity: [],
    logs: [],
  };
});

function StatusPill({ status }: { status: Status }) {
  return (
    <span className={`int-status status-${statusSlug(status)}`}>
      {status === "Connecting" ? <Loader2 className="spin" size={11} /> : <i />}
      {status}
    </span>
  );
}

export function IntegrationsPage() {
  const router = useRouter();
  const { payload } = useBackend();
  const whatsappConnection = payload?.whatsappIntegration ?? null;
  const metaAvailable = payload?.whatsappMetaAvailable ?? false;
  const [states] = useState<Record<string, IntegrationState>>(defaultStates);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"All" | Category>("All");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [whatsappOverride, setWhatsAppOverride] = useState<{
    organizationId: string;
    state: IntegrationState;
  } | null>(null);
  const backendWhatsAppState: IntegrationState = {
    status:
      whatsappConnection?.status === "connected" &&
      (whatsappConnection.provider !== "mock" ||
        process.env.NODE_ENV !== "production")
        ? "Connected"
        : whatsappConnection?.status === "error"
          ? "Error"
          : process.env.NODE_ENV === "production"
            ? "Not configured"
            : "Development only",
    lastSynced: whatsappConnection
      ? new Intl.DateTimeFormat("en", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        }).format(new Date(whatsappConnection.lastActivity))
      : undefined,
  };
  const whatsappState =
    whatsappOverride &&
    whatsappOverride.organizationId === payload?.organizationId
      ? whatsappOverride.state
      : backendWhatsAppState;
  const stateFor = (id: string) =>
    id === "whatsapp"
      ? whatsappState
      : (states[id] ?? { status: "Not configured" as const });

  useEffect(() => {
    const handler = (event: Event) => {
      if ((event as CustomEvent).detail === "/integrations") {
        setDetailId(null);
        document
          .querySelector(".integration-category")
          ?.scrollIntoView({ behavior: "smooth" });
      }
    };
    window.addEventListener("page-action", handler);
    return () => window.removeEventListener("page-action", handler);
  }, []);

  const act = (item: IntegrationDef) => {
    const status = stateFor(item.id).status;
    if (status === "Coming soon" || status === "Not configured") {
      setDetailId(item.id);
      return;
    }
    if (status === "Connecting") return;
    if (item.id === "whatsapp" && status === "Development only") {
      setWizardOpen(true);
      return;
    }
    if (status === "Connected") {
      setDetailId(item.id);
      return;
    }
    setDetailId(item.id);
  };
  const actionLabel = (item: IntegrationDef): React.ReactNode => {
    const status = stateFor(item.id).status;
    if (status === "Connected")
      return (
        <>
          Configure
          <Settings2 size={14} />
        </>
      );
    if (status === "Connecting")
      return (
        <>
          <Loader2 className="spin" size={14} />
          Connecting…
        </>
      );
    if (status === "Error")
      return (
        <>
          <RefreshCw size={14} />
          Reconnect
        </>
      );
    if (status === "Coming soon" || status === "Not configured")
      return (
        <>
          View details
          <ArrowRight size={14} />
        </>
      );
    if (status === "Development only")
      return (
        <>
          Development setup
          <ArrowRight size={14} />
        </>
      );
    return (
      <>
        View details
        <ArrowRight size={14} />
      </>
    );
  };

  const visible = useMemo(
    () =>
      productionCatalog.filter(
        (item) =>
          (filter === "All" || item.category === filter) &&
          `${item.name} ${item.description} ${item.category}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [filter, query],
  );
  const detail = detailId
    ? (productionCatalog.find((item) => item.id === detailId) ?? null)
    : null;
  const connectionUpdated = (connected: boolean) => {
    if (payload)
      setWhatsAppOverride({
        organizationId: payload.organizationId,
        state: {
          status: connected
            ? "Connected"
            : process.env.NODE_ENV === "production"
              ? "Not configured"
              : "Development only",
          lastSynced: connected ? "Just now" : undefined,
        },
      });
    router.refresh();
  };

  if (detail)
    return (
      <IntegrationDetail
        item={detail}
        state={stateFor(detail.id)}
        whatsappConnection={whatsappConnection}
        metaAvailable={metaAvailable}
        onBack={() => setDetailId(null)}
        onAction={() => act(detail)}
        onStartWizard={() => setWizardOpen(true)}
        onDisconnected={() => connectionUpdated(false)}
        wizard={
          <WhatsAppWizard
            open={wizardOpen}
            onClose={() => setWizardOpen(false)}
            onConnected={() => connectionUpdated(true)}
            metaAvailable={metaAvailable}
          />
        }
      />
    );

  return (
    <div className="page integrations-page">
      <div className="page-heading">
        <div>
          <h2>Integrations</h2>
          <p>
            Connect the tools your business uses to let Ava manage conversations
            everywhere.
          </p>
        </div>
      </div>
      <div className="int-toolbar">
        <div className="search-box int-search">
          <Search size={15} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search integrations..."
            aria-label="Search integrations"
          />
        </div>
        <div className="chip-row">
          {(["All", ...categories] as const).map((item) => (
            <button
              type="button"
              key={item}
              className={`choice-chip ${filter === item ? "selected" : ""}`}
              onClick={() => setFilter(item)}
            >
              {item}
            </button>
          ))}
        </div>
      </div>
      {visible.length ? (
        categories.map((category) => {
          const items = visible.filter((item) => item.category === category);
          if (!items.length) return null;
          return (
            <section className="integration-category" key={category}>
              <div className="category-head">
                <h3>{category}</h3>
                <span>
                  {items.length} integration{items.length > 1 ? "s" : ""}
                </span>
              </div>
              <div className="int-grid">
                {items.map((item) => {
                  const state = stateFor(item.id);
                  return (
                    <article
                      className={`int-card ${statusSlug(state.status)}`}
                      key={item.id}
                    >
                      <div className="int-card-head">
                        <span className="int-logo">
                          <item.icon size={19} />
                        </span>
                        <div className="int-card-title">
                          <b>{item.name}</b>
                          <small>{item.category}</small>
                        </div>
                        <StatusPill status={state.status} />
                      </div>
                      <p>{item.description}</p>
                      {state.status === "Error" && (
                        <p className="int-error-line">
                          Last sync failed — authentication expired.
                        </p>
                      )}
                      <div className="int-card-foot">
                        <small>
                          {state.lastSynced
                            ? `Last activity ${state.lastSynced}`
                            : state.status === "Connected"
                              ? "Available now"
                              : state.status === "Development only"
                                ? "Not available in production"
                                : "No connection configured"}
                        </small>
                        <span className="int-card-actions">
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`View ${item.name} details`}
                            onClick={() => setDetailId(item.id)}
                          >
                            <ChevronRight size={16} />
                          </button>
                          <Button
                            variant="secondary"
                            disabled={state.status === "Connecting"}
                            onClick={() => act(item)}
                          >
                            {actionLabel(item)}
                          </Button>
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })
      ) : (
        <EmptyState
          icon={<Plug size={22} />}
          title="No integrations found"
          body="Try a different search term or category filter."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setQuery("");
                setFilter("All");
              }}
            >
              Clear filters
            </Button>
          }
        />
      )}
      <WhatsAppWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onConnected={() => connectionUpdated(true)}
        metaAvailable={metaAvailable}
      />
    </div>
  );
}

function IntegrationDetail({
  item,
  state,
  whatsappConnection,
  onBack,
  onAction,
  onStartWizard,
  onDisconnected,
  wizard,
  metaAvailable = false,
}: {
  item: IntegrationDef;
  state: IntegrationState;
  whatsappConnection: WhatsAppConnection;
  onBack: () => void;
  onAction: () => void;
  onStartWizard: () => void;
  onDisconnected: () => void;
  wizard: React.ReactNode;
  metaAvailable?: boolean;
}) {
  const [tab, setTab] = useState<TabName>("Overview");
  const [disconnecting, startDisconnect] = useTransition();
  const facts =
    item.id === "whatsapp" && state.status === "Connected" && whatsappConnection
      ? ([
          ["Provider", whatsappProviderLabel(whatsappConnection.provider)],
          ["Phone number", whatsappConnection.phoneNumber],
          [
            "Connected",
            new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(
              new Date(whatsappConnection.connectedAt),
            ),
          ],
          [
            "Last activity",
            new Intl.DateTimeFormat("en", {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(new Date(whatsappConnection.lastActivity)),
          ],
        ] as Array<[string, string]>)
      : item.facts;
  const disconnect = () => {
    if (
      !window.confirm(
        "Disconnect WhatsApp? Ava will stop replying on this channel, but conversation history will be preserved.",
      )
    )
      return;
    startDisconnect(async () => {
      try {
        await disconnectWhatsAppAction();
        onDisconnected();
        notify("WhatsApp disconnected", "success");
      } catch {
        notify("Unable to disconnect WhatsApp. Please try again.", "error");
      }
    });
  };
  return (
    <div className="page integrations-page int-detail">
      <button type="button" className="text-button int-back" onClick={onBack}>
        <ArrowLeft size={14} />
        All integrations
      </button>
      <div className="int-detail-head">
        <span className="int-logo large">
          <item.icon size={24} />
        </span>
        <div className="int-detail-title">
          <h2>{item.name}</h2>
          <div>
            <Badge tone="gray">{item.category}</Badge>
            <StatusPill status={state.status} />
            {state.lastSynced && <small>Last synced {state.lastSynced}</small>}
          </div>
        </div>
        {item.id === "whatsapp" && state.status === "Connected" ? (
          <Button
            variant="secondary"
            disabled={disconnecting}
            onClick={disconnect}
          >
            {disconnecting ? (
              <>
                <Loader2 className="spin" size={14} />
                Disconnecting…
              </>
            ) : (
              "Disconnect"
            )}
          </Button>
        ) : (
          <Button
            variant="secondary"
            disabled={state.status === "Connecting"}
            onClick={onAction}
          >
            {state.status === "Connected"
              ? "View configuration"
              : state.status === "Error"
                ? "View issue"
                : state.status === "Connecting"
                  ? "Connecting…"
                  : "View details"}
          </Button>
        )}
      </div>
      {state.status === "Error" && (
        <div className="state-banner expired">
          <RefreshCw size={16} />
          <span>
            <b>This integration needs attention.</b> Authentication expired —
            reconnect to resume syncing.
          </span>
          <Button type="button" variant="secondary" onClick={onAction}>
            Reconnect
          </Button>
        </div>
      )}
      <div className="int-tabs" role="tablist">
        {(["Overview", "Configuration", "Activity", "Logs"] as TabName[]).map(
          (name) => (
            <button
              type="button"
              role="tab"
              aria-selected={tab === name}
              key={name}
              className={tab === name ? "active" : ""}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ),
        )}
      </div>
      <div className="int-tab-panel">
        {tab === "Overview" && (
          <>
            <p className="int-overview-copy">{item.description}</p>
            <ul className="plan-features int-features">
              {item.features.map((feature) => (
                <li key={feature}>
                  <Check size={13} />
                  {feature}
                </li>
              ))}
            </ul>
            <div className="fact-grid">
              {facts.map(([label, value]) => (
                <div key={label}>
                  <small>{label}</small>
                  <b>{value}</b>
                </div>
              ))}
            </div>
          </>
        )}
        {tab === "Configuration" && (
          <IntegrationConfig
            item={item}
            state={state}
            whatsappConnection={whatsappConnection}
            onStartWizard={onStartWizard}
            metaAvailable={metaAvailable}
          />
        )}
        {tab === "Activity" &&
          (item.activity.length ? (
            <IntegrationTimeline events={item.activity} />
          ) : (
            <div className="int-empty">
              <Activity size={20} />
              <b>No activity yet</b>
              <p>
                Events will appear here once {item.name} is connected and
                syncing.
              </p>
            </div>
          ))}
        {tab === "Logs" &&
          (item.logs.length ? (
            <>
              <pre className="log-lines">{item.logs.join("\n")}</pre>
              <p className="muted-note">
                Placeholder logs — live entries stream here once the integration
                is connected.
              </p>
            </>
          ) : (
            <div className="int-empty">
              <ScrollText size={20} />
              <b>No logs yet</b>
              <p>Diagnostic logs will stream here once {item.name} is live.</p>
            </div>
          ))}
      </div>
      {wizard}
    </div>
  );
}

function IntegrationConfig({
  item,
  state,
  whatsappConnection,
  onStartWizard,
  metaAvailable = false,
}: {
  item: IntegrationDef;
  state: IntegrationState;
  whatsappConnection: WhatsAppConnection;
  onStartWizard: () => void;
  metaAvailable?: boolean;
}) {
  const router = useRouter();
  const [testingConnection, startConnectionTest] = useTransition();
  const [validating, startValidate] = useTransition();
  const saveConfig = () => notify(`${item.name} configuration saved (demo)`);
  const validateConnection = () =>
    startValidate(async () => {
      try {
        const result = await validateWhatsAppConnectionAction();
        notify(result.message, result.success ? "success" : "error");
      } catch {
        notify("The connection could not be validated.", "error");
      }
    });
  const sendConnectedTest = () =>
    startConnectionTest(async () => {
      try {
        const result = await sendWhatsAppTestMessageAction({
          phoneNumber: whatsappConnection?.phoneNumber ?? "",
          message: "Your Avyrova WhatsApp connection is ready.",
        });
        notify(result.message, result.success ? "success" : "error");
      } catch {
        notify("Unable to send the test message. Please try again.", "error");
      }
    });

  if (item.id === "whatsapp") {
    if (state.status !== "Connected")
      return (
        <div className="int-empty">
          <MessageCircle size={20} />
          <b>
            {state.status === "Development only"
              ? "WhatsApp development testing"
              : metaAvailable
                ? "WhatsApp isn’t connected yet"
                : "WhatsApp is not configured"}
          </b>
          <p>
            {state.status === "Development only"
              ? "The mock transport is available only outside production and sends no real messages."
              : metaAvailable
                ? "Your Meta WhatsApp Cloud API credentials are in place. Connect your business number to let Ava answer customers."
                : "Add the Meta WhatsApp Cloud API credentials on the server, then connect your business number. No customer connection is being simulated."}
          </p>
          {(state.status === "Development only" || metaAvailable) && (
            <Button type="button" onClick={onStartWizard}>
              {metaAvailable ? "Start setup" : "Open development setup"}
              <ArrowRight size={14} />
            </Button>
          )}
        </div>
      );
    return (
      <div className="int-config">
        <div className="wa-ready-banner">
          <span>
            <CheckCircle2 size={18} />
          </span>
          <div>
            <b>Ava is ready to answer WhatsApp customers.</b>
            <p>
              Incoming messages are routed through your secure workspace
              connection.
            </p>
          </div>
        </div>
        <div className="fact-grid">
          <div>
            <small>Business number</small>
            {/* Masked: the full number is never rendered in the browser. */}
            <b>{maskPhoneNumber(whatsappConnection?.phoneNumber)}</b>
          </div>
          <div>
            <small>Provider</small>
            <b>{whatsappProviderLabel(whatsappConnection?.provider)}</b>
          </div>
          <div>
            <small>Phone Number ID</small>
            <b>
              {whatsappConnection?.phoneNumberId
                ? "Configured"
                : "Not configured"}
            </b>
          </div>
          <div>
            <small>Webhook status</small>
            <b>
              {whatsappConnection?.verifyTokenConfigured
                ? "Verification configured"
                : "Needs attention"}
            </b>
          </div>
        </div>
        <div className="wa-credential-note">
          <LockKeyhole size={15} />
          <p>
            Access tokens and the app secret are managed by your platform
            administrator as encrypted server secrets. They are never stored in
            this workspace and are never sent to your browser.
          </p>
        </div>
        <div className="wa-connection-actions">
          <Button
            type="button"
            variant="secondary"
            disabled={validating}
            onClick={validateConnection}
          >
            {validating ? (
              <>
                <Loader2 className="spin" size={14} />
                Validating…
              </>
            ) : (
              "Validate connection"
            )}
          </Button>
          <Button type="button" variant="secondary" onClick={onStartWizard}>
            Update configuration
          </Button>
        </div>
        {[
          "Reply automatically to new messages",
          "Only reply during business hours",
          "Send booking confirmations on WhatsApp",
        ].map((rule) => (
          <label className="setting-toggle" key={rule}>
            <span>
              <b>{rule}</b>
              <small>Applies to WhatsApp conversations only.</small>
            </span>
            <input type="checkbox" defaultChecked onChange={saveConfig} />
            <i />
          </label>
        ))}
        <WhatsAppTemplatesPanel />
        <div className="settings-save-row">
          <Button
            type="button"
            variant="secondary"
            disabled={testingConnection}
            onClick={sendConnectedTest}
          >
            {testingConnection ? (
              <>
                <Loader2 className="spin" size={14} />
                Sending…
              </>
            ) : (
              "Send test message"
            )}
          </Button>
          <Button type="button" onClick={saveConfig}>
            Save configuration
          </Button>
        </div>
      </div>
    );
  }
  if (item.id === "website-chat")
    return (
      <div className="int-empty">
        <Globe size={20} />
        <b>Website widget is available</b>
        <p>
          Manage its live runtime, approved origins, appearance, installation
          code, and hosted preview in Train Ava.
        </p>
        <Button type="button" onClick={() => router.push("/train-ava")}>
          Open widget settings
          <ArrowRight size={14} />
        </Button>
      </div>
    );
  if (item.id === "google-calendar")
    return (
      <div className="int-config">
        <h4 className="settings-subheading">Availability</h4>
        <div className="form-row">
          <Field label="Working hours">
            <select defaultValue="Use business hours" onChange={saveConfig}>
              <option>Use business hours</option>
              <option>Custom schedule</option>
            </select>
          </Field>
          <Field label="Buffer between appointments">
            <select defaultValue="15 minutes" onChange={saveConfig}>
              <option>None</option>
              <option>15 minutes</option>
              <option>30 minutes</option>
            </select>
          </Field>
        </div>
        <div className="form-row">
          <Field label="Minimum notice">
            <select defaultValue="2 hours" onChange={saveConfig}>
              <option>1 hour</option>
              <option>2 hours</option>
              <option>1 day</option>
            </select>
          </Field>
          <Field label="Calendar">
            <select defaultValue="Primary" onChange={saveConfig}>
              <option>Primary</option>
              <option>Field team</option>
            </select>
          </Field>
        </div>
        <h4 className="settings-subheading">Booking preferences</h4>
        {[
          "Auto-confirm bookings inside working hours",
          "Send reschedule links to customers",
          "Add customer phone number to event notes",
        ].map((rule) => (
          <label className="setting-toggle" key={rule}>
            <span>
              <b>{rule}</b>
              <small>Applies to appointments Ava schedules.</small>
            </span>
            <input type="checkbox" defaultChecked onChange={saveConfig} />
            <i />
          </label>
        ))}
        <div className="notice">
          <Sparkles size={15} />
          <span>
            Coming next: Ava will schedule appointments directly into this
            calendar during conversations.
          </span>
        </div>
        <div className="settings-save-row">
          <Button type="button" onClick={saveConfig}>
            Save configuration
          </Button>
        </div>
      </div>
    );
  return (
    <div className="int-config">
      <div className="form-row">
        <Field label="Sync frequency">
          <select defaultValue="Every 15 minutes" onChange={saveConfig}>
            <option>Every 15 minutes</option>
            <option>Hourly</option>
            <option>Daily</option>
          </select>
        </Field>
        <Field label="Data scope">
          <select defaultValue="Leads and appointments" onChange={saveConfig}>
            <option>Leads and appointments</option>
            <option>Leads only</option>
          </select>
        </Field>
      </div>
      <div className="settings-save-row">
        <Button type="button" onClick={saveConfig}>
          Save configuration
        </Button>
      </div>
    </div>
  );
}

function IntegrationTimeline({
  events,
}: {
  events: Array<{ text: string; time: string }>;
}) {
  return (
    <ol className="int-timeline">
      {events.map((event) => (
        <li key={`${event.text}-${event.time}`}>
          <i className={/fail|error/i.test(event.text) ? "error" : ""} />
          <div>
            <b>{event.text}</b>
            <small>{event.time}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}

const whatsappProviderLabel = (provider?: string) =>
  provider === "mock"
    ? "Mock provider"
    : provider === "meta"
      ? "WhatsApp Cloud API"
      : (provider ?? "WhatsApp");

const wizardTitles = [
  "Choose a provider",
  "Configure WhatsApp",
  "Webhook instructions",
  "Test connection",
  "Connected",
];
function WhatsAppWizard({
  open,
  onClose,
  onConnected,
  metaAvailable = false,
}: {
  open: boolean;
  onClose: () => void;
  onConnected: () => void;
  /** Server-side confirmation that Meta Cloud API credentials are present. */
  metaAvailable?: boolean;
}) {
  const [step, setStep] = useState(1);
  const [provider, setProvider] = useState<"mock" | "meta">(
    metaAvailable ? "meta" : "mock",
  );
  const [phoneNumber, setPhoneNumber] = useState("+15550101000");
  const [phoneNumberId, setPhoneNumberId] = useState("mock-phone-number-id");
  const [verifyToken, setVerifyToken] = useState("");
  const [tested, setTested] = useState(false);
  const [error, setError] = useState("");
  const [webhookUrl] = useState(() =>
    typeof window === "undefined"
      ? "/api/webhooks/whatsapp"
      : `${window.location.origin}/api/webhooks/whatsapp`,
  );
  const [testing, startTest] = useTransition();
  const [connecting, startConnect] = useTransition();
  const close = () => {
    onClose();
    window.setTimeout(() => {
      setStep(1);
      setTested(false);
      setError("");
      setVerifyToken("");
    }, 250);
  };
  const runTest = () =>
    startTest(async () => {
      setError("");
      try {
        const result = await sendWhatsAppTestMessageAction({
          phoneNumber,
          message: "Your Avyrova WhatsApp connection is ready.",
        });
        setTested(result.success);
        if (!result.success) setError(result.message);
        else notify(result.message);
      } catch {
        setError(
          "The test message could not be sent. Check the configuration and try again.",
        );
      }
    });
  const finishConnection = () =>
    startConnect(async () => {
      setError("");
      try {
        await connectWhatsAppAction({
          provider,
          phoneNumber,
          phoneNumberId,
          verifyToken,
        });
        setVerifyToken("");
        setStep(5);
        onConnected();
        notify("WhatsApp connected successfully");
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "WhatsApp could not be connected. Check the server configuration and try again.",
        );
      }
    });
  const copyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      notify("Webhook URL copied");
    } catch {
      notify("Unable to copy the webhook URL", "error");
    }
  };
  // Mirrors the server-side E.164 rule so the wizard cannot submit a number the
  // action will reject.
  const phoneValid = /^\+[1-9]\d{7,14}$/.test(phoneNumber.trim());
  const configurationReady =
    phoneValid && phoneNumberId.trim().length >= 2 && verifyToken.trim().length >= 8;
  return (
    <Modal open={open} title={wizardTitles[step - 1]} onClose={close}>
      <div className="wizard">
        <div
          className="step-indicator wizard-steps"
          aria-label={`Step ${step} of 5`}
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <span key={value} className={step >= value ? "active" : ""}>
              {step > value ? <Check size={13} /> : value}
            </span>
          ))}
        </div>
        {step === 1 && (
          <>
            <p>
              Choose how Avyrova should connect to WhatsApp Business. The mock
              provider is safe for development and sends no external messages.
            </p>
            <div className="wa-provider-options">
              <label
                className={`number-option ${metaAvailable ? (provider === "meta" ? "selected" : "") : "disabled"}`}
              >
                <input
                  type="radio"
                  name="wa-provider"
                  disabled={!metaAvailable}
                  checked={provider === "meta"}
                  onChange={() => setProvider("meta")}
                />
                <span>
                  <b>WhatsApp Cloud API</b>
                  <small>
                    {metaAvailable
                      ? "Meta-hosted production connection"
                      : "Add the Meta server credentials to enable this option"}
                  </small>
                </span>
                {metaAvailable ? (
                  provider === "meta" && <Check size={15} />
                ) : (
                  <Badge tone="gray">Not configured</Badge>
                )}
              </label>
              <label
                className={`number-option ${provider === "mock" ? "selected" : ""}`}
              >
                <input
                  type="radio"
                  name="wa-provider"
                  checked={provider === "mock"}
                  onChange={() => setProvider("mock")}
                />
                <span>
                  <b>Mock for development</b>
                  <small>
                    Exercise the full integration workflow without Meta
                    credentials
                  </small>
                </span>
                {provider === "mock" && <Check size={15} />}
              </label>
            </div>
          </>
        )}
        {step === 2 && (
          <div className="form-grid wa-config-fields">
            <Field label="Business phone number">
              <input
                value={phoneNumber}
                onChange={(event) => {
                  setPhoneNumber(event.target.value);
                  setTested(false);
                }}
                placeholder="+15550101000"
                inputMode="tel"
                autoComplete="tel"
              />
              <small>
                International E.164 format, for example +15551234567. Test
                messages are sent to this number, so use one you control.
              </small>
            </Field>
            <Field label="Phone Number ID">
              <input
                value={phoneNumberId}
                onChange={(event) => {
                  setPhoneNumberId(event.target.value);
                  setTested(false);
                }}
                placeholder="Provided by WhatsApp"
                autoComplete="off"
              />
              <small>
                Meta sends this ID on every webhook. It is how Avyrova routes
                messages to your workspace, so it must match exactly.
              </small>
            </Field>
            <Field label="Verify Token">
              <input
                type="password"
                value={verifyToken}
                onChange={(event) => {
                  setVerifyToken(event.target.value);
                  setTested(false);
                }}
                placeholder="Must match META_VERIFY_TOKEN"
                autoComplete="new-password"
              />
            </Field>
            <div className="wa-security-note">
              <LockKeyhole size={15} />
              <p>
                The verify token is checked on the server and never stored in
                the integration record or returned to this browser.
              </p>
            </div>
          </div>
        )}
        {step === 3 && (
          <div className="wa-webhook-panel">
            <span className="wa-webhook-icon">
              <Webhook size={20} />
            </span>
            <div>
              <h3>Configure the webhook</h3>
              <p>
                Add this callback URL to your WhatsApp provider dashboard and
                subscribe to message events.
              </p>
            </div>
            <div className="wa-webhook-value">
              <code>{webhookUrl}</code>
              <Button type="button" variant="secondary" onClick={copyWebhook}>
                <Copy size={14} />
                Copy
              </Button>
            </div>
            <ol>
              <li>Set the callback URL shown above.</li>
              <li>
                Use the same value as your server-side{" "}
                <code>META_VERIFY_TOKEN</code>.
              </li>
              <li>
                Subscribe to incoming message events, then return here to test.
              </li>
            </ol>
          </div>
        )}
        {step === 4 && (
          <div className="test-panel">
            {tested ? (
              <div className="test-checks">
                <p>
                  <CheckCircle2 size={15} />
                  {provider === "meta"
                    ? "WhatsApp Cloud API is reachable"
                    : "Mock provider is available"}
                </p>
                <p>
                  <CheckCircle2 size={15} />
                  Test message accepted for {phoneNumber}
                </p>
                <p>
                  <CheckCircle2 size={15} />
                  Configuration is ready to save
                </p>
              </div>
            ) : (
              <>
                <p>
                  {provider === "meta"
                    ? `Send a real WhatsApp message to ${phoneNumber} through the Meta Cloud API. This number must have messaged your business within the last 24 hours, or Meta will reject a free-form test.`
                    : `Send a safe provider test to ${phoneNumber}. With the mock provider, no real WhatsApp message leaves Avyrova.`}
                </p>
                <Button type="button" disabled={testing} onClick={runTest}>
                  {testing ? (
                    <>
                      <Loader2 className="spin" size={14} />
                      Sending test…
                    </>
                  ) : (
                    "Send Test Message"
                  )}
                </Button>
              </>
            )}
          </div>
        )}
        {step === 5 && (
          <div className="upgrade-success">
            <span className="success-ring">
              <CheckCircle2 size={26} />
            </span>
            <h3>WhatsApp is connected</h3>
            <p>Ava is ready to answer WhatsApp customers.</p>
            <div className="fact-grid wizard-facts">
              <div>
                <small>Business number</small>
                <b>{phoneNumber}</b>
              </div>
              <div>
                <small>Status</small>
                <b>Connected</b>
              </div>
              <div>
                <small>Provider</small>
                <b>Mock provider</b>
              </div>
              <div>
                <small>Webhook</small>
                <b>Verification configured</b>
              </div>
            </div>
          </div>
        )}
        {error && (
          <div className="wa-wizard-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          {step > 1 && step < 5 && (
            <Button
              type="button"
              variant="secondary"
              disabled={testing || connecting}
              onClick={() => {
                setStep(step - 1);
                setError("");
              }}
            >
              Back
            </Button>
          )}
          {step === 1 && (
            <Button type="button" onClick={() => setStep(2)}>
              Continue
              <ArrowRight size={14} />
            </Button>
          )}
          {step === 2 && (
            <Button
              type="button"
              disabled={!configurationReady}
              onClick={() => setStep(3)}
            >
              Continue
              <ArrowRight size={14} />
            </Button>
          )}
          {step === 3 && (
            <Button type="button" onClick={() => setStep(4)}>
              Continue
              <ArrowRight size={14} />
            </Button>
          )}
          {step === 4 && tested && (
            <Button
              type="button"
              disabled={connecting}
              onClick={finishConnection}
            >
              {connecting ? (
                <>
                  <Loader2 className="spin" size={14} />
                  Connecting…
                </>
              ) : (
                <>
                  Connect WhatsApp
                  <ArrowRight size={14} />
                </>
              )}
            </Button>
          )}
          {step === 5 && (
            <Button type="button" onClick={close}>
              Done
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
