import type { Metadata } from "next";
import Link from "next/link";
import { AuthForm } from "../../components/auth/AuthForm";
import { hasSupabaseConfig } from "../../lib/supabase/config";

export const metadata: Metadata = { title: "Sign in" };

export default function AuthPage() {
  return (
    <section className="section shell auth-page auth-page--welcome">
      <div className="auth-story">
        <p className="eyebrow">Your next chapter starts here</p>
        <h1>A clearer picture starts with one small step.</h1>
        <p className="auth-story-lead">
          Bring your accounts and plans together. Then make decisions with more
          confidence and less guesswork.
        </p>
        <div className="auth-story-art" aria-hidden="true">
          <div className="auth-story-art-top">
            <span>YOUR MONEY</span>
            <span>✦</span>
          </div>
          <div className="auth-story-art-line">
            <span>Accounts</span>
            <span>✓</span>
          </div>
          <div className="auth-story-art-line">
            <span>Monthly plan</span>
            <span>✓</span>
          </div>
          <div className="auth-story-art-result">
            One clear view <span>↗</span>
          </div>
        </div>
        <p className="auth-story-foot">
          No bank connection required · Explore with example numbers first
        </p>
      </div>
      <div className="auth-entry">
        <div className="auth-entry-heading">
          <p className="eyebrow">Welcome to moni2go</p>
          <h2>Make it yours.</h2>
          <p>
            Sign in or create an account to keep your private money picture
            available across devices.
          </p>
        </div>
        {hasSupabaseConfig() ? (
          <AuthForm />
        ) : (
          <div className="auth-panel setup-panel">
            <h2>Cloud accounts are not configured yet</h2>
            <p>
              Add the Supabase project URL and publishable key to the deployment
              environment. Local mode and demos still work normally.
            </p>
            <Link className="button button-primary button-full" href="/explore">
              Try a demo
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
