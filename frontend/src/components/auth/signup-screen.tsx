"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { AuthFrame } from "./auth-frame";
import { signupAction } from "@/lib/auth/actions";

export function SignupScreen() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "confirmation" | "success" | "error">("idle");
  const [error, setError] = useState("");
  const busy = useRef(false);
  const mounted = useRef(true);
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  useEffect(() => { if (status === "error" || status === "confirmation") feedback.current?.focus(); }, [status, error]);
  useEffect(() => {
    if (status !== "success") return;
    const timer = setTimeout(() => { router.replace("/dashboard"); router.refresh(); }, 700);
    return () => clearTimeout(timer);
  }, [status, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get("name") || "").trim();
    const email = String(values.get("email") || "").trim();
    const password = String(values.get("password") || "");
    const confirmation = String(values.get("confirmPassword") || "");
    function fail(message: string) { setError(message); setStatus("error"); }
    if (!name || name.length > 80) { fail("Enter your name (up to 80 characters)."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      fail("Enter a valid email address."); return;
    }
    if ([...password].length < 15 || new TextEncoder().encode(password).length > 72) {
      fail("Use at least 15 characters and no more than 72 UTF-8 bytes."); return;
    }
    if (password !== confirmation) { fail("Your passwords don’t match."); return; }
    busy.current = true; setStatus("loading"); setError("");
    try {
      const result = await signupAction({ name, email, password, confirmPassword: confirmation });
      if (!mounted.current) return;
      if (result.error) { fail(result.error); busy.current = false; return; }
      // Clear password controls immediately; never persist credentials in app state/storage.
      form.reset(); setVisible(false);
      setStatus("confirmation");
    } catch {
      if (!mounted.current) return;
      fail("Account creation is temporarily unavailable. Please try again shortly.");
      busy.current = false;
    }
  }
  const disabled = status === "loading" || status === "success";
  const finished = status === "confirmation" || status === "success";
  return <AuthFrame pose={finished ? "cheer" : "stand"} label="Create your SkillSwap account">
    {finished ? <div className="login-done" role="status" tabIndex={-1} ref={feedback}>
      <h1>{status === "success" ? "You’re in" : "Check your email"}</h1>
      <p>{status === "success" ? "Taking you to SkillSwap…" : "Open the link we sent to finish setting up your account."}</p>
    </div> : <form onSubmit={submit} noValidate aria-busy={disabled}>
      <p className="login-notice">Verify your email to receive one 60-minute Starter credit.</p>
      <label className="sr-only" htmlFor="signup-name">Your name</label>
      <input className="login-input" id="signup-name" name="name" autoComplete="name" placeholder="Name" required maxLength={80} disabled={disabled} />
      <label className="sr-only" htmlFor="signup-email">Email</label>
      <input className="login-input" id="signup-email" name="email" type="email" autoComplete="email" placeholder="Email" required disabled={disabled} />
      <div className="login-password">
        <label className="sr-only" htmlFor="signup-password">Password</label>
        <input className="login-input" id="signup-password" name="password" type={visible ? "text" : "password"} autoComplete="new-password" placeholder="Password" required minLength={15} disabled={disabled} aria-describedby="password-help" />
        <button type="button" className="login-eye" onClick={() => setVisible(v => !v)} aria-label={visible ? "Hide password" : "Show password"} aria-pressed={visible}>{visible ? <EyeOff size={18} /> : <Eye size={18} />}</button>
      </div>
      <label className="sr-only" htmlFor="signup-confirm">Confirm password</label>
      <input className="login-input" id="signup-confirm" name="confirmPassword" type={visible ? "text" : "password"} autoComplete="new-password" placeholder="Confirm password" required disabled={disabled} />
      <small id="password-help" className="login-hint">At least 15 characters.</small>
      {error && <div className="login-error" role="alert" tabIndex={-1} ref={feedback}>{error}</div>}
      <button className="login-submit" type="submit" disabled={disabled}>{status === "loading" && <LoaderCircle className="login-spinner" size={18} aria-hidden="true" />}{status === "loading" ? "Creating account" : "Create account"}</button>
    </form>}
    <div className="login-links login-links-center"><span>Have an account?</span><Link href="/login">Sign in</Link></div>
  </AuthFrame>;
}
