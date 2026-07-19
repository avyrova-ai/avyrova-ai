/* Draft state intentionally resynchronizes after a server refresh. */
/* eslint-disable react-hooks/set-state-in-effect */
"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  BookOpen,
  BriefcaseBusiness,
  CalendarClock,
  Check,
  Copy,
  FileText,
  Globe2,
  HelpCircle,
  MessageSquare,
  PartyPopper,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge, Button, Card, Input, TimeInput } from "@/components/ui";
import {
  ONBOARDING_STEPS,
  REQUIRED_ONBOARDING_STEPS,
  onboardingProgress,
  type OnboardingStatus,
  type OnboardingStep,
} from "@/lib/onboarding";
import {
  completeOnboardingStepAction,
  setOnboardingStepAction,
} from "@/actions/onboarding";
import {
  replaceBusinessAvailabilityAction,
  saveBusinessFaqAction,
  saveBusinessPolicyAction,
  saveBusinessProfileAction,
  testAvaTrainingAction,
} from "@/actions/train-ava";
import {
  createServiceAction,
  deleteServiceAction,
  updateServiceAction,
} from "@/actions/data";
import { createKnowledgeDocumentAction } from "@/actions/knowledge-documents";
import { saveWidgetSettingsAction } from "@/actions/widget-settings";
import { IndustryPicker } from "@/components/industry-picker";
import {
  countryOptions,
  currencyOptions,
  formatCurrency,
  timezoneOptions,
} from "@/lib/localization";
import {
  faqExamplesFor,
  serviceCategoriesFor,
  serviceTemplatesFor,
  type PricingType,
} from "@/lib/catalog/industries";

export interface OnboardingWizardData {
  status: OnboardingStatus;
  profile: {
    name: string;
    description: string;
    industry: string;
    industryCustomName: string;
    location: string;
    phone: string;
    website: string;
    tone: "friendly" | "professional" | "casual";
    countryCode: string;
    currencyCode: string;
    locale: string;
    timezone: string;
  };
  services: Array<{
    id: string;
    name: string;
    category: string;
    description: string;
    price: number;
    pricingType: PricingType;
    customPriceLabel?: string;
    durationMinutes: number;
    active: boolean;
    bookingEnabled: boolean;
  }>;
  availability: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
  }>;
  knowledge: { faqs: number; policies: number; documents: number };
  widget: {
    enabled: boolean;
    welcomeMessage: string;
    color: string;
    position: "bottom-right" | "bottom-left";
    launcherLabel: string;
    size: "compact" | "standard" | "large";
    allowedOrigins: string[];
    publicId: string;
  };
}

const stepMeta: Record<
  OnboardingStep,
  { label: string; hint: string; icon: typeof Bot; skippable: boolean }
> = {
  business_profile: {
    label: "Business profile",
    hint: "Tell Ava who you are",
    icon: BriefcaseBusiness,
    skippable: false,
  },
  services: {
    label: "Services",
    hint: "What customers can book",
    icon: Sparkles,
    skippable: false,
  },
  availability: {
    label: "Availability",
    hint: "Your business hours",
    icon: CalendarClock,
    skippable: false,
  },
  knowledge: {
    label: "Knowledge",
    hint: "How Ava should answer",
    icon: BookOpen,
    skippable: true,
  },
  test_ava: {
    label: "Test Ava",
    hint: "Try a customer question",
    icon: Bot,
    skippable: true,
  },
  widget_setup: {
    label: "Widget setup",
    hint: "Put Ava on your website",
    icon: Globe2,
    skippable: false,
  },
};

const notify = (message: string, tone: "success" | "error" = "success") =>
  window.dispatchEvent(new CustomEvent("toast", { detail: { message, tone } }));
const errorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";

export function OnboardingWizard({ data }: { data: OnboardingWizardData }) {
  const router = useRouter();
  const initialStep = (ONBOARDING_STEPS as readonly string[]).includes(
    data.status.currentStep,
  )
    ? (data.status.currentStep as OnboardingStep)
    : "business_profile";
  const [status, setStatus] = useState(data.status);
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [celebrating, setCelebrating] = useState(
    data.status.currentStep === "completed" || Boolean(data.status.completedAt),
  );
  const [pending, start] = useTransition();
  const progress = onboardingProgress(status);
  const stepIndex = ONBOARDING_STEPS.indexOf(step);

  // Completing the last remaining required step triggers a server rerender of
  // /onboarding, which redirects completed workspaces to the dashboard. Stage the
  // celebrate flag in the URL ahead of time so that rerender shows 🎉 instead.
  const remainingRequired = REQUIRED_ONBOARDING_STEPS.filter(
    (required) => !status.completedSteps.includes(required),
  );
  const finalRequiredStep =
    remainingRequired.length === 1 ? remainingRequired[0] : null;
  useEffect(() => {
    if (finalRequiredStep && finalRequiredStep === step)
      router.replace("/onboarding?celebrate=1", { scroll: false });
  }, [finalRequiredStep, step, router]);

  const goTo = (target: OnboardingStep) => {
    setStep(target);
    start(async () => {
      try {
        setStatus(await setOnboardingStepAction(target));
      } catch {
        /* navigation persistence is best-effort */
      }
    });
  };
  const complete = (completed: OnboardingStep) =>
    start(async () => {
      try {
        const next = await completeOnboardingStepAction(completed);
        setStatus(next);
        // Refreshing after completion would rerun the server page, which redirects
        // to the dashboard and skips the celebration screen.
        if (next.completedAt) {
          setCelebrating(true);
          return;
        }
        router.refresh();
        setStep(
          (ONBOARDING_STEPS as readonly string[]).includes(next.currentStep)
            ? (next.currentStep as OnboardingStep)
            : "widget_setup",
        );
      } catch (error) {
        notify(errorMessage(error), "error");
      }
    });

  if (celebrating)
    return (
      <main className="onboarding-page setup-wizard-page">
        <WizardTopbar progress={100} />
        <section className="wizard-celebrate">
          <span className="celebrate-icon">
            <PartyPopper size={30} />
          </span>
          <h1>🎉 Ava is Live!</h1>
          <p>
            Your AI receptionist is trained, scheduled, and ready to answer
            customers. Every lead answered, every opportunity captured.
          </p>
          <div className="celebrate-summary">
            <span>
              <Check size={14} /> Business profile trained
            </span>
            <span>
              <Check size={14} /> Services &amp; availability configured
            </span>
            <span>
              <Check size={14} /> Website widget ready to embed
            </span>
          </div>
          <Button onClick={() => router.push("/dashboard")}>
            Go to dashboard <ArrowRight size={16} />
          </Button>
        </section>
      </main>
    );

  return (
    <main className="onboarding-page setup-wizard-page">
      <WizardTopbar progress={progress} />
      <header className="wizard-welcome">
        <h1>Welcome to Avyrova 👋</h1>
        <p>
          Let’s get Ava ready for your business. About five minutes — you can
          come back any time.
        </p>
      </header>
      <div className="wizard-shell">
        <nav className="wizard-steps" aria-label="Setup steps">
          <ol>
            {ONBOARDING_STEPS.map((id, index) => {
              const meta = stepMeta[id];
              const done = status.completedSteps.includes(id);
              const current = step === id;
              const Icon = meta.icon;
              return (
                <li key={id}>
                  <button
                    className={`wizard-step ${current ? "active" : ""} ${done ? "done" : ""}`}
                    aria-current={current ? "step" : undefined}
                    aria-label={`${meta.label}: ${done ? "completed" : current ? "current step" : "upcoming"}`}
                    disabled={!done && !current}
                    onClick={() => done && goTo(id)}
                  >
                    <span className="wizard-step-mark">
                      {done ? <Check size={14} /> : index + 1}
                    </span>
                    <span className="wizard-step-copy">
                      <b>
                        <Icon size={14} /> {meta.label}
                      </b>
                      <small>{meta.hint}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div
            className="wizard-progress"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Setup progress"
          >
            <div className="wizard-progress-track">
              {ONBOARDING_STEPS.map((id) => (
                <i
                  key={id}
                  className={status.completedSteps.includes(id) ? "filled" : ""}
                />
              ))}
            </div>
            <small>{progress}% complete</small>
          </div>
        </nav>
        <section className="wizard-panel">
          {step === "business_profile" && (
            <ProfileStep
              profile={data.profile}
              pending={pending}
              onSave={(values) =>
                start(async () => {
                  try {
                    await saveBusinessProfileAction(values);
                    notify("Business profile saved.");
                    complete("business_profile");
                  } catch (error) {
                    notify(errorMessage(error), "error");
                  }
                })
              }
            />
          )}
          {step === "services" && (
            <ServicesStep
              services={data.services}
              industry={data.profile.industry}
              currency={data.profile.currencyCode}
              locale={data.profile.locale}
              pending={pending}
              onRefresh={() => router.refresh()}
              onContinue={() => complete("services")}
            />
          )}
          {step === "availability" && (
            <AvailabilityStep
              availability={data.availability}
              pending={pending}
              onSave={(windows) =>
                start(async () => {
                  try {
                    await replaceBusinessAvailabilityAction(windows);
                    notify("Business hours saved.");
                    complete("availability");
                  } catch (error) {
                    notify(errorMessage(error), "error");
                  }
                })
              }
            />
          )}
          {step === "knowledge" && (
            <KnowledgeStep
              counts={data.knowledge}
              industry={data.profile.industry}
              pending={pending}
              onContinue={() => complete("knowledge")}
            />
          )}
          {step === "test_ava" && (
            <TestAvaStep
              pending={pending}
              onContinue={() => complete("test_ava")}
            />
          )}
          {step === "widget_setup" && (
            <WidgetStep
              widget={data.widget}
              businessName={data.profile.name}
              pending={pending}
              onFinish={(enabled) =>
                start(async () => {
                  try {
                    await saveWidgetSettingsAction({ ...data.widget, enabled });
                    complete("widget_setup");
                  } catch (error) {
                    notify(errorMessage(error), "error");
                  }
                })
              }
            />
          )}
          <footer className="wizard-actions">
            <div>
              {stepIndex > 0 && (
                <Button
                  variant="secondary"
                  disabled={pending}
                  onClick={() => goTo(ONBOARDING_STEPS[stepIndex - 1])}
                >
                  <ArrowLeft size={15} /> Back
                </Button>
              )}
            </div>
            <div>
              {stepMeta[step].skippable && (
                <button
                  className="text-button"
                  disabled={pending}
                  onClick={() =>
                    stepIndex < ONBOARDING_STEPS.length - 1
                      ? goTo(ONBOARDING_STEPS[stepIndex + 1])
                      : undefined
                  }
                >
                  Skip for now
                </button>
              )}
            </div>
          </footer>
        </section>
      </div>
    </main>
  );
}

function WizardTopbar({ progress }: { progress: number }) {
  return (
    <header className="onboarding-topbar">
      <div className="auth-logo">
        <span className="logo-mark">
          <MessageSquare size={19} />
          <Sparkles size={10} />
        </span>
        <span>
          <b>Avyrova</b>
          <small>Ava setup</small>
        </span>
      </div>
      <Badge tone="green">
        <ShieldCheck size={13} />
        {progress}% complete
      </Badge>
    </header>
  );
}

function StepIntro({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof Bot;
  title: string;
  description: string;
}) {
  return (
    <div className="train-section-intro wizard-intro">
      <span>
        <Icon size={20} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  );
}

function ProfileStep({
  profile,
  pending,
  onSave,
}: {
  profile: OnboardingWizardData["profile"];
  pending: boolean;
  onSave: (values: OnboardingWizardData["profile"]) => void;
}) {
  const [form, setForm] = useState(profile);
  useEffect(() => setForm(profile), [profile]);
  const field = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  return (
    <Card className="train-panel">
      <StepIntro
        icon={BriefcaseBusiness}
        title="Tell Ava about your business"
        description="This is the identity Ava uses in every customer conversation."
      />
      <form
        className="train-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(form);
        }}
      >
        <label>
          <span>Business name</span>
          <Input
            value={form.name}
            onChange={(e) => field("name", e.target.value)}
            required
            minLength={2}
          />
        </label>
        <label className="full">
          <span>Industry</span>
          <IndustryPicker
            value={form.industry}
            customValue={form.industryCustomName}
            onChange={(industry, industryCustomName) =>
              setForm((current) => ({
                ...current,
                industry,
                industryCustomName,
              }))
            }
          />
        </label>
        <label className="full">
          <span>Description</span>
          <textarea
            rows={4}
            value={form.description}
            onChange={(e) => field("description", e.target.value)}
            placeholder="Friendly and professional home repair company serving Dallas."
          />
          <small>
            What you do, who you serve, and what makes you different.
          </small>
        </label>
        <label>
          <span>Country</span>
          <select
            value={form.countryCode}
            onChange={(e) => field("countryCode", e.target.value)}
          >
            {countryOptions(form.locale).map((option) => (
              <option
                key={option.value}
                value={option.value}
                suppressHydrationWarning
              >
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Currency</span>
          <select
            value={form.currencyCode}
            onChange={(e) => field("currencyCode", e.target.value)}
          >
            {currencyOptions(form.locale).map((option) => (
              <option
                key={option.value}
                value={option.value}
                suppressHydrationWarning
              >
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="full">
          <span>Timezone</span>
          <select
            value={form.timezone}
            onChange={(e) => field("timezone", e.target.value)}
          >
            {timezoneOptions().map((timezone) => (
              <option key={timezone}>{timezone}</option>
            ))}
          </select>
        </label>
        <label>
          <span>Location / service area</span>
          <Input
            value={form.location}
            onChange={(e) => field("location", e.target.value)}
          />
        </label>
        <label>
          <span>Phone</span>
          <Input
            type="tel"
            value={form.phone}
            onChange={(e) => field("phone", e.target.value)}
          />
        </label>
        <label className="full">
          <span>Website</span>
          <Input
            type="url"
            value={form.website}
            onChange={(e) => field("website", e.target.value)}
            placeholder="https://"
          />
        </label>
        <fieldset className="full tone-choice">
          <legend>Business tone</legend>
          {(["friendly", "professional", "casual"] as const).map((tone) => (
            <button
              type="button"
              key={tone}
              className={form.tone === tone ? "active" : ""}
              onClick={() => setForm((current) => ({ ...current, tone }))}
            >
              <b>{tone[0].toUpperCase() + tone.slice(1)}</b>
              <small>
                {tone === "friendly"
                  ? "Warm, reassuring, and approachable"
                  : tone === "professional"
                    ? "Clear, polished, and dependable"
                    : "Relaxed, natural, and conversational"}
              </small>
            </button>
          ))}
        </fieldset>
        <div className="form-actions full">
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save and continue"} <ArrowRight size={15} />
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ServicesStep({
  services,
  industry,
  currency,
  locale,
  pending,
  onRefresh,
  onContinue,
}: {
  services: OnboardingWizardData["services"];
  industry: string;
  currency: string;
  locale: string;
  pending: boolean;
  onRefresh: () => void;
  onContinue: () => void;
}) {
  const categories = serviceCategoriesFor(industry),
    templates = serviceTemplatesFor(industry);
  const [draft, setDraft] = useState({
    id: "",
    name: "",
    category: categories[0] ?? "General",
    description: "",
    price: "",
    pricingType: "starting_from" as PricingType,
    customPriceLabel: "",
    duration: "60",
    active: true,
    bookingEnabled: true,
  });
  const [adding, setAdding] = useState(services.length === 0);
  const [saving, startSaving] = useTransition();
  const save = () =>
    startSaving(async () => {
      try {
        const values = {
          name: draft.name,
          category: draft.category,
          description: draft.description,
          starting_price: Number(draft.price || 0),
          pricing_type: draft.pricingType,
          custom_price_label:
            draft.pricingType === "custom"
              ? draft.customPriceLabel || null
              : null,
          duration_minutes: Number(draft.duration),
          active: draft.active,
          booking_enabled: draft.bookingEnabled,
        };
        if (draft.id) await updateServiceAction(draft.id, values);
        else await createServiceAction(values);
        notify("Service saved.");
        setDraft({
          id: "",
          name: "",
          category: categories[0] ?? "General",
          description: "",
          price: "",
          pricingType: "starting_from",
          customPriceLabel: "",
          duration: "60",
          active: true,
          bookingEnabled: true,
        });
        setAdding(false);
        onRefresh();
      } catch (error) {
        notify(errorMessage(error), "error");
      }
    });
  return (
    <Card className="train-panel">
      <StepIntro
        icon={Sparkles}
        title="Choose your services"
        description="Add recommended services or create your own. Nothing is added automatically."
      />
      {!services.length && templates.length > 0 && (
        <div className="template-choices">
          <h4>Recommended for your industry</h4>
          <div>
            {templates.map((template) => (
              <button
                key={template.name}
                onClick={() => {
                  setDraft({
                    id: "",
                    name: template.name,
                    category: template.category,
                    description: template.description,
                    price: String(template.price),
                    pricingType: template.pricingType,
                    customPriceLabel: "",
                    duration: String(template.durationMinutes),
                    active: true,
                    bookingEnabled: true,
                  });
                  setAdding(true);
                }}
              >
                <Sparkles size={14} />
                <span>
                  <b>{template.name}</b>
                  <small>
                    {template.category} · {template.durationMinutes} min
                  </small>
                </span>
              </button>
            ))}
          </div>
          <small>Select a template to review it before saving.</small>
        </div>
      )}
      <div className="train-list">
        {services.map((service) => (
          <article key={service.id}>
            <div className="list-icon">
              <Sparkles size={17} />
            </div>
            <div className="list-copy">
              <div>
                <h4>{service.name}</h4>
                <Badge tone={service.active ? "green" : "gray"}>
                  {service.active ? "Active" : "Inactive"}
                </Badge>
                {service.bookingEnabled && <Badge tone="blue">Bookable</Badge>}
              </div>
              <small>
                {service.category} · {service.durationMinutes} minutes
              </small>
            </div>
            <strong>
              {service.pricingType === "custom"
                ? service.customPriceLabel || "Contact us"
                : formatCurrency(service.price, currency, locale)}
            </strong>
            <button
              className="text-button"
              onClick={() => {
                setDraft({
                  id: service.id,
                  name: service.name,
                  category: service.category,
                  description: service.description,
                  price: String(service.price),
                  pricingType: service.pricingType,
                  customPriceLabel: service.customPriceLabel ?? "",
                  duration: String(service.durationMinutes),
                  active: service.active,
                  bookingEnabled: service.bookingEnabled,
                });
                setAdding(true);
              }}
            >
              Edit
            </button>
            <button
              className="danger-icon"
              aria-label={`Delete ${service.name}`}
              onClick={() =>
                confirm(`Delete ${service.name}?`) &&
                startSaving(async () => {
                  try {
                    await deleteServiceAction(service.id);
                    notify("Service deleted.");
                    onRefresh();
                  } catch (error) {
                    notify(errorMessage(error), "error");
                  }
                })
              }
            >
              <Trash2 size={15} />
            </button>
          </article>
        ))}
      </div>
      {adding ? (
        <div className="train-form compact wizard-service-form">
          <label>
            <span>Service name</span>
            <Input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="AC Repair"
              required
            />
          </label>
          <label>
            <span>Category</span>
            <Input
              list="recommended-service-categories"
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            />
            <datalist id="recommended-service-categories">
              {categories.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </datalist>
            <small>Choose a recommendation or type your own.</small>
          </label>
          <label>
            <span>Pricing type</span>
            <select
              value={draft.pricingType}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  pricingType: e.target.value as PricingType,
                })
              }
            >
              <option value="fixed">Fixed price</option>
              <option value="starting_from">Starting from</option>
              <option value="per_session">Per session</option>
              <option value="per_hour">Per hour</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom / contact us</option>
            </select>
          </label>
          {draft.pricingType === "custom" ? (
            <label>
              <span>Price label</span>
              <Input
                value={draft.customPriceLabel}
                onChange={(e) =>
                  setDraft({ ...draft, customPriceLabel: e.target.value })
                }
                placeholder="Contact us"
              />
            </label>
          ) : (
            <label>
              <span>Price ({currency})</span>
              <Input
                type="number"
                min="0"
                value={draft.price}
                onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                placeholder="150"
                required
              />
            </label>
          )}
          <label>
            <span>Duration (minutes)</span>
            <Input
              type="number"
              min="1"
              value={draft.duration}
              onChange={(e) => setDraft({ ...draft, duration: e.target.value })}
              required
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.bookingEnabled}
              onChange={(e) =>
                setDraft({ ...draft, bookingEnabled: e.target.checked })
              }
            />{" "}
            Booking enabled
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(e) => setDraft({ ...draft, active: e.target.checked })}
            />{" "}
            Active
          </label>
          <label className="full">
            <span>Description</span>
            <textarea
              rows={2}
              value={draft.description}
              onChange={(e) =>
                setDraft({ ...draft, description: e.target.value })
              }
              placeholder="Describe what customers receive."
            />
          </label>
          <div className="form-actions full">
            {services.length > 0 && (
              <button className="text-button" onClick={() => setAdding(false)}>
                Cancel
              </button>
            )}
            <Button
              onClick={save}
              disabled={
                saving ||
                draft.name.trim().length < 2 ||
                draft.description.trim().length < 10
              }
            >
              {saving ? "Saving…" : "Save service"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="wizard-inline-add">
          <button className="text-button" onClick={() => setAdding(true)}>
            <Plus size={14} /> Add another service
          </button>
        </div>
      )}
      <div className="wizard-step-continue">
        <Button
          disabled={pending || !services.some((service) => service.active)}
          onClick={onContinue}
        >
          {pending ? "Saving…" : "Save and continue"} <ArrowRight size={15} />
        </Button>
        {!services.some((service) => service.active) && (
          <small>
            Add at least one active service so Ava can help customers.
          </small>
        )}
      </div>
    </Card>
  );
}

const dayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
const weekdayDefault = [1, 2, 3, 4, 5].map((dayOfWeek) => ({
  dayOfWeek,
  startTime: "09:00",
  endTime: "17:00",
}));
function AvailabilityStep({
  availability,
  pending,
  onSave,
}: {
  availability: OnboardingWizardData["availability"];
  pending: boolean;
  onSave: (
    windows: Array<{ dayOfWeek: number; startTime: string; endTime: string }>,
  ) => void;
}) {
  const [windows, setWindows] = useState(
    availability.length
      ? availability.map(({ dayOfWeek, startTime, endTime }) => ({
          dayOfWeek,
          startTime,
          endTime,
        }))
      : weekdayDefault,
  );
  const copy = (
      days: number[],
      source: Array<{ dayOfWeek: number; startTime: string; endTime: string }>,
    ) =>
      setWindows((current) => [
        ...current.filter((row) => !days.includes(row.dayOfWeek)),
        ...days.flatMap((day) =>
          source.map((row) => ({ ...row, dayOfWeek: day })),
        ),
      ]),
    monday = windows.filter((row) => row.dayOfWeek === 1);
  return (
    <Card className="train-panel">
      <StepIntro
        icon={CalendarClock}
        title="Set your business hours"
        description="Ava only offers appointment times inside these hours. We started you with Monday–Friday, 9 AM–5 PM — adjust anything, and fine-tune later in Train Ava."
      />
      <div className="schedule-tools">
        <Button
          variant="secondary"
          disabled={!monday.length}
          onClick={() => copy([1, 2, 3, 4, 5], monday)}
        >
          Copy Monday to weekdays
        </Button>
        <Button
          variant="secondary"
          disabled={!monday.length}
          onClick={() => copy([0, 1, 2, 3, 4, 5, 6], monday)}
        >
          Apply to all days
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            copy(
              [1, 2, 3, 4, 5],
              [{ dayOfWeek: 1, startTime: "09:00", endTime: "17:00" }],
            )
          }
        >
          Open weekdays
        </Button>
      </div>
      <div className="schedule-list">
        {dayNames.map((day, dayOfWeek) => {
          const rows = windows.filter(
            (window) => window.dayOfWeek === dayOfWeek,
          );
          return (
            <div className="schedule-day" key={day}>
              <div>
                <b>{day}</b>
                <small>
                  {rows.length
                    ? `${rows.length} window${rows.length > 1 ? "s" : ""}`
                    : "Closed"}
                </small>
              </div>
              <div className="schedule-windows">
                {rows.map((row, index) => (
                  <div key={`${day}-${index}`}>
                    <TimeInput
                      value={row.startTime}
                      onChange={(e) =>
                        setWindows((current) =>
                          current.map((window) =>
                            window === row
                              ? { ...window, startTime: e.target.value }
                              : window,
                          ),
                        )
                      }
                      aria-label={`${day} opening time`}
                    />
                    <span>to</span>
                    <TimeInput
                      value={row.endTime}
                      onChange={(e) =>
                        setWindows((current) =>
                          current.map((window) =>
                            window === row
                              ? { ...window, endTime: e.target.value }
                              : window,
                          ),
                        )
                      }
                      aria-label={`${day} closing time`}
                    />
                    <button
                      aria-label={`Remove ${day} hours`}
                      onClick={() =>
                        setWindows((current) =>
                          current.filter((window) => window !== row),
                        )
                      }
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
                <button
                  className="add-window"
                  onClick={() =>
                    setWindows((current) => [
                      ...current,
                      { dayOfWeek, startTime: "09:00", endTime: "17:00" },
                    ])
                  }
                >
                  <Plus size={14} /> Add hours
                </button>
                {rows.length > 0 && (
                  <button
                    className="text-button danger"
                    onClick={() =>
                      setWindows((current) =>
                        current.filter((row) => row.dayOfWeek !== dayOfWeek),
                      )
                    }
                  >
                    Clear day
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="wizard-step-continue">
        <Button
          disabled={pending || windows.length === 0}
          onClick={() => onSave(windows)}
        >
          {pending ? "Saving…" : "Save and continue"} <ArrowRight size={15} />
        </Button>
        {windows.length === 0 && (
          <small>Open at least one day so Ava can offer appointments.</small>
        )}
      </div>
    </Card>
  );
}

function KnowledgeStep({
  counts,
  industry,
  pending,
  onContinue,
}: {
  counts: OnboardingWizardData["knowledge"];
  industry: string;
  pending: boolean;
  onContinue: () => void;
}) {
  const [mode, setMode] = useState<"faq" | "policy" | "document">("faq");
  const [added, setAdded] = useState(0);
  const [faq, setFaq] = useState({ question: "", answer: "" });
  const [policy, setPolicy] = useState({ title: "", content: "" });
  const [document, setDocument] = useState({ title: "", content: "" });
  const [saving, startSaving] = useTransition();
  const existing = counts.faqs + counts.policies + counts.documents + added;
  const examples = faqExamplesFor(industry),
    valid =
      mode === "faq"
        ? faq.question.trim().length >= 3 && faq.answer.trim().length > 0
        : mode === "policy"
          ? policy.title.trim().length >= 2 && policy.content.trim().length > 0
          : document.title.trim().length >= 2 &&
            document.content.trim().length >= 20;
  const save = () =>
    startSaving(async () => {
      try {
        if (mode === "faq") {
          await saveBusinessFaqAction(null, {
            ...faq,
            category: "General",
            active: true,
          });
          setFaq({ question: "", answer: "" });
        } else if (mode === "policy") {
          await saveBusinessPolicyAction(null, {
            ...policy,
            category: "General",
            active: true,
          });
          setPolicy({ title: "", content: "" });
        } else {
          await createKnowledgeDocumentAction({
            ...document,
            category: "general",
          });
          setDocument({ title: "", content: "" });
        }
        setAdded((current) => current + 1);
        notify("Added to Ava’s knowledge.");
      } catch (error) {
        notify(errorMessage(error), "error");
      }
    });
  return (
    <Card className="train-panel">
      <StepIntro
        icon={BookOpen}
        title="How should Ava answer customers?"
        description="Give Ava approved answers so she never has to guess. Add a FAQ, a policy, or a document — or skip and do this later in Train Ava."
      />
      <div
        className="wizard-knowledge-tabs"
        role="tablist"
        aria-label="Knowledge type"
      >
        {(
          [
            ["faq", "Add FAQ", HelpCircle],
            ["policy", "Add policy", ShieldCheck],
            ["document", "Add document", FileText],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={mode === id}
            className={mode === id ? "active" : ""}
            onClick={() => setMode(id)}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
      <div className="train-form compact">
        {mode === "faq" && (
          <>
            <label className="full">
              <span>Question customers ask</span>
              <Input
                list="industry-faq-examples"
                value={faq.question}
                onChange={(e) => setFaq({ ...faq, question: e.target.value })}
                placeholder={examples[0]}
              />
              <datalist id="industry-faq-examples">
                {examples.map((example) => (
                  <option key={example}>{example}</option>
                ))}
              </datalist>
              <small>Choose an industry example or write your own.</small>
            </label>
            <label className="full">
              <span>Approved answer</span>
              <textarea
                rows={3}
                value={faq.answer}
                onChange={(e) => setFaq({ ...faq, answer: e.target.value })}
              />
            </label>
          </>
        )}
        {mode === "policy" && (
          <>
            <label className="full">
              <span>Policy title</span>
              <Input
                value={policy.title}
                onChange={(e) =>
                  setPolicy({ ...policy, title: e.target.value })
                }
                placeholder="Cancellation policy"
              />
            </label>
            <label className="full">
              <span>Policy</span>
              <textarea
                rows={3}
                value={policy.content}
                onChange={(e) =>
                  setPolicy({ ...policy, content: e.target.value })
                }
              />
            </label>
          </>
        )}
        {mode === "document" && (
          <>
            <label className="full">
              <span>Document title</span>
              <Input
                value={document.title}
                onChange={(e) =>
                  setDocument({ ...document, title: e.target.value })
                }
                placeholder="Company overview"
              />
            </label>
            <label className="full">
              <span>Content</span>
              <textarea
                rows={4}
                value={document.content}
                onChange={(e) =>
                  setDocument({ ...document, content: e.target.value })
                }
              />
            </label>
          </>
        )}
        <div className="form-actions full">
          <Button
            variant="secondary"
            onClick={save}
            disabled={saving || !valid}
          >
            {saving ? "Adding…" : "Add to knowledge"}
          </Button>
          {!valid && (
            <small>
              Complete the title/question and content before saving.
            </small>
          )}
        </div>
      </div>
      <div className="wizard-step-continue">
        {existing > 0 && (
          <Badge tone="green">
            <Check size={12} /> {existing} knowledge item
            {existing === 1 ? "" : "s"} ready
          </Badge>
        )}
        <Button disabled={pending || existing === 0} onClick={onContinue}>
          {pending ? "Saving…" : "Save and continue"} <ArrowRight size={15} />
        </Button>
      </div>
    </Card>
  );
}

function TestAvaStep({
  pending,
  onContinue,
}: {
  pending: boolean;
  onContinue: () => void;
}) {
  const [question, setQuestion] = useState(
    "How much does your most popular service cost?",
  );
  const [asked, setAsked] = useState<string | null>(null);
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof testAvaTrainingAction>
  > | null>(null);
  const [asking, startAsking] = useTransition();
  return (
    <Card className="train-panel">
      <StepIntro
        icon={Bot}
        title="Ask Ava a question like a customer"
        description="A safe sandbox — nothing here creates customer records, bookings, or messages."
      />
      <div className="sandbox-chat wizard-sandbox">
        {asked && (
          <div className="wizard-customer-bubble">
            <p>{asked}</p>
            <span>You (as a customer)</span>
          </div>
        )}
        {result ? (
          <div className="sandbox-response">
            <div className="ava-bubble">
              <span>A</span>
              <p>{result.response}</p>
            </div>
            <div className="sandbox-inspector">
              <h4>Knowledge used</h4>
              {result.sources.length ? (
                <ul>
                  {result.sources.map((source, index) => (
                    <li key={`${source.title}-${index}`}>
                      <FileText size={14} />
                      {source.title}
                      <small>{source.type}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  No verified source matched — Ava recommends a human for this
                  one.
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="sandbox-empty">
            <span>
              <Bot size={22} />
            </span>
            <h4>Try pricing, availability, or a policy question</h4>
            <p>Ava answers with the training you just gave her.</p>
          </div>
        )}
      </div>
      <form
        className="sandbox-composer"
        onSubmit={(event) => {
          event.preventDefault();
          startAsking(async () => {
            try {
              setAsked(question);
              setResult(await testAvaTrainingAction(question));
            } catch (error) {
              notify(errorMessage(error), "error");
            }
          });
        }}
      >
        <textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          rows={2}
          placeholder="Ask Ava…"
        />
        <Button
          variant="secondary"
          disabled={asking || question.trim().length < 2}
        >
          {asking ? "Ava is thinking…" : "Ask Ava"}
        </Button>
      </form>
      <div className="wizard-step-continue">
        <Button disabled={pending || !result} onClick={onContinue}>
          {pending ? "Saving…" : "Looks good — continue"}{" "}
          <ArrowRight size={15} />
        </Button>
        {!result && (
          <small>Ask at least one question to see Ava in action.</small>
        )}
      </div>
    </Card>
  );
}

function WidgetStep({
  widget,
  businessName,
  pending,
  onFinish,
}: {
  widget: OnboardingWizardData["widget"];
  businessName: string;
  pending: boolean;
  onFinish: (enabled: boolean) => void;
}) {
  const [enabled, setEnabled] = useState(true);
  const code = `<script async src="${typeof window !== "undefined" ? window.location.origin : "https://app.avyrova.com"}/widget.js" data-business="${widget.publicId}"></script>`;
  return (
    <Card className="train-panel">
      <StepIntro
        icon={Globe2}
        title="Your Ava receptionist is ready."
        description="Add this snippet to your website and Ava starts greeting visitors, answering questions, and capturing leads."
      />
      <div className="wizard-widget">
        <div className="wizard-embed">
          <label className="full">
            <span>Embed code</span>
            <textarea readOnly rows={3} value={code} />
          </label>
          <Button
            type="button"
            variant="secondary"
            onClick={() =>
              navigator.clipboard
                .writeText(code)
                .then(() => notify("Embed code copied."))
            }
          >
            <Copy size={15} /> Copy embed code
          </Button>
          <label className="check wizard-enable">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />{" "}
            Enable the widget now
          </label>
          <small>
            Manage colors, position, and approved origins any time in Train Ava
            → Website Widget.
          </small>
        </div>
        <div className="wizard-widget-preview" aria-hidden="true">
          <div className="preview-frame">
            <div
              className="preview-bubble"
              style={{ borderColor: widget.color }}
            >
              <header style={{ background: widget.color }}>
                <Bot size={15} /> Ava · {businessName || "Your business"}
              </header>
              <div className="preview-message">{widget.welcomeMessage}</div>
              <div className="preview-test">
                Try: “Can I book an appointment for tomorrow?”
              </div>
            </div>
            <span
              className="preview-launcher"
              style={{ background: widget.color }}
            >
              <MessageSquare size={17} />
            </span>
          </div>
          <small>Preview of the widget on your site</small>
        </div>
      </div>
      <div className="wizard-step-continue">
        <Button disabled={pending} onClick={() => onFinish(enabled)}>
          {pending ? "Finishing…" : "Finish setup"} <Check size={15} />
        </Button>
      </div>
    </Card>
  );
}
