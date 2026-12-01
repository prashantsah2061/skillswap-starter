"use client";

import type { ReactNode } from "react";
import { Logo } from "@/components/demo/ui";
import { Girl, type GirlPose } from "@/components/girl/girl";
import "./login.css";

// The same centered box as the login page, with the companion standing beside
// it. Used by sign-up, password recovery and two-step verification.
export function AuthFrame({ pose = "stand", label, children }: { pose?: GirlPose; label: string; children: ReactNode }) {
  return (
    <div className="login-page">
      <main className="login-stage">
        <div className="reading-girl" aria-hidden="true">
          <Girl pose={pose} bookOpen={pose === "read"} className="reading-girl-svg" />
        </div>
        <section className="login-card" aria-label={label}>
          <div className="login-brand"><Logo href="/login" /></div>
          {children}
        </section>
      </main>
    </div>
  );
}
