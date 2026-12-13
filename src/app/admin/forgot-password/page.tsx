"use client";

import { ForgotPasswordForm, STAFF_RESET } from "@/components/PasswordReset";
import { usePageTitle } from "@/lib/store-config";

export default function Page() {
  usePageTitle("Reset staff password");
  return <ForgotPasswordForm paths={STAFF_RESET} intro="Enter your staff email and we'll send you a link to set a new password." />;
}
