import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = Boolean(url && key);

/** Browser Supabase client. Env vars are inlined at build time. */
export const supabase: SupabaseClient = createClient(
  url || "https://not-configured.supabase.co",
  key || "not-configured",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } },
);

/** Turn a Supabase/PostgREST error into a message fit for the UI. */
export function errorMessage(err: unknown): string {
  if (!err) return "Something went wrong.";
  if (typeof err === "string") return err;
  const e = err as { message?: string };
  return e.message || "Something went wrong.";
}
