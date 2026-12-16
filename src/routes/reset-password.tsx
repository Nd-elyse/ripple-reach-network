import { createFileRoute } from "@tanstack/react-router";
import { PasswordRecovery } from "@/components/PasswordRecovery";
import { pageMeta } from "@/lib/page-meta";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: pageMeta("Reset password — SocialPro", "Set a new password to securely access your SocialPro account.") }),
  component: ResetPassword,
});

function ResetPassword() { return <PasswordRecovery reset />; }