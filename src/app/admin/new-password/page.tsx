"use client";

import { NewPasswordForm, STAFF_RESET } from "@/components/PasswordReset";
import { usePageTitle } from "@/lib/store-config";

export default function Page() {
  usePageTitle("Set a new password");
  return <NewPasswordForm paths={STAFF_RESET} />;
}
