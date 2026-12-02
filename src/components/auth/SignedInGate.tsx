"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useAuthUser } from "../../lib/supabase/use-auth-user";
import { LoadingState } from "../shared/LoadingState";

type SignedInGateVariant = "home" | "accounts" | "plan";

const SIGNED_OUT_CONTENT = {
  home: {
    eyebrow: "A clearer way to see your money",
    heading: "Make your money make sense.",
    description:
      "Bring your accounts, spending, and plans into one clear picture. See what you can do next, at your own pace.",
    sampleLabel: "Explore the demo",
    reassurance: "Start with a demo. No bank connection required.",
  },
  accounts: {
    eyebrow: "Your accounts, together",
    heading: "See the whole picture.",
    description:
      "Keep the money you have and the money you owe in one place. Know where you stand before making your next move.",
    sampleLabel: "View sample accounts",
    reassurance: "You enter the numbers. Your real accounts stay private.",
  },
  plan: {
    eyebrow: "A plan that feels possible",
    heading: "Give every dollar a direction.",
    description:
      "Turn your money picture into a monthly plan. See bills, everyday spending, and goals side by side.",
    sampleLabel: "View sample plan",
    reassurance: "Preview the plan with example numbers first.",
  },
} as const;

const HOME_PREVIEW_STEPS = [
  { title: "See it together", detail: "Accounts and debts in one view." },
  { title: "Make a plan", detail: "Choose where your money goes." },
  {
    title: "Know your next move",
    detail: "See what your plan leaves available.",
  },
] as const;

function ExampleLabel({ children }: Readonly<{ children: ReactNode }>) {
  return <span className="showcase-example-label">Example · {children}</span>;
}

function AccountsExample() {
  return (
    <div className="showcase-content showcase-content--accounts">
      <div className="showcase-total">
        <span>Your money picture</span>
        <strong>$3,850</strong>
        <small>What you have minus what you owe</small>
      </div>
      <div className="showcase-account-list">
        <div className="showcase-account-row">
          <span className="showcase-account-icon" aria-hidden="true">
            ↗
          </span>
          <span>
            Everyday account<small>Money you have</small>
          </span>
          <strong>$4,800</strong>
        </div>
        <div className="showcase-account-row">
          <span
            className="showcase-account-icon showcase-account-icon--savings"
            aria-hidden="true"
          >
            ✦
          </span>
          <span>
            Savings<small>Money set aside</small>
          </span>
          <strong>$1,250</strong>
        </div>
        <div className="showcase-account-row">
          <span
            className="showcase-account-icon showcase-account-icon--debt"
            aria-hidden="true"
          >
            ↘
          </span>
          <span>
            Credit card<small>Money you owe</small>
          </span>
          <strong>−$2,200</strong>
        </div>
      </div>
    </div>
  );
}

function PlanExample() {
  return (
    <div className="showcase-content showcase-content--plan">
      <div className="showcase-plan-head">
        <span>Monthly money to plan</span>
        <strong>$2,400</strong>
      </div>
      <div className="showcase-plan-track" aria-hidden="true">
        <span className="showcase-plan-track--essentials" />
        <span className="showcase-plan-track--goals" />
        <span className="showcase-plan-track--flexible" />
      </div>
      <div className="showcase-plan-list">
        <div>
          <span>
            <i className="showcase-dot showcase-dot--essentials" /> Essentials
          </span>
          <strong>$1,200</strong>
        </div>
        <div>
          <span>
            <i className="showcase-dot showcase-dot--goals" /> Goals
          </span>
          <strong>$600</strong>
        </div>
        <div>
          <span>
            <i className="showcase-dot showcase-dot--flexible" /> Flexible
          </span>
          <strong>$600</strong>
        </div>
      </div>
      <p className="showcase-plan-note">
        A simple starting point you can shape to fit your life.
      </p>
    </div>
  );
}

function OutlookExample() {
  return (
    <div className="showcase-content showcase-content--outlook">
      <div className="showcase-outlook-icon" aria-hidden="true">
        ↗
      </div>
      <span>After your planned essentials</span>
      <strong>$1,200</strong>
      <p>Available for goals and everyday choices in this example.</p>
      <div className="showcase-outlook-foot">
        <span>Plan with the full picture</span>
        <span aria-hidden="true">✦</span>
      </div>
    </div>
  );
}

function SignedOutHomePreview() {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const [interacting, setInteracting] = useState(false);

  useEffect(() => {
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (paused || interacting || reducedMotion) return;
    const timer = window.setInterval(() => {
      setStep((current) => (current + 1) % HOME_PREVIEW_STEPS.length);
    }, 4400);
    return () => {
      window.clearInterval(timer);
    };
  }, [paused, interacting]);

  const current = HOME_PREVIEW_STEPS[step];
  if (!current) return null;

  return (
    <div
      className="signed-out-showcase signed-out-showcase--home"
      role="region"
      aria-label="How moni2go works"
      onMouseEnter={() => {
        setInteracting(true);
      }}
      onMouseLeave={() => {
        setInteracting(false);
      }}
      onFocus={() => {
        setInteracting(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setInteracting(false);
      }}
    >
      <div className="showcase-window">
        <div className="showcase-window-top">
          <span className="showcase-window-brand">
            <span aria-hidden="true">✦</span> moni2go
          </span>
          <ExampleLabel>your money</ExampleLabel>
        </div>
        <div className="showcase-stage" key={step}>
          {step === 0 && <AccountsExample />}
          {step === 1 && <PlanExample />}
          {step === 2 && <OutlookExample />}
        </div>
      </div>
      <div className="showcase-controls">
        <div className="showcase-step-copy" aria-live="off">
          <span>
            0{String(step + 1)} / 0{String(HOME_PREVIEW_STEPS.length)}
          </span>
          <strong>{current.title}</strong>
          <small>{current.detail}</small>
        </div>
        <div className="showcase-step-buttons" aria-label="Preview steps">
          {HOME_PREVIEW_STEPS.map((previewStep, index) => (
            <button
              key={previewStep.title}
              type="button"
              aria-label={`Show step ${String(index + 1)}`}
              aria-pressed={step === index}
              onClick={() => {
                setStep(index);
                setPaused(true);
              }}
            >
              <span />
            </button>
          ))}
          <button
            className="showcase-pause"
            type="button"
            aria-label={paused ? "Play preview" : "Pause preview"}
            onClick={() => {
              setPaused((value) => !value);
            }}
          >
            {paused ? "▶" : "Ⅱ"}
          </button>
        </div>
      </div>
    </div>
  );
}

function SignedOutExample({
  variant,
}: Readonly<{ variant: "accounts" | "plan" }>) {
  return (
    <div
      className={`signed-out-showcase signed-out-showcase--${variant}`}
      role="region"
      aria-label={`Sample ${variant} preview`}
    >
      <div className="showcase-window">
        <div className="showcase-window-top">
          <span className="showcase-window-brand">
            <span aria-hidden="true">✦</span> moni2go
          </span>
          <ExampleLabel>
            {variant === "accounts" ? "accounts" : "monthly plan"}
          </ExampleLabel>
        </div>
        {variant === "accounts" ? <AccountsExample /> : <PlanExample />}
      </div>
      <p className="showcase-disclaimer">
        Illustrative numbers. Your actual information is visible only after
        sign-in.
      </p>
    </div>
  );
}

export function SignedInGate({
  children,
  variant,
}: Readonly<{ children: ReactNode; variant: SignedInGateVariant }>) {
  const auth = useAuthUser();
  const content = SIGNED_OUT_CONTENT[variant];
  if (auth.status === "loading")
    return <LoadingState label="Checking your account…" />;
  if (auth.status === "signed-out")
    return (
      <section
        className={`signed-out-card signed-out-card--${variant}`}
        data-signed-out-variant={variant}
      >
        <div className="signed-out-intro">
          <p className="eyebrow">{content.eyebrow}</p>
          <div className="signed-out-copy">
            <h1>{content.heading}</h1>
            <p>{content.description}</p>
          </div>
          <div className="signed-out-actions">
            <Link className="button button-primary" href="/auth">
              Sign in or create account
            </Link>
            <Link className="button button-secondary" href="/explore">
              {content.sampleLabel}
            </Link>
          </div>
          <p className="signed-out-reassurance">
            <span aria-hidden="true">✦</span> {content.reassurance}
          </p>
        </div>
        {variant === "home" ? (
          <SignedOutHomePreview />
        ) : (
          <SignedOutExample variant={variant} />
        )}
        <nav className="signed-out-route-nav" aria-label="Explore moni2go">
          <span>Explore moni2go</span>
          <div>
            <Link
              href="/"
              aria-current={variant === "home" ? "page" : undefined}
            >
              Home
            </Link>
            <Link
              href="/accounts"
              aria-current={variant === "accounts" ? "page" : undefined}
            >
              Accounts
            </Link>
            <Link
              href="/plan"
              aria-current={variant === "plan" ? "page" : undefined}
            >
              Plan
            </Link>
          </div>
        </nav>
      </section>
    );
  return children;
}
