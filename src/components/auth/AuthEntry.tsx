"use client";

import Link from "next/link";
import { AuthForm } from "./AuthForm";
import { useAuthUser } from "../../lib/supabase/use-auth-user";
import { LoadingState } from "../shared/LoadingState";

export function AuthEntry() {
  const auth = useAuthUser();

  if (auth.status === "loading") {
    return (
      <div className="auth-entry">
        <LoadingState label="Checking your account…" />
      </div>
    );
  }

  if (auth.status === "signed-in") {
    return (
      <div className="auth-entry">
        <div className="auth-entry-heading">
          <p className="eyebrow">Welcome back</p>
          <h2>You’re already signed in.</h2>
          <p>Your private money workspace is ready.</p>
        </div>
        <div className="auth-panel">
          <Link className="button button-primary button-full" href="/">
            Continue to moni2go
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-entry">
      <div className="auth-entry-heading">
        <p className="eyebrow">Welcome to moni2go</p>
        <h2>Make it yours.</h2>
        <p>
          Sign in or create an account to keep your private money picture
          available across devices.
        </p>
      </div>
      <AuthForm />
    </div>
  );
}
