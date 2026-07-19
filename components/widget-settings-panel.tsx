"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Globe2,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { Button, Card, EmptyState, Input } from "@/components/ui";
import {
  getWidgetSettingsAction,
  saveWidgetSettingsAction,
} from "@/actions/widget-settings";
import { useBackend } from "@/components/backend-provider";
import { industryLabel } from "@/lib/catalog/industries";

type WidgetSettings = Awaited<ReturnType<typeof getWidgetSettingsAction>>;
type InstallTarget = "HTML" | "WordPress" | "Shopify" | "Webflow" | "Wix";

const toast = (message: string, tone: "success" | "error" = "success") =>
  window.dispatchEvent(new CustomEvent("toast", { detail: { message, tone } }));

const instructions: Record<InstallTarget, string[]> = {
  HTML: [
    "Open your site template.",
    "Paste the code before the closing </body> tag.",
    "Publish and open the page over http:// or https://.",
  ],
  WordPress: [
    "Open your theme or header/footer code plugin.",
    "Add a Custom HTML/footer script block.",
    "Paste the code, save, and clear any site cache.",
  ],
  Shopify: [
    "Go to Online Store → Themes → Edit code.",
    "Open theme.liquid.",
    "Paste the code before </body> and save.",
  ],
  Webflow: [
    "Open Project settings → Custom code.",
    "Paste the code in Footer code.",
    "Save and publish the site.",
  ],
  Wix: [
    "Open Settings → Custom code → Add custom code.",
    "Place the code in Body – end.",
    "Apply it to the desired pages and publish.",
  ],
};

export function WidgetSettingsPanel() {
  const { payload } = useBackend();
  const router = useRouter();
  const [state, setState] = useState<WidgetSettings | null>(null);
  const [origins, setOrigins] = useState("");
  const [loadError, setLoadError] = useState("");
  const [originError, setOriginError] = useState("");
  const [target, setTarget] = useState<InstallTarget>("HTML");
  const [pending, startTransition] = useTransition();

  const load = () => {
    setLoadError("");
    getWidgetSettingsAction()
      .then((value) => {
        setState(value);
        setOrigins(value.allowedOrigins.join("\n"));
      })
      .catch(() =>
        setLoadError(
          "Unable to load widget settings. Check your connection and try again.",
        ),
      );
  };
  useEffect(() => {
    let cancelled = false;
    getWidgetSettingsAction()
      .then((value) => {
        if (cancelled) return;
        setState(value);
        setOrigins(value.allowedOrigins.join("\n"));
      })
      .catch(() => {
        if (!cancelled)
          setLoadError(
            "Unable to load widget settings. Check your connection and try again.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const code = useMemo(() => {
    if (!state) return "";
    const origin =
      typeof window === "undefined"
        ? "https://app.avyrova.com"
        : window.location.origin;
    return `<script async src="${origin}/widget.js" data-business="${state.publicId}"></script>`;
  }, [state]);

  if (loadError)
    return (
      <Card className="train-panel">
        <EmptyState
          icon={<Globe2 size={24} />}
          title="Widget settings unavailable"
          body={loadError}
          action={<Button onClick={load}>Retry</Button>}
        />
      </Card>
    );
  if (!state)
    return (
      <Card className="train-panel">
        <div className="train-empty" role="status">
          <Loader2 className="spin" size={24} />
          <p>Loading website widget settings…</p>
        </div>
      </Card>
    );

  const industry = industryLabel(
    payload?.training.profile.industry ?? "other",
    payload?.training.profile.industryCustomName,
  );
  const samplePrompt = /fitness|gym|training|martial/i.test(industry)
    ? "What classes do you offer for beginners?"
    : /dental|medical|health/i.test(industry)
      ? "Can I book a consultation this week?"
      : `What services does ${payload?.training.profile.name ?? "this business"} offer?`;
  const parsedOrigins = origins
    .split(/\n|,/)
    .map((value) => value.trim())
    .filter(Boolean);
  const currentOrigin =
    typeof window === "undefined" ? "" : window.location.origin;
  const previewApproved =
    parsedOrigins.length === 0 || parsedOrigins.includes(currentOrigin);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast("Embed code copied to clipboard.");
    } catch {
      toast(
        "Unable to copy the embed code. Select it manually and copy.",
        "error",
      );
    }
  };
  const save = () =>
    startTransition(async () => {
      setOriginError("");
      try {
        await saveWidgetSettingsAction({
          ...state,
          allowedOrigins: parsedOrigins,
        });
        setState({ ...state, allowedOrigins: parsedOrigins });
        toast("Widget settings saved.");
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Unable to save widget settings.";
        if (/origin|website|local files/i.test(message))
          setOriginError(message);
        toast(message, "error");
      }
    });

  return (
    <Card className="train-panel widget-setup-panel">
      <div className="train-section-intro">
        <span>
          <Globe2 size={20} />
        </span>
        <div>
          <h3>Website widget</h3>
          <p>
            Install the real Ava runtime on your website and test it safely
            inside Avyrova.
          </p>
        </div>
        <span
          className={`widget-status ${state.enabled ? "enabled" : "disabled"}`}
        >
          <i />
          {state.enabled ? "Enabled" : "Disabled"}
        </span>
      </div>

      <div className="train-form widget-config-grid">
        <label className="full check">
          <input
            type="checkbox"
            checked={state.enabled}
            onChange={(event) =>
              setState({ ...state, enabled: event.target.checked })
            }
          />{" "}
          Enable Ava website widget
        </label>
        <label className="full">
          <span>Welcome message</span>
          <textarea
            rows={3}
            value={state.welcomeMessage}
            onChange={(event) =>
              setState({ ...state, welcomeMessage: event.target.value })
            }
          />
          <small>
            Suggested for {industry}: “{samplePrompt}”
          </small>
        </label>
        <label>
          <span>Brand color</span>
          <span className="widget-color-control">
            <Input
              aria-label="Widget color"
              type="color"
              value={state.color}
              onChange={(event) =>
                setState({ ...state, color: event.target.value })
              }
            />
            <code>{state.color.toUpperCase()}</code>
          </span>
        </label>
        <label>
          <span>Position</span>
          <select
            value={state.position}
            onChange={(event) =>
              setState({
                ...state,
                position: event.target.value as WidgetSettings["position"],
              })
            }
          >
            <option value="bottom-right">Bottom right</option>
            <option value="bottom-left">Bottom left</option>
          </select>
        </label>
        <label>
          <span>Launcher label</span>
          <Input
            value={state.launcherLabel}
            maxLength={60}
            onChange={(event) =>
              setState({ ...state, launcherLabel: event.target.value })
            }
          />
        </label>
        <label>
          <span>Widget size</span>
          <select
            value={state.size}
            onChange={(event) =>
              setState({
                ...state,
                size: event.target.value as WidgetSettings["size"],
              })
            }
          >
            <option value="compact">Compact</option>
            <option value="standard">Standard</option>
            <option value="large">Large</option>
          </select>
        </label>

        <label className="full">
          <span>Approved website origins</span>
          <textarea
            rows={4}
            value={origins}
            onChange={(event) => {
              setOrigins(event.target.value);
              setOriginError("");
            }}
            placeholder="https://www.example.com"
            aria-invalid={Boolean(originError)}
          />
          <small>
            One origin per line, including https://. Paths are not allowed. For
            local testing use http://localhost:3000 or the hosted preview
            below—never file://.
          </small>
          {originError && (
            <em className="form-error" role="alert">
              {originError}
            </em>
          )}
        </label>
        <div
          className={`origin-feedback full ${previewApproved ? "approved" : "warning"}`}
        >
          <ShieldCheck size={16} />
          <span>
            {parsedOrigins.length === 0
              ? "No origin restriction is configured. Add your production domain before publishing."
              : previewApproved
                ? "This Avyrova origin is approved for live preview."
                : "Add this Avyrova origin to preview the live widget here."}
          </span>
        </div>

        <div className="full widget-installation">
          <div
            className="widget-install-tabs"
            role="tablist"
            aria-label="Installation platform"
          >
            {(Object.keys(instructions) as InstallTarget[]).map((name) => (
              <button
                type="button"
                role="tab"
                aria-selected={target === name}
                className={target === name ? "active" : ""}
                onClick={() => setTarget(name)}
                key={name}
              >
                {name}
              </button>
            ))}
          </div>
          <ol>
            {instructions[target].map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <div className="code-block">
            <pre>{code}</pre>
            <Button type="button" variant="secondary" onClick={copyCode}>
              <Copy size={15} />
              Copy embed code
            </Button>
          </div>
        </div>

        <div className="form-actions full widget-actions">
          <Button
            type="button"
            variant="secondary"
            disabled={!state.enabled || !previewApproved}
            onClick={() => router.push("/widget-preview")}
          >
            Open live preview <ExternalLink size={15} />
          </Button>
          <Button type="button" disabled={pending} onClick={save}>
            {pending ? (
              <>
                <Loader2 className="spin" size={15} />
                Saving…
              </>
            ) : (
              <>
                <Check size={15} />
                Save widget settings
              </>
            )}
          </Button>
        </div>
        {!state.enabled && (
          <small className="full disabled-reason">
            Enable and save the widget before opening the live runtime preview.
          </small>
        )}
      </div>
    </Card>
  );
}
