"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useActionState, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  AlertCircle,
  ArrowRight,
  Bot,
  Building2,
  Check,
  Clock3,
  LoaderCircle,
  MessageSquare,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { createWorkspaceAction } from "@/actions/workspace";
import { Badge, Button, Field, Input } from "@/components/ui";
import { IndustryPicker } from "@/components/industry-picker";
import {
  countryOptions,
  currencyOptions,
  localizationDefaults,
  timezoneOptions,
} from "@/lib/localization";

function Submit() {
  const { pending } = useFormStatus();
  return (
    <Button
      className="onboarding-submit"
      type="submit"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? (
        <>
          <LoaderCircle className="auth-spinner" size={17} />
          Creating your workspace…
        </>
      ) : (
        <>
          Create workspace
          <ArrowRight size={17} />
        </>
      )}
    </Button>
  );
}

export function OnboardingForm() {
  const [state, action] = useActionState(createWorkspaceAction, {});
  const [industry, setIndustry] = useState("other"),
    [customIndustry, setCustomIndustry] = useState("");
  const [localization, setLocalization] = useState(localizationDefaults("PK"));
  const countries = useMemo(
    () => countryOptions(localization.locale),
    [localization.locale],
  );
  const currencies = useMemo(
    () => currencyOptions(localization.locale),
    [localization.locale],
  );
  const timezones = useMemo(() => timezoneOptions(), []);

  return (
    <main className="onboarding-page">
      <header className="onboarding-topbar">
        <Link
          href="/onboarding"
          className="auth-logo"
          aria-label="Avyrova onboarding"
        >
          <span className="logo-mark">
            <MessageSquare size={19} />
            <Sparkles size={10} />
          </span>
          <span>
            <b>Avyrova</b>
            <small>Workspace setup</small>
          </span>
        </Link>
        <Badge tone="green">
          <ShieldCheck size={13} />
          Secure setup
        </Badge>
      </header>
      <div className="onboarding-layout">
        <aside className="onboarding-guide">
          <Badge tone="green">
            <Sparkles size={12} />
            Final setup step
          </Badge>
          <h2>Give Ava a place to work.</h2>
          <p>
            Your workspace keeps customers, conversations, and team access
            securely separated from every other business.
          </p>
          <div className="onboarding-steps">
            <SetupStep
              icon={<Check size={15} />}
              label="Account created"
              complete
            />
            <SetupStep
              icon={<Building2 size={15} />}
              label="Create workspace"
              active
            />
            <SetupStep icon={<Bot size={15} />} label="Meet Ava" />
          </div>
          <div className="onboarding-guide-note">
            <Clock3 size={17} />
            <span>
              <b>About one minute</b>
              <small>
                You’ll choose any starter services in the next step.
              </small>
            </span>
          </div>
        </aside>
        <motion.section
          className="onboarding-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
        >
          <span className="onboarding-icon">
            <Building2 size={24} />
          </span>
          <div className="onboarding-heading">
            <span>Workspace details</span>
            <h1>Create your business workspace</h1>
            <p>
              Use the name customers recognize. You can update these details
              later.
            </p>
          </div>
          <form action={action} className="onboarding-form">
            <Field label="Business name">
              <Input
                name="name"
                required
                minLength={2}
                autoComplete="organization"
                placeholder="Avyrova Home Services"
                onChange={(event) => {
                  const slug = event.currentTarget.form?.elements.namedItem(
                    "slug",
                  ) as HTMLInputElement | null;
                  if (slug && !slug.dataset.edited)
                    slug.value = event.target.value
                      .toLowerCase()
                      .replace(/[^a-z0-9]+/g, "-")
                      .replace(/^-|-$/g, "");
                }}
              />
            </Field>
            <Field label="Workspace URL">
              <div className="slug-field">
                <span>avyrova.app/</span>
                <Input
                  name="slug"
                  required
                  minLength={3}
                  data-edited=""
                  placeholder="your-business"
                  onInput={(event) =>
                    (event.currentTarget.dataset.edited = "true")
                  }
                />
              </div>
            </Field>
            <input type="hidden" name="industry" value={industry} />
            <input
              type="hidden"
              name="industryCustomName"
              value={customIndustry}
            />
            <input type="hidden" name="locale" value={localization.locale} />
            <Field label="Industry">
              <IndustryPicker
                value={industry}
                customValue={customIndustry}
                onChange={(value, custom) => {
                  setIndustry(value);
                  setCustomIndustry(custom);
                }}
              />
            </Field>
            <div className="form-row">
              <Field label="Country">
                <select
                  name="countryCode"
                  value={localization.countryCode}
                  onChange={(event) =>
                    setLocalization(localizationDefaults(event.target.value))
                  }
                >
                  {countries.map((option) => (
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
                  name="currencyCode"
                  value={localization.currencyCode}
                  onChange={(event) =>
                    setLocalization((current) => ({
                      ...current,
                      currencyCode: event.target.value,
                    }))
                  }
                >
                  {currencies.map((option) => (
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
            <Field label="Time zone">
              <select
                name="timezone"
                value={localization.timezone}
                onChange={(event) =>
                  setLocalization((current) => ({
                    ...current,
                    timezone: event.target.value,
                  }))
                }
              >
                {timezones.map((timezone) => (
                  <option key={timezone}>{timezone}</option>
                ))}
              </select>
            </Field>
            {state?.error && (
              <motion.div
                className="form-alert error"
                role="alert"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <AlertCircle size={17} />
                <span>{state.error}</span>
              </motion.div>
            )}
            <div className="onboarding-summary">
              <Summary text="30-day Growth trial" />
              <Summary text="2,000 AI conversations" />
              <Summary text="Industry-aware setup with optional templates" />
            </div>
            <Submit />
            <p className="onboarding-footnote">
              <ShieldCheck size={14} />
              Your workspace is protected by organization-level access controls.
            </p>
          </form>
        </motion.section>
      </div>
    </main>
  );
}

function SetupStep({
  icon,
  label,
  complete = false,
  active = false,
}: {
  icon: React.ReactNode;
  label: string;
  complete?: boolean;
  active?: boolean;
}) {
  return (
    <div
      className={`setup-step ${complete ? "complete" : ""} ${active ? "active" : ""}`}
    >
      <span>{icon}</span>
      <b>{label}</b>
      {active && <small>Current</small>}
    </div>
  );
}

function Summary({ text }: { text: string }) {
  return (
    <span>
      <i>
        <Check size={13} />
      </i>
      {text}
    </span>
  );
}
