"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, errorMessage } from "@/lib/supabase";
import { roleForUser } from "@/lib/auth";
import { usePageTitle } from "@/lib/store-config";

function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/admin") ? next : "/";
}

function LoginForm() {
  usePageTitle("Sign in");
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [staffAccount, setStaffAccount] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setStaffAccount(false);
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) {
      setBusy(false);
      setError(errorMessage(error));
      return;
    }
    if ((await roleForUser(data.user.id)) === "staff") {
      await supabase.auth.signOut();
      setBusy(false);
      setStaffAccount(true);
      return;
    }
    router.replace(next);
  }

  return (
    <div className="card narrow">
      <h1>Sign in</h1>
      <GoogleButton next={next} />
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="small" style={{ margin: ".4rem 0 0", textAlign: "right" }}><Link href="/forgot-password">Forgot password?</Link></p>
        </div>
        {error ? <div className="notice error" style={{ marginTop: "1rem" }}>{error}</div> : null}
        {staffAccount ? (
          <div className="notice error" style={{ marginTop: "1rem" }}>
            This is a staff account. Please sign in on the <Link href="/admin/login">staff portal</Link>.
          </div>
        ) : null}
        <button className="btn block" style={{ marginTop: "1.2rem" }} disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
      <p className="muted small" style={{ marginTop: "1rem" }}>
        New here? <Link href={`/signup${next !== "/" ? `?next=${encodeURIComponent(next)}` : ""}`}>Create an account</Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
