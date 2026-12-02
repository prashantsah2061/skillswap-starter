"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { loadMatches, loadSessions, type MatchSummary, type SessionSummary } from "@/lib/discovery/client";
import { Avatar } from "@/components/ui/simple";
import { Girl } from "@/components/girl/girl";

// Notifications are built from data the app already has (matches and
// sessions) — no separate backend feed. "Seen" is remembered on this device.

type Note = { id: string; name: string; text: string; when: string; href: string; avatar?: string | null };
const SEEN_KEY = "skillswap-notifications-seen";

function shortDate(value: string) {
  return new Date(value).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function build(matches: MatchSummary[], sessions: SessionSummary[]): Note[] {
  const notes: Note[] = [];
  for (const s of sessions) {
    const name = s.partner.display_name;
    if (s.can_accept && s.status === "proposed") notes.push({ id: `p-${s.id}`, name, text: `wants to meet ${shortDate(s.scheduled_at)}`, when: s.updated_at, href: `/sessions/${s.id}` });
    else if (s.can_accept && s.status === "reschedule_requested") notes.push({ id: `r-${s.id}`, name, text: `suggested a new time`, when: s.updated_at, href: `/sessions/${s.id}` });
    else if (s.status === "confirmed" && new Date(s.scheduled_at).getTime() > Date.now()) notes.push({ id: `c-${s.id}`, name, text: `session confirmed · ${shortDate(s.scheduled_at)}`, when: s.updated_at, href: `/sessions/${s.id}` });
  }
  for (const m of matches) notes.push({ id: `m-${m.id}`, name: m.partner.display_name, text: "matched with you", when: m.created_at, href: `/messages/${m.id}`, avatar: m.partner.avatar_url });
  return notes.sort((a, b) => b.when.localeCompare(a.when)).slice(0, 10);
}

export function Notifications() {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [seen, setSeen] = useState(0);
  const [failed, setFailed] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([loadMatches(controller.signal), loadSessions(controller.signal)])
      .then(([m, s]) => {
        if (controller.signal.aborted) return;
        setNotes(build(m.data, s.data));
        setSeen(Number(window.localStorage.getItem(SEEN_KEY) || 0));
      })
      .catch(() => { if (!controller.signal.aborted) { setNotes([]); setFailed(true); } });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [open]);

  const unread = (notes || []).filter(n => new Date(n.when).getTime() > seen).length;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      const now = Date.now();
      window.localStorage.setItem(SEEN_KEY, String(now));
      setSeen(now);
    }
  }

  return (
    <div className="ss-notify" ref={root}>
      <button type="button" className={`ss-nav-icon${open ? " is-open" : ""}`} aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} aria-expanded={open} onClick={toggle}>
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="ss-nav-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="ss-notify-panel" role="dialog" aria-label="Notifications">
          {notes === null && <p className="ss-notify-empty">Loading…</p>}
          {notes !== null && !notes.length && (
            <div className="ss-notify-empty">
              <Girl pose="read" bookOpen className="ss-notify-girl" />
              <p>{failed ? "Notifications are unavailable right now." : "You’re all caught up."}</p>
            </div>
          )}
          {!!notes?.length && <ul>
            {notes.map(n => (
              <li key={n.id}>
                <Link href={n.href} onClick={() => setOpen(false)} className={new Date(n.when).getTime() > seen ? "is-new" : ""}>
                  <Avatar name={n.name} src={n.avatar} size={36} />
                  <span><strong>{n.name}</strong> {n.text}</span>
                </Link>
              </li>
            ))}
          </ul>}
          <p className="ss-notify-footnote">Read state is saved on this device only.</p>
        </div>
      )}
    </div>
  );
}
