"use client";

import { useReducedEffects } from "./motion-preferences";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowRight, Check, Eye, EyeOff, LoaderCircle, CircleAlert } from "lucide-react";
import { Logo } from "@/components/demo/ui";
import { loginAction, googleAction } from "@/lib/auth/actions";
import { ReadingGirl } from "./reading-girl";
import "./login.css";

function LoginContent({ oauthError, confirmationError, signInNotice, returnTo }: { oauthError: boolean; confirmationError: boolean; signInNotice: boolean; returnTo?: string }) {
  const router = useRouter();
  const reduced = useReducedEffects();
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "oauth" | "success" | "error">(oauthError || confirmationError ? "error" : "idle");
  const [error, setError] = useState(confirmationError ? "This email link could not be verified. If you already confirmed your email, sign in below. Otherwise, use the latest confirmation email." : oauthError ? "Sign-in couldn’t be completed. Please try again or sign in with email." : "");
  const destination = useRef("/dashboard");
  const busy = useRef(false);
  const mounted = useRef(true);
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (status !== "success") return;
    const timeout = setTimeout(() => { router.replace(destination.current); router.refresh(); }, reduced ? 200 : 1700);
    return () => clearTimeout(timeout);
  }, [status, router, reduced]);
  useEffect(() => { if (status === "error") errorRef.current?.focus(); }, [status, error]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim();
    const password = String(form.get("password") || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
      setError("Enter a valid email address and your password."); setStatus("error"); return;
    }
    busy.current = true; setStatus("loading"); setError("");
    try {
      const result = await loginAction({ email, password, remember: true });
      if (!mounted.current) return;
      if (result.error) { setError(result.error); setStatus("error"); busy.current = false; return; }
      const authenticatedDestination = "next" in result ? result.next : "/dashboard";
      destination.current = authenticatedDestination === "/dashboard" && returnTo ? returnTo : authenticatedDestination;
      setStatus("success");
    } catch {
      if (!mounted.current) return;
      setError("Sign-in is temporarily unavailable. Please try again shortly."); setStatus("error"); busy.current = false;
    }
  }
  async function googleLogin() {
    if (busy.current) return;
    busy.current = true; setStatus("oauth"); setError("");
    try {
      const result = await googleAction(true);
      if (result.error || !("url" in result) || !result.url) throw new Error("OAuth unavailable");
      window.location.assign(result.url);
    } catch {
      if (!mounted.current) return;
      busy.current = false; setStatus("error");
      setError("Google sign-in is unavailable. Please try email sign-in or try again later.");
    }
  }
  const disabled = status === "loading" || status === "oauth" || status === "success";
  return <div className="login-page">
    <main className="login-stage">
      <ReadingGirl leaving={status === "success"} />
      <section className="login-card" aria-label="Sign in to SkillSwap">
        <div className="login-brand"><Logo href="/login" /></div>
        {signInNotice && <p className="login-notice" role="status">Your email may already be confirmed. Sign in to finish.</p>}
        {returnTo?.startsWith("/discover") && <p className="login-notice" role="status">Sign in to continue to your selected skill search.</p>}
        <form onSubmit={submit} noValidate aria-busy={disabled}>
          <label className="sr-only" htmlFor="login-email">Email</label>
          <input className="login-input" id="login-email" name="email" type="email" autoComplete="email" placeholder="Email" required disabled={disabled} aria-describedby={error ? "login-error" : undefined} />
          <div className="login-password">
            <label className="sr-only" htmlFor="login-password">Password</label>
            <input className="login-input" id="login-password" name="password" type={visible ? "text" : "password"} autoComplete="current-password" placeholder="Password" required disabled={disabled} aria-describedby={error ? "login-error" : undefined} />
            <button type="button" className="login-eye" aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible} onClick={() => setVisible(v => !v)}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
          </div>
          <AnimatePresence initial={false}>{error && <motion.div key="error" id="login-error" className="login-error" role="alert" ref={errorRef} tabIndex={-1} initial={{ opacity: 0, y: reduced ? 0 : -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><CircleAlert size={16} aria-hidden="true" /><span>{error}</span></motion.div>}</AnimatePresence>
          <div className="login-actions">
            <motion.button className="login-submit" type="submit" disabled={disabled} whileTap={disabled || reduced ? undefined : { scale: .98 }}>
              {status === "loading" ? <><LoaderCircle size={18} className="login-spinner" aria-hidden="true" />Signing in</> : status === "success" ? <><Check size={18} aria-hidden="true" />Welcome back</> : <>Sign in <ArrowRight size={17} aria-hidden="true" /></>}
            </motion.button>
            <button type="button" className="login-google" onClick={googleLogin} disabled={disabled} aria-label="Continue with Google" title="Continue with Google">{status === "oauth" ? <LoaderCircle size={18} className="login-spinner" /> : <GoogleIcon />}</button>
          </div>
          <span className="sr-only" role="status">{status === "success" ? "Signed in successfully. Redirecting to dashboard." : status === "oauth" ? "Connecting to Google. Please wait." : status === "loading" ? "Signing in. Please wait." : ""}</span>
        </form>
        <div className="login-links">
          <Link href="/signup">Create account</Link>
          <Link href="/forgot-password" className="login-forgot">Forgot password?</Link>
        </div>
      </section>
    </main>
  </div>;
}

function GoogleIcon() {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-2 3.02v2.51h3.24c1.9-1.75 2.98-4.33 2.98-7.36Z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.61-2.42l-3.24-2.5c-.9.6-2.04.97-3.37.97-2.6 0-4.8-1.76-5.59-4.13H3.07v2.59A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.41 13.92A6 6 0 0 1 6.1 12c0-.67.11-1.32.31-1.92V7.49H3.07A10 10 0 0 0 2 12c0 1.61.38 3.14 1.07 4.51l3.34-2.59Z"/><path fill="#EA4335" d="M12 5.95c1.47 0 2.79.5 3.82 1.5l2.87-2.86A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.93 5.49l3.34 2.59C7.2 7.71 9.4 5.95 12 5.95Z"/></svg>;
}

export function LoginScreen({ oauthError = false, confirmationError = false, signInNotice = false, returnTo }: { oauthError?: boolean; confirmationError?: boolean; signInNotice?: boolean; returnTo?: string }) {
  return <MotionConfig reducedMotion="user"><LoginContent oauthError={oauthError} confirmationError={confirmationError} signInNotice={signInNotice} returnTo={returnTo} /></MotionConfig>;
}
