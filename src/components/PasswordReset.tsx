"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase, errorMessage } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { Spinner } from "@/components/Guards";

const MIN_LENGTH = 8;

/** Where each kind of account requests a link, lands from the email, and goes afterwards. */
export type ResetPaths = {
  role: Role;
  forgot: string; // page to request a link
  landing: string; // page the email link opens
  login: string;
  loginLabel: string;
  after: string; // where to go once the password is saved
  afterLabel: string;
};

export const STAFF_RESET: ResetPaths = {
  role: "staff",
  forgot: "/admin/forgot-password",
  landing: "/admin/new-password",
  login: "/admin/login",
  loginLabel: "Back to staff sign in",
  after: "/admin",
  afterLabel: "the staff portal",
};

export const CUSTOMER_RESET: ResetPaths = {
  role: "customer",
  forgot: "/forgot-password",
  landing: "/new-password",
  login: "/login",
  loginLabel: "Back to sign in",
  after: "/",
  afterLabel: "the shop",
};

/** Asks for an email and sends a reset link. The reply never reveals whether the email has an account. */
export function ForgotPasswordForm({ paths, intro }: { paths: ResetPaths; intro: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}${paths.landing}`,
    });
    setBusy(false);
    // Only a rate limit is worth reporting; anything else gets the same reply.
    if (error && /rate|seconds|too many/i.test(error.message)) {
      setError("Too many requests. Please wait a minute and try again.");
      return;
    }
    setSent(true);
  }

  return (
    <div className="card narrow">
      <h1>Reset your password</h1>
      {sent ? (
        <>
          <div className="notice" role="status">
            If <strong>{email.trim()}</strong> has an account, we've emailed it a link to set a new password.
            The link works once and expires after an hour.
          </div>
          <p className="muted small">Nothing arrived after a few minutes? Check your spam folder, or try again.</p>
        </>
      ) : (
        <form onSubmit={onSubmit}>
          <p className="muted small" style={{ marginTop: 0 }}>{intro}</p>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {error ? <div className="notice error" style={{ marginTop: "1rem" }}>{error}</div> : null}
          <button className="btn block" style={{ marginTop: "1.2rem" }} disabled={busy}>
            {busy ? "Sending…" : "Send reset link"}
          </button>
        </form>
      )}
      <p className="small" style={{ marginTop: "1.2rem", textAlign: "center" }}>
        <Link href={paths.login}>{paths.loginLabel}</Link>
      </p>
    </div>
  );
}

/**
 * Where the reset email's link lands. Supabase signs the person in from the
 * link; this sets the new password on that session.
 */
export function NewPasswordForm({ paths }: { paths: ResetPaths }) {
  const router = useRouter();
  const { user, role, loading } = useAuth();
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    // An expired or already-used link comes back with the error in the URL.
    const params = new URLSearchParams(window.location.hash.slice(1) || window.location.search.slice(1));
    if (params.get("error")) setLinkError(params.get("error_description")?.replace(/\+/g, " ") || "This link is not valid.");
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < MIN_LENGTH) return setError(`Use at least ${MIN_LENGTH} characters.`);
    if (password !== confirm) return setError("The two passwords don't match.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(/different from the old/i.test(error.message) ? "Choose a password you haven't used before." : errorMessage(error));
    setDone(true);
    setTimeout(() => router.replace(paths.after), 1500);
  }

  if (loading) return <Spinner />;

  if (linkError || !user || role !== paths.role) {
    return (
      <div className="card narrow">
        <h1>Link expired</h1>
        <div className="notice error">
          {linkError && !/expired|invalid/i.test(linkError) ? linkError : "This reset link has expired or has already been used."}
        </div>
        <p style={{ marginTop: "1.2rem" }}>
          <Link className="btn block" href={paths.forgot}>Send a new link</Link>
        </p>
        <p className="small" style={{ textAlign: "center" }}><Link href={paths.login}>{paths.loginLabel}</Link></p>
      </div>
    );
  }

  return (
    <div className="card narrow">
      <h1>Set a new password</h1>
      {done ? (
        <div className="notice" role="status">Password changed. Taking you to {paths.afterLabel}…</div>
      ) : (
        <form onSubmit={onSubmit}>
          <p className="muted small" style={{ marginTop: 0 }}>For <strong>{user.email}</strong>. Use at least {MIN_LENGTH} characters.</p>
          <input type="email" autoComplete="username" value={user.email ?? ""} readOnly hidden />
          <div className="field">
            <label htmlFor="password">New password</label>
            <input id="password" type="password" autoComplete="new-password" required minLength={MIN_LENGTH} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="confirm">Type it again</label>
            <input id="confirm" type="password" autoComplete="new-password" required minLength={MIN_LENGTH} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {error ? <div className="notice error" style={{ marginTop: "1rem" }}>{error}</div> : null}
          <button className="btn block" style={{ marginTop: "1.2rem" }} disabled={busy}>
            {busy ? "Saving…" : "Save new password"}
          </button>
        </form>
      )}
    </div>
  );
}
