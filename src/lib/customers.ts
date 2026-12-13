/** A customer account as the staff_customers() RPC returns it (staff only). */
export type Customer = {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  sign_in: string;
  joined_at: string;
  last_sign_in_at: string | null;
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
};

/** "email + google" -> "Email + Google" */
export const signInLabel = (s: string) =>
  s.split(" + ").map((x) => (x === "google" ? "Google" : x === "email" ? "Email" : x)).join(" + ");

/** Two initials for the avatar: "Sai Krishna" -> "SK", no name -> first letter of the email. */
export function initials(c: Pick<Customer, "full_name" | "email">): string {
  const parts = (c.full_name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length) return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  return (c.email[0] ?? "?").toUpperCase();
}

export const customerHref = (id: string) => `/admin/customer?id=${id}`;

/** A steady colour (0-3) per customer for their initials. */
export function avatarTone(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 4;
}
