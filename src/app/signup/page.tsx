"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { GoogleButton } from "@/components/GoogleButton";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase, errorMessage } from "@/lib/supabase";
import { usePageTitle } from "@/lib/store-config";

function SignupForm() {
  usePageTitle("Create account");
  const router = useRouter();
  const params = useSearchParams();
  const rawNext = params.get("next");
  const next = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/admin") ? rawNext : "/";
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
        emailRedirectTo: `${window.location.origin}/login`,
      },
    });
    setBusy(false);
    if (error) {
      setError(errorMessage(error));
      return;
    }
    if (data.session) router.replace(next);
    else setCheckEmail(true); // email confirmation is switched on for this project
  }

  if (checkEmail) {
    return (
      <div className="card narrow">
        <h1>Check your email</h1>
        <p>We&apos;ve sent a confirmation link to <strong>{email}</strong>. Open it, then sign in.</p>
        <Link href="/login" className="btn">Go to sign in</Link>
      </div>
    );
  }

  return (
    <div className="card narrow">
      <h1>Create an account</h1>
      <GoogleButton next={next} />
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="name">Full name</label>
          <input id="name" autoComplete="name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <div className="hint">Staff use this to hand over your order.</div>
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <div className="hint">At least 8 characters.</div>
        </div>
        {error ? <div className="notice error" style={{ marginTop: "1rem" }}>{error}</div> : null}
        <button className="btn block" style={{ marginTop: "1.2rem" }} disabled={busy}>
          {busy ? "Creating account…" : "Create account"}
        </button>
              <p className="muted small" style={{ marginTop: "0.8rem" }}>
          By creating an account you agree to our <Link href="/terms">terms</Link> and <Link href="/privacy">privacy policy</Link>.
        </p>
      </form>
      <p className="muted small" style={{ marginTop: "1rem" }}>
        Already have an account? <Link href="/login">Sign in</Link>
      </p>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
