"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { enrollMfaAction, verifyMfaAction } from "@/lib/auth/mfa-actions";
import { LogoutButton } from "./logout-button";
import { AuthFrame } from "./auth-frame";
import { PageHeader } from "@/components/ui/simple";

export function MfaScreen({ factors, setup = false }: { factors: { id: string; friendly_name?: string }[]; setup?: boolean }) {
  const router = useRouter();
  const [id, setId] = useState(factors[0]?.id || ""), [qr, setQr] = useState(""), [secret, setSecret] = useState("");
  const [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);

  async function enroll() {
    setBusy(true);
    try { const r = await enrollMfaAction(); if (r.error) setError(r.error); else { setId(r.id!); setQr(r.qr!); setSecret(r.secret!); } }
    catch { setError("Please try again."); }
    finally { setBusy(false); }
  }
  async function verify(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try { const r = await verifyMfaAction(id, code); if (r.error) setError(r.error); else { setQr(""); setSecret(""); router.replace("/dashboard"); router.refresh(); } }
    catch { setError("Verification unavailable. Try again."); }
    finally { setBusy(false); }
  }

  const codeForm = id && <form onSubmit={verify} className={setup ? "mfa-form" : undefined}>
    {factors.length > 1 && <label className={setup ? "ss-field" : "sr-only"}>Authenticator<select className={setup ? "ss-select" : "login-input"} value={id} onChange={e => setId(e.target.value)}>{factors.map(f => <option key={f.id} value={f.id}>{f.friendly_name || "Authenticator"}</option>)}</select></label>}
    <label className="sr-only" htmlFor="mfa-code">Six-digit code</label>
    <input id="mfa-code" className={setup ? "ss-input" : "login-input"} placeholder="6-digit code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value)} disabled={busy} />
    <button className={setup ? "ss-btn" : "login-submit"} disabled={busy}>{busy ? "Checking…" : "Verify"}</button>
  </form>;
  const errorLine: ReactNode = error && <p role="alert" className={setup ? "ss-error" : "login-error"}>{error}</p>;

  if (!setup) {
    return <AuthFrame pose="think" label="Verify your sign-in">
      <h1 className="login-title">Enter your code</h1>
      <p className="login-hint mfa-hint">From your authenticator app.</p>
      {codeForm}
      {!factors.length && <p className="login-hint"><Link href="/security">Set up an authenticator to continue</Link></p>}
      {errorLine}
      <div className="login-links login-links-center"><LogoutButton /></div>
    </AuthFrame>;
  }

  return <div className="ss-page">
    <PageHeader title="Security" pose="stand" />
    <section className="ss-card security-card">
      <div className="security-row">
        <ShieldCheck size={22} aria-hidden="true" />
        <div><strong>Two-step sign-in</strong><span className="ss-muted">{factors.length ? "On. You’ll enter a code from your app when signing in." : "Add a code from an authenticator app when you sign in."}</span></div>
        {!factors.length && !qr && <button className="ss-btn" disabled={busy} onClick={() => void enroll()}>Turn on</button>}
      </div>
      {qr && <div className="security-qr">
        <Image unoptimized src={qr} width={180} height={180} alt="Authenticator enrollment QR code" />
        <div>
          <p>Scan with your authenticator app, then enter the 6-digit code.</p>
          <details><summary>Can’t scan? Use a setup key</summary><code>{secret}</code></details>
        </div>
      </div>}
      {id && !qr && factors.length > 0 && <p className="ss-muted">Enter a code from your app to confirm it’s you.</p>}
      {codeForm}
      {errorLine}
      <div className="security-row">
        <div><strong>Password</strong><span className="ss-muted">Signed in with Google? Google manages that password.</span></div>
        <Link className="ss-btn-ghost" href="/forgot-password">Reset password</Link>
      </div>
      <p className="ss-muted security-note">Keep access to your authenticator app — losing it may need help from an administrator.</p>
    </section>
  </div>;
}
