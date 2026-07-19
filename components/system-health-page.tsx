"use client";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock3,
  Globe,
  MessageSquare,
  Wrench,
} from "lucide-react";
import { useBackend } from "@/components/backend-provider";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import {
  getSystemHealthAction,
  type SystemHealthView,
} from "@/actions/system-health";

const demoHealth: SystemHealthView = {
  health: {
    ai: {
      requestsToday: 148,
      failuresToday: 3,
      fallbacksToday: 2,
      averageLatencyMs: 940,
      successRate: 98,
    },
    tools: {
      successfulCalls: 42,
      failedCalls: 1,
      byTool: {
        create_appointment: 18,
        create_lead: 14,
        check_availability: 11,
      },
    },
    errorsToday: { provider_timeout: 2, "rate_limited:ava_conversation": 1 },
    channels: { widget: "enabled", whatsapp: "not_connected" },
    lastSuccessfulEvent: {
      action: "appointment.booked_by_ava",
      at: new Date().toISOString(),
    },
  },
  usage: {
    periodStart: "",
    periodEnd: "",
    aiMessages: 1240,
    conversations: 128,
    appointments: 24,
    widgetVisitors: 412,
  },
  quality: {
    range: "30d",
    totalConversations: 128,
    aiResolutionRate: 92,
    humanTakeoverRate: 18,
    averageMessagesPerConversation: 6.4,
    bookingConversionRate: 18.8,
  },
};

const channelTone = (status: string) =>
  status === "enabled" || status === "connected"
    ? "green"
    : status === "error"
      ? "red"
      : "gray";
const channelLabel = (status: string) => status.replace(/_/g, " ");
const percent = (value: number | null) => (value === null ? "—" : `${value}%`);
const eventLabels: Record<string, string> = {
  "ava.response.completed": "Ava answered a customer",
  "lead.created": "Lead created",
  "lead.qualified": "Lead qualified",
  "lead.converted": "Lead converted",
  "appointment.created": "Appointment created",
  "appointment.booked_by_ava": "Appointment booked by Ava",
  "conversation.started": "Widget conversation started",
  "widget.conversation.started": "Widget conversation started",
};

export function SystemHealthPage() {
  const { payload } = useBackend();
  const isDemo = !payload;
  const [data, setData] = useState<SystemHealthView | null>(
    isDemo ? demoHealth : null,
  );
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!isDemo);
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await getSystemHealthAction());
    } catch {
      setError(
        "System Health is temporarily unavailable. Your workspace and Ava remain operational.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (isDemo) return;
    let cancelled = false;
    getSystemHealthAction()
      .then((result) => {
        if (!cancelled) {
          setData(result);
          setError("");
        }
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "System Health is temporarily unavailable. Your workspace and Ava remain operational.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isDemo]);

  const view = data ?? demoHealth;
  const { health, usage, quality } = view;
  const errorEntries = Object.entries(health.errorsToday);
  const toolEntries = Object.entries(health.tools.byTool);

  return (
    <div className="page">
      <div className="page-heading">
        <div>
          <h2>System health</h2>
          <p>Live reliability and observability for your workspace.</p>
        </div>
        <div>{isDemo && <Badge tone="amber">Demo data</Badge>}</div>
      </div>
      {loading && !data ? (
        <div className="skeleton-wrap" aria-label="Loading system health">
          <span className="skeleton" style={{ height: 96 }} />
          <span className="skeleton" style={{ height: 200 }} />
          <span className="skeleton" style={{ height: 160 }} />
        </div>
      ) : error && !data ? (
        <Card>
          <EmptyState
            icon={<AlertTriangle size={20} />}
            title="Unable to load System Health"
            body={error}
            action={<Button onClick={() => void load()}>Try again</Button>}
          />
        </Card>
      ) : (
        <>
          {error && (
            <div className="notice" role="alert">
              {error}{" "}
              <button className="text-button" onClick={() => void load()}>
                Try again
              </button>
            </div>
          )}
          <h3 className="analytics-section-title">AI status · today</h3>
          <div className="analytics-metrics">
            <Card>
              <span>
                <Activity size={17} />
              </span>
              <small>Requests today</small>
              <b>{health.ai.requestsToday.toLocaleString()}</b>
              <em>
                {isDemo
                  ? "Demo"
                  : (payload?.localization.timezone ?? "Workspace time")}
              </em>
            </Card>
            <Card>
              <span>
                <AlertTriangle size={17} />
              </span>
              <small>Failures today</small>
              <b>{health.ai.failuresToday.toLocaleString()}</b>
              <em className={health.ai.failuresToday > 0 ? "down" : ""}>
                {health.ai.fallbacksToday} fallback
                {health.ai.fallbacksToday === 1 ? "" : "s"}
              </em>
            </Card>
            <Card>
              <span>
                <Clock3 size={17} />
              </span>
              <small>Avg. response time</small>
              <b>{(health.ai.averageLatencyMs / 1000).toFixed(1)}s</b>
              <em>{isDemo ? "Demo" : "Live"}</em>
            </Card>
            <Card>
              <span>
                <CheckCircle2 size={17} />
              </span>
              <small>Success rate</small>
              <b>{percent(health.ai.successRate)}</b>
              <em>{isDemo ? "Demo" : "Live"}</em>
            </Card>
          </div>

          <div className="analytics-grid">
            <Card className="chart-card">
              <div className="card-heading">
                <h3>
                  <Wrench size={15} /> Tool calls
                </h3>
              </div>
              <div className="health-inline-stats">
                <div>
                  <b>{health.tools.successfulCalls}</b>
                  <small>Successful</small>
                </div>
                <div>
                  <b>{health.tools.failedCalls}</b>
                  <small>Failed</small>
                </div>
              </div>
              {toolEntries.length ? (
                <div className="source-compare">
                  {toolEntries.map(([tool, count]) => (
                    <div className="source-compare-row" key={tool}>
                      <span>
                        <b>{tool.replace(/_/g, " ")}</b>
                      </span>
                      <Badge tone="gray">{count}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<Wrench size={20} />}
                  title="No tool calls today"
                  body="Ava's tool activity appears here once it acts."
                />
              )}
            </Card>

            <Card className="chart-card">
              <div className="card-heading">
                <h3>
                  <Globe size={15} /> Channels
                </h3>
              </div>
              <div className="source-compare">
                <div className="source-compare-row">
                  <span>
                    <b>Website widget</b>
                    <small>Public embeddable chat</small>
                  </span>
                  <Badge tone={channelTone(health.channels.widget)}>
                    {channelLabel(health.channels.widget)}
                  </Badge>
                </div>
                <div className="source-compare-row">
                  <span>
                    <b>WhatsApp</b>
                    <small>Business messaging</small>
                  </span>
                  <Badge tone={channelTone(health.channels.whatsapp)}>
                    {channelLabel(health.channels.whatsapp)}
                  </Badge>
                </div>
              </div>
              <div className="health-event">
                {health.lastSuccessfulEvent ? (
                  <>
                    <small>Latest meaningful success</small>
                    <b>
                      {eventLabels[health.lastSuccessfulEvent.action] ??
                        health.lastSuccessfulEvent.action.replace(/[._]/g, " ")}
                    </b>
                    <time>
                      {new Intl.DateTimeFormat(
                        payload?.localization.locale ?? "en-US",
                        {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: payload?.localization.timezone ?? "UTC",
                        },
                      ).format(new Date(health.lastSuccessfulEvent.at))}
                    </time>
                  </>
                ) : (
                  <>
                    <small>No successful activity yet</small>
                    <span>
                      Metrics appear after Ava answers, captures a lead, or
                      books an appointment.
                    </span>
                  </>
                )}
              </div>
            </Card>

            <Card className="chart-card">
              <div className="card-heading">
                <h3>
                  <AlertTriangle size={15} /> Errors today
                </h3>
              </div>
              {errorEntries.length ? (
                <div className="source-compare">
                  {errorEntries.map(([code, count]) => (
                    <div className="source-compare-row" key={code}>
                      <span>
                        <b>{code}</b>
                      </span>
                      <Badge tone="red">{count}</Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={<CheckCircle2 size={20} />}
                  title="No errors today"
                  body="Ava is running cleanly."
                />
              )}
            </Card>

            <Card className="chart-card">
              <div className="card-heading">
                <h3>
                  <Bot size={15} /> Conversation quality · 30 days
                </h3>
              </div>
              <div className="source-compare">
                <div className="source-compare-row">
                  <span>
                    <b>AI resolution rate</b>
                  </span>
                  <Badge tone="green">
                    {percent(quality.aiResolutionRate)}
                  </Badge>
                </div>
                <div className="source-compare-row">
                  <span>
                    <b>Human takeover rate</b>
                  </span>
                  <Badge tone="gray">
                    {percent(quality.humanTakeoverRate)}
                  </Badge>
                </div>
                <div className="source-compare-row">
                  <span>
                    <b>Avg. messages / conversation</b>
                  </span>
                  <Badge tone="gray">
                    {quality.averageMessagesPerConversation}
                  </Badge>
                </div>
                <div className="source-compare-row">
                  <span>
                    <b>Booking conversion rate</b>
                  </span>
                  <Badge tone="green">
                    {percent(quality.bookingConversionRate)}
                  </Badge>
                </div>
              </div>
            </Card>
          </div>

          <h3 className="analytics-section-title">
            <MessageSquare size={15} /> Usage this billing period
          </h3>
          <div className="analytics-metrics">
            <Card>
              <span>
                <Bot size={17} />
              </span>
              <small>AI messages</small>
              <b>{usage.aiMessages.toLocaleString()}</b>
              <em>This billing period</em>
            </Card>
            <Card>
              <span>
                <MessageSquare size={17} />
              </span>
              <small>Conversations</small>
              <b>{usage.conversations.toLocaleString()}</b>
              <em>This billing period</em>
            </Card>
            <Card>
              <span>
                <Activity size={17} />
              </span>
              <small>Appointments</small>
              <b>{usage.appointments.toLocaleString()}</b>
              <em>This billing period</em>
            </Card>
            <Card>
              <span>
                <Globe size={17} />
              </span>
              <small>Widget visitors</small>
              <b>{usage.widgetVisitors.toLocaleString()}</b>
              <em>This billing period</em>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
