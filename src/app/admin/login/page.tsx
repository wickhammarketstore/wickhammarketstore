"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase, errorMessage } from "@/lib/supabase";
import { roleForUser, useAuth } from "@/lib/auth";
import { usePageTitle } from "@/lib/store-config";

export default function AdminLoginPage() {
  usePageTitle("Staff sign in");
  const router = useRouter();
  const { user, role, loading } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && user && role === "staff") router.replace("/admin");
  }, [loading, user, role, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.user) {
      setBusy(false);
      setError(errorMessage(error));
      return;
    }
    if ((await roleForUser(data.user.id)) !== "staff") {
      await supabase.auth.signOut();
      setBusy(false);
      setError("This account does not have staff access.");
      return;
    }
    router.replace("/admin");
  }

  return (
    <div className="card narrow">
      <h1>Staff sign in</h1>
      <p className="muted small" style={{ marginTop: 0 }}>For shop staff only. Customers sign in on the main site.</p>
      <form onSubmit={onSubmit}>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="small" style={{ margin: ".4rem 0 0", textAlign: "right" }}><Link href="/admin/forgot-password">Forgot password?</Link></p>
        </div>
        {error ? <div className="notice error" style={{ marginTop: "1rem" }}>{error}</div> : null}
        <button className="btn block" style={{ marginTop: "1.2rem" }} disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
