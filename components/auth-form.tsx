"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MailCheck,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { AuthState } from "@/actions/auth";
import { Badge, Button, Field, Input, PasswordInput } from "@/components/ui";
import { ThemeToggle } from "@/components/app-shell";

type Mode = "login" | "signup" | "forgot" | "reset";
type AuthAction = (state: AuthState, formData: FormData) => Promise<AuthState>;

const content: Record<
  Mode,
  { eyebrow: string; title: string; body: string; submit: string }
> = {
  login: {
    eyebrow: "Welcome back",
    title: "Sign in to Avyrova",
    body: "Continue to your workspace and pick up every customer conversation.",
    submit: "Sign in",
  },
  signup: {
    eyebrow: "Start your trial",
    title: "Create your account",
    body: "Set up your AI receptionist and launch a secure Growth workspace.",
    submit: "Create account",
  },
  forgot: {
    eyebrow: "Account recovery",
    title: "Reset your password",
    body: "Enter your email and we’ll send a secure recovery link.",
    submit: "Send reset link",
  },
  reset: {
    eyebrow: "Secure your account",
    title: "Choose a new password",
    body: "Create a strong password you haven’t used for Avyrova before.",
    submit: "Update password",
  },
};

function Submit({ children }: { children: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      className="auth-submit"
      type="submit"
      disabled={pending}
      aria-busy={pending}
    >
      {pending ? (
        <>
          <LoaderCircle className="auth-spinner" size={17} />
          Working securely…
        </>
      ) : (
        <>
          {children}
          <ArrowRight size={17} />
        </>
      )}
    </Button>
  );
}

export function AuthForm({
  mode,
  action,
  next,
}: {
  mode: Mode;
  action: AuthAction;
  next?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const [submittedEmail, setSubmittedEmail] = useState("");
  const copy = content[mode];
  const showSuccess = Boolean(state?.success);

  return (
    <main className="auth-page">
      <span className="auth-theme-toggle">
        <ThemeToggle />
      </span>
      <AuthBrand />
      <section className="auth-panel">
        <div className="auth-mobile-brand">
          <BrandMark />
        </div>
        <motion.div
          className="auth-card"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {showSuccess ? (
            <EmailSuccess
              mode={mode}
              email={submittedEmail}
              message={state?.success ?? ""}
            />
          ) : (
            <>
              <header className="auth-card-head">
                <span className="auth-card-mark" aria-hidden="true">
                  <MessageSquare size={20} />
                  <Sparkles size={10} />
                </span>
                <Badge tone="green">
                  <Sparkles size={12} />
                  {copy.eyebrow}
                </Badge>
                <h1>{copy.title}</h1>
                <p>{copy.body}</p>
              </header>
              <form action={formAction} className="auth-form">
                {next && <input type="hidden" name="next" value={next} />}
                {mode === "signup" && (
                  <Field label="Full name">
                    <div className="auth-input">
                      <UserRound size={17} />
                      <Input
                        name="fullName"
                        autoComplete="name"
                        placeholder="Your full name"
                        required
                        minLength={2}
                      />
                    </div>
                  </Field>
                )}
                {mode !== "reset" && (
                  <Field label="Email address">
                    <div className="auth-input">
                      <Mail size={17} />
                      <Input
                        name="email"
                        type="email"
                        value={submittedEmail}
                        onChange={(event) =>
                          setSubmittedEmail(event.target.value)
                        }
                        autoComplete="email"
                        placeholder="you@company.com"
                        required
                      />
                    </div>
                  </Field>
                )}
                {["login", "signup", "reset"].includes(mode) && (
                  <Field label={mode === "reset" ? "New password" : "Password"}>
                    <div className="auth-input">
                      <LockKeyhole size={17} />
                      <PasswordInput
                        name="password"
                        autoComplete={
                          mode === "login" ? "current-password" : "new-password"
                        }
                        placeholder="At least 8 characters"
                        required
                        minLength={8}
                      />
                    </div>
                  </Field>
                )}
                {["signup", "reset"].includes(mode) && (
                  <Field label="Confirm password">
                    <div className="auth-input">
                      <ShieldCheck size={17} />
                      <PasswordInput
                        name="confirmPassword"
                        autoComplete="new-password"
                        placeholder="Repeat your password"
                        required
                        minLength={8}
                      />
                    </div>
                  </Field>
                )}
                {mode === "signup" && (
                  <p className="password-hint">
                    <ShieldCheck size={14} />
                    Use uppercase, lowercase, and a number.
                  </p>
                )}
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
                <Submit>{copy.submit}</Submit>
                {["login", "signup"].includes(mode) && (
                  <div className="auth-divider">
                    <span>or</span>
                  </div>
                )}
                {["login", "signup"].includes(mode) && (
                  <Button
                    className="google-button"
                    type="button"
                    variant="secondary"
                    disabled
                  >
                    <span className="google-mark">G</span>Continue with Google{" "}
                    <small>Coming soon</small>
                  </Button>
                )}
              </form>
              <AuthLinks mode={mode} />
            </>
          )}
        </motion.div>
        <p className="auth-legal">
          By continuing, you agree to Avyrova’s Terms and Privacy Policy.
        </p>
      </section>
    </main>
  );
}

function AuthBrand() {
  return (
    <aside className="auth-brand">
      <BrandMark />
      <div className="auth-brand-copy">
        <Badge tone="green">
          <span className="status-dot" />
          Ava AI Receptionist
        </Badge>
        <h2>Every conversation becomes an opportunity.</h2>
        <p>
          Avyrova gives service businesses a polished AI receptionist that
          responds, qualifies, and books around the clock.
        </p>
        <div className="auth-benefits">
          <Benefit text="AI receptionist available 24/7" />
          <Benefit text="Every lead captured automatically" />
          <Benefit text="Human takeover when needed" />
        </div>
      </div>
      <div className="auth-proof">
        <span>
          <CheckCircle2 size={18} />
        </span>
        <div>
          <b>Built for dependable growth</b>
          <small>Private by design · Available 24/7</small>
        </div>
      </div>
    </aside>
  );
}

function BrandMark() {
  return (
    <Link href="/login" className="auth-logo" aria-label="Avyrova sign in">
      <span className="logo-mark">
        <MessageSquare size={19} />
        <Sparkles size={10} />
      </span>
      <span>
        <b>Avyrova</b>
        <small>AI Receptionist</small>
      </span>
    </Link>
  );
}

function Benefit({ text }: { text: string }) {
  return (
    <span>
      <i>
        <Check size={14} />
      </i>
      {text}
    </span>
  );
}

function EmailSuccess({
  mode,
  email,
  message,
}: {
  mode: Mode;
  email: string;
  message: string;
}) {
  const confirmation = mode === "signup";
  return (
    <motion.div
      className="auth-success"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
    >
      <span className="auth-success-icon">
        <MailCheck size={28} />
      </span>
      <Badge tone="green">
        {confirmation ? "Confirmation sent" : "Email sent"}
      </Badge>
      <h1>
        {confirmation
          ? "Check your inbox"
          : mode === "reset"
            ? "Password updated"
            : "Recovery link sent"}
      </h1>
      <p>{message}</p>
      {email && (
        <div className="auth-email-pill">
          <Mail size={15} />
          {email}
        </div>
      )}
      {confirmation && (
        <ol className="auth-next-steps">
          <li>
            <span>1</span>Open the confirmation email
          </li>
          <li>
            <span>2</span>Confirm your Avyrova account
          </li>
          <li>
            <span>3</span>Create your first workspace
          </li>
        </ol>
      )}
      <Link className="button button-primary" href="/login">
        Return to sign in
        <ArrowRight size={17} />
      </Link>
      <small>
        Didn’t receive it? Check spam or wait a minute before trying again.
      </small>
    </motion.div>
  );
}

function AuthLinks({ mode }: { mode: Mode }) {
  if (mode === "login")
    return (
      <div className="auth-links">
        <Link href="/forgot-password">Forgot password?</Link>
        <span>
          New to Avyrova? <Link href="/signup">Create an account</Link>
        </span>
      </div>
    );
  if (mode === "signup")
    return (
      <div className="auth-links">
        <span>
          Already have an account? <Link href="/login">Sign in</Link>
        </span>
      </div>
    );
  return (
    <div className="auth-links">
      <Link href="/login">← Return to sign in</Link>
    </div>
  );
}
