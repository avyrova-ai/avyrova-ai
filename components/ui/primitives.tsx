import { Sparkles } from "lucide-react";

export function EmptyState({ title, body, icon, action }: { title: string; body: string; icon?: React.ReactNode; action?: React.ReactNode }) {
  return <div className="empty-state">
    <div className="empty-state-icon" aria-hidden="true">{icon ?? <Sparkles size={22} />}</div>
    <h3>{title}</h3>
    <p>{body}</p>
    {action && <div className="empty-state-action">{action}</div>}
  </div>;
}

export function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{error && <small className="field-error" role="alert">{error}</small>}</label>;
}
