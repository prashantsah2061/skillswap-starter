"use client";

import type { ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import { Girl, type GirlPose } from "@/components/girl/girl";
import "./ui.css";

// Shared building blocks for the simplified SkillSwap look: one heading,
// optional tools, and the small companion doing something that fits the page.

export function PageHeader({ title, pose = "stand", children, back }: { title: string; pose?: GirlPose; children?: ReactNode; back?: ReactNode }) {
  return (
    <header className="ss-header">
      <div className="ss-header-copy">
        {back}
        <h1>{title}</h1>
        {children && <div className="ss-header-tools">{children}</div>}
      </div>
      <Girl pose={pose} bookOpen={pose === "read"} className="ss-header-girl" />
    </header>
  );
}

const AVATAR_TONES = ["#cfe0d3", "#f6d2bb", "#cddbe6", "#f3dfa8", "#efcccc", "#ddd4ec"];

export function Avatar({ name, src, size = 44 }: { name: string; src?: string | null; size?: number }) {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const tone = AVATAR_TONES[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
  return src
    // eslint-disable-next-line @next/next/no-img-element -- Supabase storage host is configured at runtime.
    ? <img className="ss-avatar" src={src} alt="" width={size} height={size} style={{ width: size, height: size }} />
    : <span className="ss-avatar" aria-hidden="true" style={{ width: size, height: size, background: tone, fontSize: size * .42 }}>{initial}</span>;
}

export function Empty({ pose = "think", title, children }: { pose?: GirlPose; title: string; children?: ReactNode }) {
  return (
    <div className="ss-empty">
      <Girl pose={pose} bookOpen={pose === "read"} className="ss-empty-girl" />
      <p className="ss-empty-title">{title}</p>
      {children && <div className="ss-empty-actions">{children}</div>}
    </div>
  );
}

export function MoreMenu({ label = "More options", children }: { label?: string; children: ReactNode }) {
  return (
    <details className="ss-more">
      <summary aria-label={label} title={label}><MoreHorizontal size={18} aria-hidden="true" /></summary>
      <div className="ss-more-panel">{children}</div>
    </details>
  );
}

export function Chips({ items, tone }: { items: { id: string; name: string }[]; tone: "teach" | "learn" }) {
  if (!items.length) return null;
  return <div className="ss-chips">{items.map(item => <span key={item.id} className={`ss-chip ss-chip-${tone}`}>{item.name}</span>)}</div>;
}
