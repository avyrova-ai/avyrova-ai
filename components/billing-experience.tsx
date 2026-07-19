"use client";
import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Loader2,
  MapPin,
  Sparkles,
  Zap,
} from "lucide-react";
import { useBackend } from "@/components/backend-provider";
import { Badge, Button, Modal } from "@/components/ui";

const notify = (
  message: string,
  tone: "success" | "error" | "warning" | "info" = "success",
) =>
  window.dispatchEvent(new CustomEvent("toast", { detail: { message, tone } }));

type SubscriptionState = "Active" | "Trial" | "Expired" | "Cancelled";
type BillingPeriod = "monthly" | "yearly";

interface Plan {
  name: string;
  price: number;
  blurb: string;
  conversations: number;
  seats: string;
  popular?: boolean;
  features: string[];
}
const plans: Plan[] = [
  {
    name: "Starter",
    price: 49,
    blurb: "For solo operators getting started with AI reception.",
    conversations: 200,
    seats: "2",
    features: [
      "200 AI conversations / month",
      "2 team members",
      "Website chat widget",
      "Lead capture & CRM",
      "Email support",
    ],
  },
  {
    name: "Growth",
    price: 149,
    blurb: "For growing teams that never want to miss a lead.",
    conversations: 1000,
    seats: "10",
    popular: true,
    features: [
      "1,000 AI conversations / month",
      "10 team members",
      "All channels — WhatsApp, web, SMS",
      "Appointment booking",
      "Analytics & lead scoring",
      "Priority support",
    ],
  },
  {
    name: "Agency",
    price: 399,
    blurb: "For agencies managing multiple client workspaces.",
    conversations: 5000,
    seats: "Unlimited",
    features: [
      "5,000 AI conversations / month",
      "Unlimited team members",
      "Multi-workspace management",
      "Custom Ava personality",
      "White-label widget",
      "Dedicated success manager",
    ],
  },
];
const comparisonRows: Array<[string, (plan: Plan) => string]> = [
  ["AI conversations", (plan) => `${plan.conversations.toLocaleString()} / mo`],
  ["Team members", (plan) => plan.seats],
  [
    "Channels",
    (plan) => (plan.name === "Starter" ? "Website" : "WhatsApp · Web · SMS"),
  ],
  [
    "Appointment booking",
    (plan) => (plan.name === "Starter" ? "—" : "Included"),
  ],
  ["Analytics", (plan) => (plan.name === "Starter" ? "Basic" : "Advanced")],
  [
    "Support",
    (plan) =>
      plan.name === "Agency"
        ? "Dedicated manager"
        : plan.name === "Growth"
          ? "Priority"
          : "Email",
  ],
];
const demoInvoices = [
  { id: "INV-2026-0107", date: "Jul 1, 2026", amount: 149, status: "Paid" },
  { id: "INV-2026-0093", date: "Jun 1, 2026", amount: 149, status: "Paid" },
  { id: "INV-2026-0078", date: "May 1, 2026", amount: 49, status: "Paid" },
];

const stateTone = (
  state: SubscriptionState,
): "green" | "blue" | "red" | "amber" =>
  state === "Active"
    ? "green"
    : state === "Trial"
      ? "blue"
      : state === "Expired"
        ? "red"
        : "amber";
const stateFromStatus = (status?: string): SubscriptionState => {
  const value = (status ?? "").toLowerCase();
  if (value.includes("trial")) return "Trial";
  if (value.includes("cancel")) return "Cancelled";
  if (value.includes("expire") || value.includes("past")) return "Expired";
  return "Active";
};
const monthlyLabel = (plan: Plan, period: BillingPeriod) =>
  period === "yearly" ? Math.round((plan.price * 10) / 12) : plan.price;
const formatPlanPrice = (amount: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);

export function BillingSettings() {
  const { payload, configured } = useBackend(),
    billing = payload?.billing;
  const included = billing?.included ?? 1000,
    extraCredits = billing?.extraCredits ?? 0;
  const total = included + extraCredits;
  const used = billing ? billing.used + billing.extraUsed : 412;
  const remaining = Math.max(0, total - used);
  const percentage = total
    ? Math.min(100, Math.round((used / total) * 100))
    : 0;
  const resetLabel = billing
    ? new Date(billing.cycleEndsAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Aug 1, 2026";

  const [currentPlan, setCurrentPlan] = useState(() =>
    plans.some((plan) => plan.name === billing?.plan)
      ? String(billing?.plan)
      : "Growth",
  );
  const [subState, setSubState] = useState<SubscriptionState>(() =>
    stateFromStatus(billing?.status),
  );
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [flowStep, setFlowStep] = useState<
    "closed" | "compare" | "confirm" | "success"
  >("closed");
  const [target, setTarget] = useState<Plan | null>(null);
  const [confirming, setConfirming] = useState(false);

  const active = plans.find((plan) => plan.name === currentPlan) ?? plans[1];
  const currentIndex = plans.findIndex((plan) => plan.name === currentPlan);
  const openCompare = () => {
    setTarget(null);
    setFlowStep("compare");
  };
  const choosePlan = (plan: Plan) => {
    if (plan.name === currentPlan) return;
    setTarget(plan);
    setFlowStep("confirm");
  };
  const confirmChange = () => {
    if (!target || confirming) return;
    setConfirming(true);
    window.setTimeout(() => {
      setConfirming(false);
      setCurrentPlan(target.name);
      setSubState("Active");
      setFlowStep("success");
      notify(`Plan changed to ${target.name} (demo)`);
    }, 700);
  };
  const closeFlow = () => {
    if (confirming) return;
    setFlowStep("closed");
    setTarget(null);
  };
  const paymentPlaceholder = () =>
    notify("Payment methods become editable once Stripe is connected", "info");
  const isUpgrade = target
    ? plans.findIndex((plan) => plan.name === target.name) > currentIndex
    : true;

  return (
    <>
      <div className="settings-heading">
        <div>
          <h3>Usage &amp; billing</h3>
          <p>Plan, AI conversation quota, payment, and invoices.</p>
        </div>
        <Button type="button" onClick={openCompare}>
          Compare plans
          <ArrowUpRight size={15} />
        </Button>
      </div>

      {subState === "Trial" && (
        <div className="state-banner trial">
          <Sparkles size={16} />
          <span>
            <b>You’re on a free trial.</b> Trial ends {resetLabel} — choose a
            plan to keep Ava answering.
          </span>
          <Button type="button" variant="secondary" onClick={openCompare}>
            Choose plan
          </Button>
        </div>
      )}
      {subState === "Expired" && (
        <div className="state-banner expired">
          <Zap size={16} />
          <span>
            <b>Your subscription has expired.</b> Ava has paused new
            conversations until you renew.
          </span>
          <Button type="button" variant="secondary" onClick={openCompare}>
            Renew plan
          </Button>
        </div>
      )}
      {subState === "Cancelled" && (
        <div className="state-banner cancelled">
          <Zap size={16} />
          <span>
            <b>Plan cancelled.</b> Access continues until {resetLabel}. Resume
            any time to keep your setup.
          </span>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setSubState("Active");
              notify("Subscription resumed (demo)");
            }}
          >
            Resume subscription
          </Button>
        </div>
      )}

      <div className="plan-hero">
        <span className="plan-hero-icon">
          <Zap size={18} />
        </span>
        <div>
          <small>Current plan</small>
          <h3>{active.name}</h3>
          <p>
            {formatPlanPrice(monthlyLabel(active, period))}/mo · billed{" "}
            {period === "yearly" ? "yearly" : "monthly"}
          </p>
        </div>
        <Badge tone={stateTone(subState)}>{subState}</Badge>
      </div>

      <div className="usage-stats">
        <div>
          <small>AI conversations used</small>
          <b>{used.toLocaleString()}</b>
          <em>of {total.toLocaleString()} this cycle</em>
        </div>
        <div>
          <small>Remaining quota</small>
          <b>{remaining.toLocaleString()}</b>
          <em>{100 - percentage}% of your allowance left</em>
        </div>
        <div>
          <small>{subState === "Trial" ? "Trial ends" : "Resets on"}</small>
          <b>{resetLabel}</b>
          <em>Rolling 30-day cycle</em>
        </div>
      </div>
      <div className="usage">
        <span>
          <b>Cycle usage</b>
          <small>
            {used.toLocaleString()} / {total.toLocaleString()} conversations
          </small>
        </span>
        <i>
          <em
            className={
              percentage >= 95 ? "critical" : percentage >= 80 ? "warn" : ""
            }
            style={{ width: `${percentage}%` }}
          />
        </i>
      </div>
      {percentage >= 80 && (
        <div className="notice">
          You have used {percentage}% of this cycle’s conversation allowance.
          Upgrade to keep Ava answering without interruption.
        </div>
      )}

      <div className="plans-heading">
        <div>
          <h4 className="settings-subheading">Plans</h4>
          <p className="muted-note">
            Change plans any time — differences are prorated.
          </p>
        </div>
        <div
          className="segmented billing-toggle"
          role="radiogroup"
          aria-label="Billing period"
        >
          {(["monthly", "yearly"] as const).map((value) => (
            <button
              type="button"
              key={value}
              role="radio"
              aria-checked={period === value}
              className={period === value ? "selected" : ""}
              onClick={() => setPeriod(value)}
            >
              {value === "monthly" ? "Monthly" : "Yearly · save 17%"}
            </button>
          ))}
        </div>
      </div>
      <div className="plan-grid">
        {plans.map((plan, index) => (
          <article
            className={`plan-card ${plan.popular ? "popular" : ""} ${plan.name === currentPlan ? "current" : ""}`}
            key={plan.name}
          >
            {plan.popular && <span className="plan-flag">Most popular</span>}
            <h4>{plan.name}</h4>
            <p className="plan-blurb">{plan.blurb}</p>
            <div className="plan-price">
              <b>{formatPlanPrice(monthlyLabel(plan, period))}</b>
              <span>/mo{period === "yearly" ? " · billed yearly" : ""}</span>
            </div>
            <ul className="plan-features">
              {plan.features.map((feature) => (
                <li key={feature}>
                  <Check size={13} />
                  {feature}
                </li>
              ))}
            </ul>
            {plan.name === currentPlan ? (
              <Button
                type="button"
                variant="secondary"
                disabled
                className="plan-cta"
              >
                Current plan
              </Button>
            ) : (
              <Button
                type="button"
                variant={plan.popular ? "primary" : "secondary"}
                className="plan-cta"
                onClick={() => choosePlan(plan)}
              >
                {index > currentIndex ? "Upgrade" : "Downgrade"} to {plan.name}
                <ArrowRight size={14} />
              </Button>
            )}
          </article>
        ))}
      </div>

      <h4 className="settings-subheading">Payment</h4>
      <div className="billing-columns">
        <div className="payment-card">
          <div className="payment-card-head">
            <span className="payment-icon">
              <CreditCard size={16} />
            </span>
            <b>Payment method</b>
            <Badge tone="gray">Placeholder</Badge>
          </div>
          <div className="payment-method-row">
            <span className="card-brand">VISA</span>
            <span className="payment-copy">
              <b>Visa ending in 4242</b>
              <small>Expires 08/28 · Default</small>
            </span>
            <Button
              type="button"
              variant="secondary"
              onClick={paymentPlaceholder}
            >
              Update
            </Button>
          </div>
          <p className="muted-note">
            Card details are managed securely by Stripe after connection.
            Nothing is stored in Avyrova.
          </p>
        </div>
        <div className="payment-card">
          <div className="payment-card-head">
            <span className="payment-icon">
              <MapPin size={16} />
            </span>
            <b>Billing address</b>
            <Badge tone="gray">Placeholder</Badge>
          </div>
          <address className="billing-address">
            {payload?.training.profile.name ?? "Business workspace"}
            <br />
            {payload?.training.profile.location ||
              "Billing address not configured"}
          </address>
          <Button
            type="button"
            variant="secondary"
            onClick={paymentPlaceholder}
          >
            Edit address
          </Button>
        </div>
      </div>

      <h4 className="settings-subheading">Invoices</h4>
      <div className="invoice-list">
        {demoInvoices.map((invoice) => (
          <div className="invoice" key={invoice.id}>
            <span>
              <b>{invoice.id}</b>
              <small>{invoice.date}</small>
            </span>
            <Badge tone="green">{invoice.status}</Badge>
            <b className="invoice-amount">{formatPlanPrice(invoice.amount)}</b>
            <button
              type="button"
              className="icon-button"
              aria-label={`Download ${invoice.id}`}
              onClick={() => notify(`${invoice.id} downloaded (demo)`)}
            >
              <Download size={15} />
            </button>
          </div>
        ))}
        <p className="muted-note">
          Invoices are generated automatically once Stripe billing is connected.
        </p>
      </div>

      {!configured && (
        <div className="state-preview">
          <small>Demo preview — subscription state</small>
          <div className="segmented">
            {" "}
            {(["Active", "Trial", "Expired", "Cancelled"] as const).map(
              (state) => (
                <button
                  type="button"
                  key={state}
                  className={subState === state ? "selected" : ""}
                  onClick={() => setSubState(state)}
                >
                  {state}
                </button>
              ),
            )}
          </div>
        </div>
      )}

      <Modal
        open={flowStep !== "closed"}
        wide={flowStep === "compare"}
        title={
          flowStep === "compare"
            ? "Compare plans"
            : flowStep === "confirm"
              ? `Confirm ${isUpgrade ? "upgrade" : "downgrade"}`
              : "Plan updated"
        }
        onClose={closeFlow}
      >
        {flowStep === "compare" && (
          <div className="compare-body">
            <div className="compare-scroll">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th aria-label="Feature" />
                    {plans.map((plan) => (
                      <th
                        key={plan.name}
                        className={plan.name === currentPlan ? "current" : ""}
                      >
                        {plan.name}
                        {plan.name === currentPlan && <em>Current</em>}
                        <b>{formatPlanPrice(monthlyLabel(plan, period))}/mo</b>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comparisonRows.map(([label, value]) => (
                    <tr key={label}>
                      <td>{label}</td>
                      {plans.map((plan) => (
                        <td
                          key={plan.name}
                          className={plan.name === currentPlan ? "current" : ""}
                        >
                          {value(plan)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="compare-actions">
              {plans.map((plan) =>
                plan.name === currentPlan ? (
                  <Button key={plan.name} variant="secondary" disabled>
                    Current plan
                  </Button>
                ) : (
                  <Button
                    key={plan.name}
                    variant={plan.popular ? "primary" : "secondary"}
                    onClick={() => choosePlan(plan)}
                  >
                    Choose {plan.name}
                  </Button>
                ),
              )}
            </div>
          </div>
        )}
        {flowStep === "confirm" && target && (
          <div className="upgrade-confirm">
            <div className="upgrade-summary">
              <span>
                <small>From</small>
                <b>{active.name}</b>
                <em>{formatPlanPrice(monthlyLabel(active, period))}/mo</em>
              </span>
              <ArrowRight size={17} />
              <span className="to">
                <small>To</small>
                <b>{target.name}</b>
                <em>{formatPlanPrice(monthlyLabel(target, period))}/mo</em>
              </span>
            </div>
            <ul className="upgrade-notes">
              <li>
                <Check size={13} />
                {target.conversations.toLocaleString()} AI conversations per
                month
              </li>
              <li>
                <Check size={13} />
                {target.seats} team members
              </li>
              <li>
                <Check size={13} />
                Change is prorated — you only pay the difference this cycle.
              </li>
              <li>
                <Check size={13} />
                No payment is taken in this preview. Stripe checkout comes
                later.
              </li>
            </ul>
            <div className="modal-actions">
              <Button
                variant="secondary"
                type="button"
                disabled={confirming}
                onClick={openCompare}
              >
                Back
              </Button>
              <Button
                type="button"
                disabled={confirming}
                onClick={confirmChange}
              >
                {confirming ? (
                  <>
                    <Loader2 className="spin" size={14} />
                    Updating…
                  </>
                ) : (
                  `Confirm ${isUpgrade ? "upgrade" : "downgrade"}`
                )}
              </Button>
            </div>
          </div>
        )}
        {flowStep === "success" && (
          <div className="upgrade-success">
            <span className="success-ring">
              <CheckCircle2 size={26} />
            </span>
            <h3>You’re on {currentPlan}</h3>
            <p>
              Your new allowance of {active.conversations.toLocaleString()} AI
              conversations is available immediately. This is a billing preview
              — no charge was made.
            </p>
            <Button type="button" onClick={closeFlow}>
              Done
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}
