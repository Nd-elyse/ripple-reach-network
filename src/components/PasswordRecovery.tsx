import { Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, KeyRound, LoaderCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function PasswordRecovery({ reset = false }: { reset?: boolean }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [sessionState, setSessionState] = useState<"checking" | "ready" | "missing">(reset ? "checking" : "ready");

  useEffect(() => {
    if (!reset) return;
    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setSessionState(session ? "ready" : "missing");
    });
    void supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!active) return;
      setSessionState(data.session ? "ready" : "missing");
      if (sessionError) setError("Your recovery link could not be verified. Request a new link.");
    }).catch(() => {
      if (active) { setSessionState("missing"); setError("Could not reach the account service. Please try again."); }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [reset]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (reset && password !== confirmation) {
      setError("Your passwords do not match.");
      return;
    }
    if (reset && sessionState !== "ready") return;
    setBusy(true);
    try {
      const result = reset
        ? await supabase.auth.updateUser({ password })
        : await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
      if (result.error) throw result.error;
      setPassword("");
      setConfirmation("");
      setDone(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not reach the account service. Please try again.");
    } finally { setBusy(false); }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-10">
      <div className="w-full max-w-sm">
        <Link to="/auth" className="mb-10 block font-display text-2xl font-bold">Social<span className="text-primary">Pro</span></Link>
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-lg bg-accent text-primary">
          {done ? <CheckCircle2 aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
        </div>
        <h1 className="font-display text-3xl font-bold">{done ? (reset ? "Password updated" : "Check your email") : (reset ? "Set a new password" : "Forgot password?")}</h1>
        <p className="mb-6 mt-3 text-sm text-muted-foreground">
          {done ? (reset ? "Your new password is ready. You can now sign in." : "If an account exists for this email, you’ll receive a password recovery link.") : (reset ? "Choose a new password for your SocialPro account." : "Enter your email to receive a password recovery link.")}
        </p>
        {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
        {!done && sessionState === "checking" && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="h-4 w-4 animate-spin motion-reduce:animate-none" />Checking your link…</p>}
        {!done && reset && sessionState === "missing" && <div className="space-y-4"><p role="alert" className="text-sm text-muted-foreground">This recovery link is missing or has expired.</p><Button asChild className="w-full"><Link to="/forgot-password">Request a new link</Link></Button></div>}
        {!done && sessionState === "ready" && <form onSubmit={submit} className="space-y-4">
          {reset ? <>
            <div className="space-y-1.5"><Label htmlFor="new-password">New password</Label><Input id="new-password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} /></div>
            <div className="space-y-1.5"><Label htmlFor="confirm-password">Confirm password</Label><Input id="confirm-password" type="password" autoComplete="new-password" minLength={6} required value={confirmation} onChange={e => setConfirmation(e.target.value)} disabled={busy} /></div>
          </> : <div className="space-y-1.5"><Label htmlFor="recovery-email">Email</Label><Input id="recovery-email" type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} disabled={busy} /></div>}
          <Button type="submit" className="w-full" disabled={busy}>{busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" />}{busy ? "Please wait…" : reset ? "Update password" : "Send recovery link"}</Button>
        </form>}
        {done && <Button asChild className="w-full"><Link to="/auth">Back to sign in</Link></Button>}
        {!done && <Button variant="link" className="mt-6 px-0" asChild><Link to="/auth"><ArrowLeft />Back to sign in</Link></Button>}
      </div>
    </main>
  );
}