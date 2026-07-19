/* Draft state intentionally resynchronizes after a server refresh or workspace switch. */
/* eslint-disable react-hooks/set-state-in-effect, @typescript-eslint/no-unused-vars */
"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Bot,
  BriefcaseBusiness,
  CalendarClock,
  Check,
  CircleDollarSign,
  FileText,
  Globe2,
  HelpCircle,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useBackend } from "@/components/backend-provider";
import {
  Badge,
  Button,
  Card,
  Input,
  PageHeader,
  TimeInput,
} from "@/components/ui";
import {
  createServiceAction,
  deleteServiceAction,
  updateServiceAction,
} from "@/actions/data";
import {
  createKnowledgeDocumentAction,
  deleteKnowledgeDocumentAction,
  updateKnowledgeDocumentAction,
} from "@/actions/knowledge-documents";
import {
  deleteBusinessFaqAction,
  deleteBusinessPolicyAction,
  replaceBusinessAvailabilityAction,
  saveBusinessFaqAction,
  saveBusinessPolicyAction,
  saveBusinessProfileAction,
  testAvaTrainingAction,
} from "@/actions/train-ava";
import { WidgetSettingsPanel } from "@/components/widget-settings-panel";
import { IndustryPicker } from "@/components/industry-picker";
import {
  countryOptions,
  currencyOptions,
  formatCurrency,
  timezoneOptions,
} from "@/lib/localization";
import { faqExamplesFor, serviceCategoriesFor } from "@/lib/catalog/industries";

const tabs = [
  ["profile", "Business Profile", BriefcaseBusiness],
  ["services", "Services", Sparkles],
  ["pricing", "Pricing", CircleDollarSign],
  ["faqs", "FAQs", HelpCircle],
  ["policies", "Policies", ShieldCheck],
  ["documents", "Knowledge Documents", BookOpen],
  ["availability", "Availability", CalendarClock],
  ["widget", "Website Widget", Globe2],
  ["test", "Test Ava", Bot],
] as const;
type Tab = (typeof tabs)[number][0];
const notify = (message: string, tone: "success" | "error" = "success") =>
  window.dispatchEvent(new CustomEvent("toast", { detail: { message, tone } }));
const errorMessage = (error: unknown) =>
  error instanceof Error
    ? error.message
    : "Something went wrong. Please try again.";

export function TrainAvaPage() {
  const { payload } = useBackend();
  const [tab, setTab] = useState<Tab>("profile");
  if (!payload)
    return (
      <main className="train-page">
        <div className="train-loading" aria-label="Loading Ava training center">
          <i />
          <i />
          <i />
        </div>
      </main>
    );
  return (
    <main className="train-page">
      <PageHeader
        eyebrow="Ava intelligence"
        title="Train Ava"
        description="Give Ava the knowledge, personality, and operating rules she needs to represent your business."
        aside={
          <div className="training-status">
            <span>
              <Check size={14} />
            </span>
            <div>
              <b>Training connected</b>
              <small>Changes feed Ava automatically</small>
            </div>
          </div>
        }
      />
      <div className="train-shell">
        <nav className="train-tabs" aria-label="Ava training sections">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              className={tab === id ? "active" : ""}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => setTab(id)}
            >
              <Icon size={17} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <section className="train-content">
          {tab === "profile" && <ProfilePanel />}
          {tab === "services" && <ServicesPanel pricing={false} />}{" "}
          {tab === "pricing" && <ServicesPanel pricing />}
          {tab === "faqs" && <FaqPanel />}
          {tab === "policies" && <PolicyPanel />}
          {tab === "documents" && <DocumentsPanel />}
          {tab === "availability" && <AvailabilityPanel />}
          {tab === "widget" && <WidgetSettingsPanel />}
          {tab === "test" && <TestPanel />}
        </section>
      </div>
    </main>
  );
}

function SectionIntro({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof Bot;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="train-section-intro">
      <span>
        <Icon size={20} />
      </span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {action && <div className="train-intro-action">{action}</div>}
    </div>
  );
}
function SaveButton({
  pending,
  label = "Save changes",
}: {
  pending: boolean;
  label?: string;
}) {
  return (
    <Button type="submit" disabled={pending}>
      {pending ? "Saving…" : label}
    </Button>
  );
}

function ProfilePanel() {
  const { payload } = useBackend();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [form, setForm] = useState(payload!.training.profile);
  useEffect(() => setForm(payload!.training.profile), [payload]);
  const field = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  return (
    <Card className="train-panel">
      <SectionIntro
        icon={BriefcaseBusiness}
        title="Business profile"
        description="The core identity and localization Ava uses in every customer response."
      />
      <form
        className="train-form"
        onSubmit={(event) => {
          event.preventDefault();
          start(async () => {
            try {
              await saveBusinessProfileAction(form);
              notify("Business profile saved.");
              router.refresh();
            } catch (error) {
              notify(errorMessage(error), "error");
            }
          });
        }}
      >
        <label className="full">
          <span>Business name</span>
          <Input
            value={form.name}
            onChange={(e) => field("name", e.target.value)}
            required
          />
        </label>
        <label className="full">
          <span>Business description</span>
          <textarea
            value={form.description}
            onChange={(e) => field("description", e.target.value)}
            placeholder="Friendly and professional business serving its local community."
            rows={5}
          />
          <small>
            Describe what you do, who you serve, and what makes your business
            different.
          </small>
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
            value={form.phone}
            onChange={(e) => field("phone", e.target.value)}
            type="tel"
            autoComplete="tel"
          />
        </label>
        <label className="full">
          <span>Website</span>
          <Input
            value={form.website}
            onChange={(e) => field("website", e.target.value)}
            type="url"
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
          <SaveButton pending={pending} />
        </div>
      </form>
    </Card>
  );
}

type ServiceDraft = {
  id?: string;
  name: string;
  category: string;
  description: string;
  price: string;
  pricingType:
    | "fixed"
    | "starting_from"
    | "per_session"
    | "per_hour"
    | "monthly"
    | "custom";
  customPriceLabel: string;
  duration: string;
  active: boolean;
  bookingEnabled: boolean;
};
const blankService: ServiceDraft = {
  name: "",
  category: "General",
  description: "",
  price: "",
  pricingType: "starting_from",
  customPriceLabel: "",
  duration: "60",
  active: true,
  bookingEnabled: true,
};
function ServicesPanel({ pricing }: { pricing: boolean }) {
  const { payload } = useBackend();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<ServiceDraft | null>(null);
  const categories = serviceCategoriesFor(payload!.training.profile.industry);
  const save = () =>
    editing &&
    start(async () => {
      try {
        const values = {
          name: editing.name,
          category: editing.category,
          description: editing.description,
          starting_price: Number(editing.price || 0),
          pricing_type: editing.pricingType,
          custom_price_label:
            editing.pricingType === "custom"
              ? editing.customPriceLabel || null
              : null,
          duration_minutes: Number(editing.duration),
          active: editing.active,
          booking_enabled: editing.bookingEnabled,
        };
        if (editing.id) await updateServiceAction(editing.id, values);
        else await createServiceAction(values);
        setEditing(null);
        notify("Service saved.");
        router.refresh();
      } catch (error) {
        notify(errorMessage(error), "error");
      }
    });
  return (
    <Card className="train-panel">
      <SectionIntro
        icon={pricing ? CircleDollarSign : Sparkles}
        title={pricing ? "Pricing" : "Services"}
        description={
          pricing
            ? "Keep the prices Ava quotes accurate and transparent."
            : "Teach Ava what you offer and which services customers can book."
        }
        action={
          <Button
            onClick={() =>
              setEditing({
                ...blankService,
                category: categories[0] ?? "General",
              })
            }
          >
            <Plus size={16} /> Add service
          </Button>
        }
      />
      <div className="train-list">
        {payload!.services.length === 0 ? (
          <Empty
            icon={Sparkles}
            text="No services yet. Add your first service to help Ava answer and book accurately."
          />
        ) : (
          payload!.services.map((service) => (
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
                  {service.bookingEnabled && (
                    <Badge tone="blue">Bookable</Badge>
                  )}
                </div>
                <p>{service.description}</p>
                <small>
                  {service.category} · {service.duration} · {service.bookings}{" "}
                  bookings
                </small>
              </div>
              <strong>
                {service.pricingType === "custom"
                  ? service.customPriceLabel || "Contact us"
                  : formatCurrency(
                      service.price,
                      payload!.localization.currencyCode,
                      payload!.localization.locale,
                    )}
              </strong>
              <button
                className="text-button"
                onClick={() =>
                  setEditing({
                    id: service.id,
                    name: service.name,
                    category: service.category,
                    description: service.description,
                    price: String(service.price),
                    pricingType: service.pricingType ?? "starting_from",
                    customPriceLabel: service.customPriceLabel ?? "",
                    duration: String(
                      service.durationMinutes ?? parseInt(service.duration),
                    ),
                    active: service.active,
                    bookingEnabled: service.bookingEnabled ?? true,
                  })
                }
              >
                Edit
              </button>
              <button
                className="danger-icon"
                aria-label={`Delete ${service.name}`}
                onClick={() =>
                  confirm(`Delete ${service.name}?`) &&
                  start(async () => {
                    try {
                      await deleteServiceAction(service.id);
                      router.refresh();
                      notify("Service deleted.");
                    } catch (error) {
                      notify(errorMessage(error), "error");
                    }
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </article>
          ))
        )}
      </div>
      {editing && (
        <div className="inline-editor">
          <div className="editor-head">
            <h4>{editing.id ? "Edit service" : "New service"}</h4>
            <button onClick={() => setEditing(null)}>Cancel</button>
          </div>
          <div className="train-form compact">
            <label>
              <span>Name</span>
              <Input
                value={editing.name}
                onChange={(e) =>
                  setEditing({ ...editing, name: e.target.value })
                }
              />
            </label>
            <label>
              <span>Category</span>
              <Input
                list="service-categories"
                value={editing.category}
                onChange={(e) =>
                  setEditing({ ...editing, category: e.target.value })
                }
              />
              <datalist id="service-categories">
                {categories.map((category) => (
                  <option key={category}>{category}</option>
                ))}
              </datalist>
              <small>Select a recommendation or type your own.</small>
            </label>
            <label className="full">
              <span>Description</span>
              <textarea
                rows={3}
                value={editing.description}
                onChange={(e) =>
                  setEditing({ ...editing, description: e.target.value })
                }
              />
            </label>
            <label>
              <span>Pricing type</span>
              <select
                value={editing.pricingType}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    pricingType: e.target.value as ServiceDraft["pricingType"],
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
            {editing.pricingType === "custom" ? (
              <label>
                <span>Price label</span>
                <Input
                  value={editing.customPriceLabel}
                  onChange={(e) =>
                    setEditing({ ...editing, customPriceLabel: e.target.value })
                  }
                  placeholder="Contact us"
                />
              </label>
            ) : (
              <label>
                <span>Price ({payload!.localization.currencyCode})</span>
                <Input
                  type="number"
                  min="0"
                  value={editing.price}
                  onChange={(e) =>
                    setEditing({ ...editing, price: e.target.value })
                  }
                />
              </label>
            )}
            <label>
              <span>Duration (minutes)</span>
              <Input
                type="number"
                min="1"
                value={editing.duration}
                onChange={(e) =>
                  setEditing({ ...editing, duration: e.target.value })
                }
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={editing.active}
                onChange={(e) =>
                  setEditing({ ...editing, active: e.target.checked })
                }
              />{" "}
              Active
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={editing.bookingEnabled}
                onChange={(e) =>
                  setEditing({ ...editing, bookingEnabled: e.target.checked })
                }
              />{" "}
              Booking enabled
            </label>
            <div className="form-actions full">
              <Button
                onClick={save}
                disabled={
                  pending ||
                  editing.name.trim().length < 2 ||
                  editing.description.trim().length < 10
                }
              >
                {pending ? "Saving…" : "Save service"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}

function FaqPanel() {
  const { payload } = useBackend();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [query, setQuery] = useState("");
  const examples = faqExamplesFor(payload!.training.profile.industry);
  const faqs = payload!.training.faqs.filter((faq) =>
    `${faq.question} ${faq.answer} ${faq.category}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const [draft, setDraft] = useState<{
    id?: string;
    question: string;
    answer: string;
    category: string;
    active: boolean;
  } | null>(null);
  const save = () =>
    draft &&
    start(async () => {
      try {
        await saveBusinessFaqAction(draft.id ?? null, draft);
        setDraft(null);
        router.refresh();
        notify("FAQ saved.");
      } catch (error) {
        notify(errorMessage(error), "error");
      }
    });
  return (
    <Card className="train-panel">
      <SectionIntro
        icon={HelpCircle}
        title="Frequently asked questions"
        description="Give Ava approved answers to the questions customers ask most."
        action={
          <Button
            onClick={() =>
              setDraft({
                question: "",
                answer: "",
                category: "General",
                active: true,
              })
            }
          >
            <Plus size={16} /> Add FAQ
          </Button>
        }
      />
      {payload!.training.faqs.length >= 5 && (
        <div className="document-search">
          <Search size={17} />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search FAQs…"
            aria-label="Search FAQs"
          />
        </div>
      )}
      <div className="accordion-list">
        {faqs.length ? (
          faqs.map((faq) => (
            <article key={faq.id}>
              <div>
                <small>{faq.category}</small>
                <h4>{faq.question}</h4>
                <details className="knowledge-preview">
                  <summary>Show answer</summary>
                  <p>{faq.answer}</p>
                </details>
              </div>
              <button
                className="text-button"
                onClick={() => setDraft({ ...faq })}
              >
                Edit
              </button>
              <button
                className="danger-icon"
                onClick={() =>
                  confirm("Delete this FAQ?") &&
                  start(async () => {
                    await deleteBusinessFaqAction(faq.id);
                    router.refresh();
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </article>
          ))
        ) : (
          <Empty
            icon={HelpCircle}
            text="Add approved answers so Ava never has to guess."
          />
        )}
      </div>
      {draft && (
        <SimpleEditor
          title={draft.id ? "Edit FAQ" : "New FAQ"}
          pending={pending}
          onCancel={() => setDraft(null)}
          onSave={save}
          canSave={
            draft.question.trim().length >= 3 && draft.answer.trim().length > 0
          }
        >
          <label>
            <span>Question</span>
            <Input
              list="train-faq-examples"
              value={draft.question}
              onChange={(e) => setDraft({ ...draft, question: e.target.value })}
            />
            <datalist id="train-faq-examples">
              {examples.map((example) => (
                <option key={example}>{example}</option>
              ))}
            </datalist>
            <small>Choose an industry example or write your own.</small>
          </label>
          <label>
            <span>Category</span>
            <Input
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            />
          </label>
          <label className="full">
            <span>Approved answer</span>
            <textarea
              rows={5}
              value={draft.answer}
              onChange={(e) => setDraft({ ...draft, answer: e.target.value })}
            />
          </label>
        </SimpleEditor>
      )}
    </Card>
  );
}

function PolicyPanel() {
  const { payload } = useBackend();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [draft, setDraft] = useState<{
    id?: string;
    title: string;
    content: string;
    category: string;
    active: boolean;
  } | null>(null);
  const save = () =>
    draft &&
    start(async () => {
      try {
        await saveBusinessPolicyAction(draft.id ?? null, draft);
        setDraft(null);
        router.refresh();
        notify("Policy saved.");
      } catch (error) {
        notify(errorMessage(error), "error");
      }
    });
  return (
    <Card className="train-panel">
      <SectionIntro
        icon={ShieldCheck}
        title="Business policies"
        description="Define the boundaries Ava should explain consistently."
        action={
          <Button
            onClick={() =>
              setDraft({
                title: "",
                content: "",
                category: "General",
                active: true,
              })
            }
          >
            <Plus size={16} /> Add policy
          </Button>
        }
      />
      <div className="training-grid">
        {payload!.training.policies.length ? (
          payload!.training.policies.map((policy) => (
            <article key={policy.id}>
              <ShieldCheck size={18} />
              <Badge>{policy.category}</Badge>
              <h4>{policy.title}</h4>
              <p>{policy.content}</p>
              <div>
                <button
                  className="text-button"
                  onClick={() => setDraft({ ...policy })}
                >
                  Edit
                </button>
                <button
                  className="text-button danger"
                  onClick={() =>
                    confirm("Delete this policy?") &&
                    start(async () => {
                      await deleteBusinessPolicyAction(policy.id);
                      router.refresh();
                    })
                  }
                >
                  Delete
                </button>
              </div>
            </article>
          ))
        ) : (
          <Empty
            icon={ShieldCheck}
            text="Add cancellation, payment, warranty, or service-area policies."
          />
        )}
      </div>
      {draft && (
        <SimpleEditor
          title={draft.id ? "Edit policy" : "New policy"}
          pending={pending}
          onCancel={() => setDraft(null)}
          onSave={save}
        >
          <label>
            <span>Title</span>
            <Input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            <span>Category</span>
            <Input
              value={draft.category}
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            />
          </label>
          <label className="full">
            <span>Policy</span>
            <textarea
              rows={6}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            />
          </label>
        </SimpleEditor>
      )}
    </Card>
  );
}

function DocumentsPanel() {
  const { payload } = useBackend();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState<{
    id?: string;
    title: string;
    content: string;
    category:
      | "general"
      | "services"
      | "pricing"
      | "policies"
      | "faq"
      | "emergency"
      | "custom";
  } | null>(null);
  const docs = useMemo(
    () =>
      payload!.training.documents.filter((doc) =>
        `${doc.title} ${doc.content}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [payload, search],
  );
  const save = () =>
    draft &&
    start(async () => {
      try {
        if (draft.id) await updateKnowledgeDocumentAction(draft.id, draft);
        else await createKnowledgeDocumentAction(draft);
        setDraft(null);
        router.refresh();
        notify("Knowledge document saved.");
      } catch (error) {
        notify(errorMessage(error), "error");
      }
    });
  return (
    <Card className="train-panel">
      <SectionIntro
        icon={BookOpen}
        title="Knowledge documents"
        description="Add detailed company information that Ava can retrieve when needed."
        action={
          <Button
            onClick={() =>
              setDraft({ title: "", content: "", category: "general" })
            }
          >
            <Plus size={16} /> Add document
          </Button>
        }
      />
      <div className="document-search">
        <Search size={17} />
        <Input
          aria-label="Search knowledge documents"
          placeholder="Search documents…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="train-list">
        {docs.length ? (
          docs.map((doc) => (
            <article key={doc.id}>
              <div className="list-icon">
                <FileText size={17} />
              </div>
              <div className="list-copy">
                <div>
                  <h4>{doc.title}</h4>
                  <Badge>{doc.category}</Badge>
                </div>
                <details className="knowledge-preview">
                  <summary>Preview content</summary>
                  <p>{doc.content}</p>
                </details>
                <small>
                  Updated {new Date(doc.updatedAt).toLocaleDateString()}
                </small>
              </div>
              <button
                className="text-button"
                onClick={() =>
                  setDraft({
                    id: doc.id,
                    title: doc.title,
                    content: doc.content,
                    category: doc.category as typeof draft extends infer _
                      ? | "general"
                        | "services"
                        | "pricing"
                        | "policies"
                        | "faq"
                        | "emergency"
                        | "custom"
                      : never,
                  })
                }
              >
                Edit
              </button>
              <button
                className="danger-icon"
                onClick={() =>
                  confirm("Delete this document?") &&
                  start(async () => {
                    try {
                      await deleteKnowledgeDocumentAction(doc.id);
                      notify("Knowledge document deleted.");
                      router.refresh();
                    } catch (error) {
                      notify(errorMessage(error), "error");
                    }
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </article>
          ))
        ) : (
          <Empty icon={FileText} text="No matching knowledge documents." />
        )}
      </div>
      {draft && (
        <SimpleEditor
          title={draft.id ? "Edit document" : "Add knowledge document"}
          pending={pending}
          onCancel={() => setDraft(null)}
          onSave={save}
        >
          <label>
            <span>Title</span>
            <Input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            <span>Category</span>
            <select
              value={draft.category}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  category: e.target.value as typeof draft.category,
                })
              }
            >
              <option value="general">Company information</option>
              <option value="services">Services</option>
              <option value="pricing">Pricing</option>
              <option value="policies">Policies</option>
              <option value="custom">Other</option>
            </select>
          </label>
          <label className="full">
            <span>Content</span>
            <textarea
              rows={9}
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
            />
            <input
              type="file"
              accept=".txt,.md,text/plain,text/markdown"
              aria-label="Import text document"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 1024 * 1024) {
                  notify("Document must be 1 MB or smaller.", "error");
                  e.target.value = "";
                  return;
                }
                if (!["text/plain", "text/markdown", ""].includes(file.type)) {
                  notify("Choose a plain text or Markdown document.", "error");
                  e.target.value = "";
                  return;
                }
                const content = await file.text();
                if (!content.trim()) {
                  notify("The selected document is empty.", "error");
                  return;
                }
                setDraft({
                  ...draft,
                  title: draft.title || file.name.replace(/\.[^.]+$/, ""),
                  content,
                });
                notify("Document imported. Review it, then save.");
              }}
            />
          </label>
        </SimpleEditor>
      )}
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
type Window = { dayOfWeek: number; startTime: string; endTime: string };
function AvailabilityPanel() {
  const { payload } = useBackend();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [windows, setWindows] = useState<Window[]>(
    payload!.training.availability.map(({ dayOfWeek, startTime, endTime }) => ({
      dayOfWeek,
      startTime,
      endTime,
    })),
  );
  useEffect(
    () =>
      setWindows(
        payload!.training.availability.map(
          ({ dayOfWeek, startTime, endTime }) => ({
            dayOfWeek,
            startTime,
            endTime,
          }),
        ),
      ),
    [payload],
  );
  const update = (
    day: number,
    index: number,
    key: "startTime" | "endTime",
    value: string,
  ) =>
    setWindows((current) =>
      current.map((window) =>
        window.dayOfWeek === day &&
        current.filter((x) => x.dayOfWeek === day).indexOf(window) === index
          ? { ...window, [key]: value }
          : window,
      ),
    );
  const replaceDays = (days: number[], source: Window[]) =>
    setWindows((current) => [
      ...current.filter((row) => !days.includes(row.dayOfWeek)),
      ...days.flatMap((day) =>
        source.map((row) => ({ ...row, dayOfWeek: day })),
      ),
    ]);
  const monday = windows.filter((row) => row.dayOfWeek === 1);
  return (
    <Card className="train-panel">
      <SectionIntro
        icon={CalendarClock}
        title="Weekly availability"
        description={`Ava only offers appointments inside these hours (${payload!.localization.timezone}).`}
      />
      <div className="schedule-tools">
        <Button
          variant="secondary"
          disabled={!monday.length}
          onClick={() => replaceDays([1, 2, 3, 4, 5], monday)}
        >
          Copy Monday to weekdays
        </Button>
        <Button
          variant="secondary"
          disabled={!monday.length}
          onClick={() => replaceDays([0, 1, 2, 3, 4, 5, 6], monday)}
        >
          Apply to all days
        </Button>
        <Button
          variant="secondary"
          onClick={() =>
            replaceDays(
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
                    : "Unavailable"}
                </small>
              </div>
              <div className="schedule-windows">
                {rows.map((window, index) => (
                  <div key={`${day}-${index}`}>
                    <TimeInput
                      value={window.startTime}
                      onChange={(e) =>
                        update(dayOfWeek, index, "startTime", e.target.value)
                      }
                      aria-label={`${day} opening time`}
                    />
                    <span>to</span>
                    <TimeInput
                      value={window.endTime}
                      onChange={(e) =>
                        update(dayOfWeek, index, "endTime", e.target.value)
                      }
                      aria-label={`${day} closing time`}
                    />
                    <button
                      aria-label={`Remove ${day} hours`}
                      onClick={() =>
                        setWindows((current) =>
                          current.filter((item) => item !== window),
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
      <div className="form-actions">
        <Button
          disabled={pending || windows.length === 0}
          onClick={() =>
            start(async () => {
              try {
                await replaceBusinessAvailabilityAction(windows);
                router.refresh();
                notify("Availability saved.");
              } catch (error) {
                notify(errorMessage(error), "error");
              }
            })
          }
        >
          {pending ? "Saving…" : "Save schedule"}
        </Button>
      </div>
    </Card>
  );
}

function TestPanel() {
  const [question, setQuestion] = useState(
    "How much does your most popular service cost?",
  );
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Awaited<
    ReturnType<typeof testAvaTrainingAction>
  > | null>(null);
  return (
    <Card className="train-panel sandbox">
      <SectionIntro
        icon={Bot}
        title="Test Ava"
        description="Preview how Ava responds with your current training. Tests do not create customer records or execute tools."
      />
      <div className="sandbox-chat">
        <div className="sandbox-empty">
          <span>
            <Bot size={22} />
          </span>
          <h4>Ask Ava a customer question</h4>
          <p>
            Try pricing, service areas, policies, or appointment availability.
          </p>
        </div>
        {result && (
          <div className="sandbox-response">
            <div className="ava-bubble">
              <span>A</span>
              <p>{result.response}</p>
            </div>
            <div className="sandbox-inspector">
              <h4>Response intelligence</h4>
              <dl>
                <div>
                  <dt>Confidence</dt>
                  <dd>
                    <Badge
                      tone={
                        result.confidence === "high"
                          ? "green"
                          : result.confidence === "medium"
                            ? "blue"
                            : "yellow"
                      }
                    >
                      {result.confidence}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt>Tool selected</dt>
                  <dd>{result.tool ?? "None"}</dd>
                </div>
                <div>
                  <dt>Provider</dt>
                  <dd>
                    {result.provider} · {result.model}
                  </dd>
                </div>
              </dl>
              <div>
                <b>Knowledge sources</b>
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
                    No verified source matched. Ava was instructed to recommend
                    a human.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
      <form
        className="sandbox-composer"
        onSubmit={(event) => {
          event.preventDefault();
          start(async () => {
            try {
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
          rows={3}
          placeholder="Ask Ava…"
        />
        <Button disabled={pending || question.trim().length < 2}>
          {pending ? "Ava is thinking…" : "Test response"}
        </Button>
      </form>
    </Card>
  );
}

function SimpleEditor({
  title,
  pending,
  onCancel,
  onSave,
  children,
  canSave = true,
}: {
  title: string;
  pending: boolean;
  onCancel: () => void;
  onSave: () => void;
  children: React.ReactNode;
  canSave?: boolean;
}) {
  return (
    <div className="inline-editor">
      <div className="editor-head">
        <h4>{title}</h4>
        <button onClick={onCancel}>Cancel</button>
      </div>
      <div className="train-form compact">
        {children}
        <div className="form-actions full">
          <Button onClick={onSave} disabled={pending || !canSave}>
            {pending ? "Saving…" : "Save"}
          </Button>
          {!canSave && (
            <small>Complete the required fields before saving.</small>
          )}
        </div>
      </div>
    </div>
  );
}
function Empty({ icon: Icon, text }: { icon: typeof Bot; text: string }) {
  return (
    <div className="train-empty">
      <Icon size={24} />
      <p>{text}</p>
    </div>
  );
}
