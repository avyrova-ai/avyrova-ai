"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Globe2,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { getWidgetSettingsAction } from "@/actions/widget-settings";
import { Button, Card, EmptyState, PageHeader } from "@/components/ui";

export function WidgetPreviewPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<Awaited<
    ReturnType<typeof getWidgetSettingsAction>
  > | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const load = useCallback(() => {
    setError("");
    getWidgetSettingsAction()
      .then(setSettings)
      .catch(() => setError("Unable to load widget configuration."));
  }, []);
  useEffect(() => {
    let cancelled = false;
    getWidgetSettingsAction()
      .then((value) => {
        if (!cancelled) setSettings(value);
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load widget configuration.");
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!settings?.enabled) return;
    const origin = window.location.origin;
    if (
      settings.allowedOrigins.length &&
      !settings.allowedOrigins.includes(origin)
    )
      return;
    document.getElementById("avyrova-widget")?.remove();
    const script = document.createElement("script");
    script.async = true;
    script.src = `/widget.js?preview=${attempt}`;
    script.dataset.business = settings.publicId;
    script.onerror = () =>
      setError("The widget runtime could not be loaded. Please retry.");
    document.body.appendChild(script);
    return () => {
      script.remove();
      document.getElementById("avyrova-widget")?.remove();
    };
  }, [settings, attempt]);

  const originAllowed = settings
    ? !settings.allowedOrigins.length ||
      settings.allowedOrigins.includes(
        typeof window === "undefined" ? "" : window.location.origin,
      )
    : false;
  return (
    <div className="page widget-preview-page">
      <PageHeader
        eyebrow="Website widget"
        title="Live widget preview"
        description="This page runs the same widget.js runtime and public API that your website will use."
        actions={
          <Button variant="secondary" onClick={() => router.push("/train-ava")}>
            <ArrowLeft size={15} />
            Back to widget settings
          </Button>
        }
      />
      {!settings && !error ? (
        <Card>
          <div className="train-empty" role="status">
            <Loader2 className="spin" size={24} />
            <p>Loading live preview…</p>
          </div>
        </Card>
      ) : error ? (
        <Card>
          <EmptyState
            icon={<AlertTriangle size={22} />}
            title="Preview unavailable"
            body={error}
            action={
              <Button
                onClick={() => {
                  load();
                  setAttempt((value) => value + 1);
                }}
              >
                <RefreshCw size={15} />
                Retry
              </Button>
            }
          />
        </Card>
      ) : !settings?.enabled ? (
        <Card>
          <EmptyState
            icon={<Globe2 size={22} />}
            title="Widget is disabled"
            body="Enable and save the widget in Train Ava before testing it."
            action={
              <Button onClick={() => router.push("/train-ava")}>
                Open widget settings
              </Button>
            }
          />
        </Card>
      ) : !originAllowed ? (
        <Card>
          <EmptyState
            icon={<AlertTriangle size={22} />}
            title="Preview origin is not approved"
            body={`Add ${typeof window === "undefined" ? "this Avyrova origin" : window.location.origin} to Approved website origins, then retry.`}
            action={
              <Button onClick={() => router.push("/train-ava")}>
                Update approved origins
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="widget-preview-host">
          <div>
            <Globe2 size={22} />
            <h3>Preview website</h3>
            <p>
              Open the Ava launcher in the corner and send a real test message.
              Conversations created here use the normal visitor session, rate
              limits, Ava runtime, and persistence flow.
            </p>
            <p className="muted-note">
              Sample question: “What services do you offer?”
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
