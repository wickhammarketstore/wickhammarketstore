#!/usr/bin/env node
/**
 * Create (or promote) a staff account for this store's Supabase project.
 *
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     node scripts/create-staff.mjs staff@example.com 'StrongPassword' 'Display Name'
 *
 * Values are also read from .env.local (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).
 * The service-role key bypasses all security — keep it on your machine only.
 */
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function loadEnvFile(path) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
loadEnvFile(".env.local");

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const [email, password, fullName = "Staff"] = process.argv.slice(2);

if (!url || !serviceKey || !email || !password) {
  console.error("Usage: node scripts/create-staff.mjs <email> <password> [full name]");
  console.error("Needs SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

let userId;
const created = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: fullName },
});
if (created.error) {
  // Already exists? Find and promote it.
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  const existing = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (!existing) {
    console.error("Could not create user:", created.error.message);
    process.exit(1);
  }
  userId = existing.id;
  console.log("User already existed; promoting to staff.");
} else {
  userId = created.data.user.id;
}

const { error: roleError } = await admin
  .from("profiles")
  .upsert({ id: userId, role: "staff", full_name: fullName }, { onConflict: "id" });
if (roleError) {
  console.error("Could not set staff role:", roleError.message);
  process.exit(1);
}
console.log(`Staff account ready: ${email}`);
