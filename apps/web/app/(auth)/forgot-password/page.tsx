import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { copy } from "@/lib/copy";

export const metadata: Metadata = { title: copy.auth.forgotTitle, robots: { index: false, follow: true } };

export default function ForgotPasswordPage() {
  return (
    <AuthCard title={copy.auth.forgotTitle} description={copy.auth.forgotBody} backHref="/login">
      <ForgotPasswordForm />
    </AuthCard>
  );
}
