import { createFileRoute } from "@tanstack/react-router";
import { PasswordRecovery } from "@/components/PasswordRecovery";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({ meta: pageMeta("Forgot password — SocialPro", "Recover access to your SocialPro account with a secure email link.") }),
  component: ForgotPassword,
});

function ForgotPassword() { return <PasswordRecovery />; }