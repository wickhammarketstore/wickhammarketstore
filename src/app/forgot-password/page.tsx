"use client";

import { ForgotPasswordForm, CUSTOMER_RESET } from "@/components/PasswordReset";
import { usePageTitle } from "@/lib/store-config";

export default function Page() {
  usePageTitle("Reset your password");
  return <ForgotPasswordForm paths={CUSTOMER_RESET} intro="Enter the email you use to sign in and we'll send you a link to set a new password." />;
}
