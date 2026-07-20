"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Field } from "@/components/ui";
import {
  deleteWhatsAppTemplateAction,
  listWhatsAppTemplatesAction,
  saveWhatsAppTemplateAction,
  updateWhatsAppTemplateAction,
} from "@/actions/whatsapp-templates";

const notify = (
  message: string,
  tone: "success" | "error" | "warning" | "info" = "success",
) =>
  window.dispatchEvent(new CustomEvent("toast", { detail: { message, tone } }));

interface TemplateRow {
  id: string;
  name: string;
  language_code: string;
  purpose: string;
  status: string;
  description: string;
  updated_at: string;
}

// The purposes Avyrova actually sends. Names are never invented here: an admin
// records the exact name Meta approved in the WhatsApp Manager.
const PURPOSES: Array<{ id: string; label: string; hint: string }> = [
  {
    id: "appointment_confirmation",
    label: "Appointment confirmation",
    hint: "Sent after a booking is made outside the 24-hour window.",
  },
  {
    id: "appointment_reminder",
    label: "Appointment reminder",
    hint: "Sent ahead of an appointment, usually long after the last reply.",
  },
  {
    id: "human_followup",
    label: "Human follow-up",
    hint: "Used when a teammate picks up a conversation that has gone cold.",
  },
  {
    id: "reengagement",
    label: "Conversation re-engagement",
    hint: "Ava's fallback when the customer-service window has closed.",
  },
];

const STATUS_TONE: Record<string, "green" | "amber" | "red" | "gray"> = {
  approved: "green",
  pending: "amber",
  rejected: "red",
  disabled: "gray",
};

export function WhatsAppTemplatesPanel() {
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [languageCode, setLanguageCode] = useState("en_US");
  const [purpose, setPurpose] = useState(PURPOSES[3].id);
  const [error, setError] = useState("");
  const [saving, startSave] = useTransition();
  const [updating, startUpdate] = useTransition();

  const load = useCallback(
    (cancelled?: () => boolean) =>
      listWhatsAppTemplatesAction()
        .then((result) => {
          if (cancelled?.()) return;
          setTemplates(result.templates);
          setFailed(false);
          setLoading(false);
        })
        .catch(() => {
          if (cancelled?.()) return;
          setFailed(true);
          setLoading(false);
        }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    void load(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [load]);

  const approvedFor = (purposeId: string) =>
    templates.find((t) => t.purpose === purposeId && t.status === "approved");
  const missing = PURPOSES.filter((p) => !approvedFor(p.id));

  const save = () =>
    startSave(async () => {
      setError("");
      try {
        await saveWhatsAppTemplateAction({
          name,
          languageCode,
          purpose,
          status: "pending",
        });
        setName("");
        setAdding(false);
        notify("Template recorded");
        await load();
      } catch (cause) {
        setError(
          cause instanceof Error
            ? cause.message
            : "The template could not be saved.",
        );
      }
    });

  const setStatus = (id: string, status: string) =>
    startUpdate(async () => {
      try {
        await updateWhatsAppTemplateAction({ id, status });
        await load();
      } catch {
        notify("The template status could not be updated.", "error");
      }
    });

  const remove = (id: string, templateName: string) => {
    if (!window.confirm(`Remove the template “${templateName}”?`)) return;
    startUpdate(async () => {
      try {
        await deleteWhatsAppTemplateAction({ id });
        notify("Template removed");
        await load();
      } catch {
        notify("The template could not be removed.", "error");
      }
    });
  };

  if (loading)
    return (
      <div className="wa-templates loading">
        <Loader2 className="spin" size={16} />
        <span>Loading message templates…</span>
      </div>
    );

  if (failed)
    return (
      <div className="wa-templates">
        <p role="alert">
          Message templates could not be loaded. Refresh the page to try again.
        </p>
      </div>
    );

  return (
    <div className="wa-templates">
      <header>
        <div>
          <h3>Message templates</h3>
          <p>
            WhatsApp allows free-form replies for 24 hours after a customer’s
            last message. Outside that window Ava can only send a template that
            Meta has already approved.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={() => setAdding((value) => !value)}
        >
          <Plus size={14} />
          Add template
        </Button>
      </header>

      {missing.length > 0 && (
        <div className="wa-template-warning" role="status">
          <AlertTriangle size={16} />
          <div>
            <b>
              {missing.length} of {PURPOSES.length} template types are not
              approved yet
            </b>
            <p>
              Create these templates in the Meta WhatsApp Manager, wait for
              Meta’s approval, then record the approved name here. Until then
              Avyrova will not message these customers outside the 24-hour
              window rather than sending a message Meta would reject.
            </p>
          </div>
        </div>
      )}

      <ul className="wa-template-purposes">
        {PURPOSES.map((entry) => {
          const approved = approvedFor(entry.id);
          return (
            <li key={entry.id}>
              <span className="wa-template-purpose-head">
                {approved ? (
                  <CheckCircle2 size={15} />
                ) : (
                  <AlertTriangle size={15} />
                )}
                <b>{entry.label}</b>
                {approved ? (
                  <Badge tone="green">Approved</Badge>
                ) : (
                  <Badge tone="amber">Not configured</Badge>
                )}
              </span>
              <small>
                {approved
                  ? `${approved.name} · ${approved.language_code}`
                  : entry.hint}
              </small>
            </li>
          );
        })}
      </ul>

      {adding && (
        <div className="wa-template-form form-grid">
          <Field label="Approved template name">
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="exactly_as_approved_in_meta"
              autoComplete="off"
            />
            <small>
              Must match the name in the Meta WhatsApp Manager character for
              character.
            </small>
          </Field>
          <Field label="Language code">
            <input
              value={languageCode}
              onChange={(event) => setLanguageCode(event.target.value)}
              placeholder="en_US"
              autoComplete="off"
            />
          </Field>
          <Field label="Purpose">
            <select
              value={purpose}
              onChange={(event) => setPurpose(event.target.value)}
            >
              {PURPOSES.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
          </Field>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="wa-template-actions">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setAdding(false)}
            >
              Cancel
            </Button>
            <Button type="button" disabled={saving || !name.trim()} onClick={save}>
              {saving ? (
                <>
                  <Loader2 className="spin" size={14} />
                  Saving…
                </>
              ) : (
                "Record template"
              )}
            </Button>
          </div>
        </div>
      )}

      {templates.length > 0 && (
        <table className="wa-template-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Language</th>
              <th scope="col">Purpose</th>
              <th scope="col">Status</th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {templates.map((template) => (
              <tr key={template.id}>
                <td>
                  <code>{template.name}</code>
                </td>
                <td>{template.language_code}</td>
                <td>
                  {PURPOSES.find((p) => p.id === template.purpose)?.label ??
                    template.purpose}
                </td>
                <td>
                  <Badge tone={STATUS_TONE[template.status] ?? "gray"}>
                    {template.status}
                  </Badge>
                </td>
                <td className="wa-template-row-actions">
                  <select
                    aria-label={`Status for ${template.name}`}
                    value={template.status}
                    disabled={updating}
                    onChange={(event) =>
                      setStatus(template.id, event.target.value)
                    }
                  >
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="disabled">Disabled</option>
                  </select>
                  <button
                    type="button"
                    aria-label={`Remove ${template.name}`}
                    disabled={updating}
                    onClick={() => remove(template.id, template.name)}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
