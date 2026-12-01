"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { requestRecoveryAction, resetPasswordAction } from "@/lib/auth/actions";
import { AuthFrame } from "./auth-frame";

export function RecoveryScreen({ reset = false }: { reset?: boolean }) {
  const token = useRef("");
  const recoveryCode = useRef("");
  const [ready, setReady] = useState(!reset), [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false), [done, setDone] = useState(false), [invalid, setInvalid] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!reset) return;
    // Tokens in fragments avoid server request logs. PKCE query codes also
    // work in the browser that requested the email. Strip either immediately.
    let task: ReturnType<typeof setTimeout> | undefined;
    function readLink() {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) recoveryCode.current = code;
      if (fragment.get("type") === "recovery") token.current = fragment.get("token_hash") || "";
      window.history.replaceState(null, "", window.location.pathname);
      if (task) clearTimeout(task);
      task = setTimeout(() => { setInvalid(!token.current && !recoveryCode.current); setReady(true); setError(""); setDone(false); }, 0);
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => { if (task) clearTimeout(task); window.removeEventListener("hashchange", readLink); };
  }, [reset]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return;
    const form = event.currentTarget, values = new FormData(form);
    setBusy(true); setError("");
    try {
      if (!reset) {
        const result = await requestRecoveryAction(String(values.get("email") || ""));
        if (result.error) setError(result.error); else { form.reset(); setDone(true); }
      } else {
        const result = await resetPasswordAction({ tokenHash: token.current, code: recoveryCode.current, password: String(values.get("password") || ""), confirmation: String(values.get("confirmation") || ""), totpCode: String(values.get("totpCode") || "") });
        if (result.error) { setError(result.error); if (result.invalid) { setInvalid(true); token.current = ""; recoveryCode.current = ""; } if (result.changed) { form.reset(); token.current = ""; recoveryCode.current = ""; setDone(true); } }
        else { form.reset(); token.current = ""; recoveryCode.current = ""; setDone(true); }
      }
    } catch { setError("This request could not be completed. Please try again."); }
    finally { setBusy(false); }
  }
  return <AuthFrame pose={done ? "cheer" : "think"} label={reset ? "Choose a new password" : "Reset your password"}>
    <h1 className="login-title">{reset ? "New password" : "Reset password"}</h1>
    {!ready ? <p className="login-hint" role="status">One moment…</p> : done ? <p className="login-notice" role="status">{reset ? "Password changed. Sign in with your new password." : "If that email has an account, a reset link is on its way."}</p> : invalid ? <p className="login-error" role="alert">{error || "This link has expired or was already used. Request a new one."}</p> : <form onSubmit={submit} noValidate aria-busy={busy}>
      {!reset ? <><label className="sr-only" htmlFor="recovery-email">Email</label><input className="login-input" id="recovery-email" name="email" type="email" autoComplete="email" placeholder="Email" required disabled={busy} /></> : <>
        <div className="login-password">
          <label className="sr-only" htmlFor="new-password">New password</label>
          <input className="login-input" id="new-password" name="password" type={visible ? "text" : "password"} autoComplete="new-password" placeholder="New password" minLength={15} required disabled={busy} aria-describedby="new-password-help" />
          <button type="button" className="login-eye" onClick={() => setVisible(v => !v)} aria-label={visible ? "Hide password" : "Show password"}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
        </div>
        <label className="sr-only" htmlFor="confirm-password">Confirm new password</label>
        <input className="login-input" id="confirm-password" name="confirmation" type={visible ? "text" : "password"} autoComplete="new-password" placeholder="Confirm new password" required disabled={busy} />
        <label className="sr-only" htmlFor="recovery-totp">Authenticator code, if you use one</label>
        <input className="login-input" id="recovery-totp" name="totpCode" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="Authenticator code (if you use one)" disabled={busy} />
        <small id="new-password-help" className="login-hint">At least 15 characters.</small>
      </>}
      {error && <p className="login-error" role="alert">{error}</p>}
      <button className="login-submit" disabled={busy}>{busy && <LoaderCircle size={18} className="login-spinner" aria-hidden="true" />}{busy ? "Please wait" : reset ? "Save password" : "Send reset link"}</button>
    </form>}
    {done && error && <p role="alert" className="login-error">{error}</p>}
    <div className="login-links login-links-center">
      {reset && <Link href="/forgot-password">Send a new link</Link>}
      <Link href="/login">Back to sign in</Link>
    </div>
  </AuthFrame>;
}
