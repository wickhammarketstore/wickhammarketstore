"use client";

import { NewPasswordForm, CUSTOMER_RESET } from "@/components/PasswordReset";
import { usePageTitle } from "@/lib/store-config";

export default function Page() {
  usePageTitle("Set a new password");
  return <NewPasswordForm paths={CUSTOMER_RESET} />;
}
