"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { loadNotifications, recordSwipe, type Notification } from "@/lib/discovery/client";
import { Avatar } from "@/components/ui/simple";
import { Girl } from "@/components/girl/girl";

const REFRESH_MS = 20_000;

function readKey(note: Notification) {
  return `${note.kind}:${note.item_id}:${note.occurred_at}`;
}

function readSeen(storageKey: string): string[] | null {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "null");
    return Array.isArray(stored) ? stored.filter((key): key is string => typeof key === "string") : null;
  } catch {
    return null;
  }
}

function summary(note: Notification) {
  const time = note.event_time ? new Date(note.event_time).toLocaleString(undefined, {
    weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  }) : "";
  switch (note.kind) {
    case "request": return "wants to connect";
    case "match": return "matched with you";
    case "message": return "sent you a message";
    case "session_proposed": return `proposed a session for ${time}`;
    case "session_rescheduled": return `suggested a new time · ${time}`;
    case "session_confirmed": return `· Session confirmed for ${time}`;
  }
}

export function Notifications({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Notification[] | null>(null);
  const [seen, setSeen] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState("");
  const [matched, setMatched] = useState<{ id: string; name: string } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const active = useRef<AbortController | null>(null);
  const panelId = useId();
  const storageKey = `skillswap-notifications-seen:${userId}`;

  const refresh = useCallback(() => {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    void loadNotifications(controller.signal).then(({ data }) => {
      if (controller.signal.aborted) return;
      setNotes(data);
      setSeen(current => readSeen(storageKey) ?? current);
      setFailed(false);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (active.current === controller) active.current = null;
    });
  }, [storageKey]);

  useEffect(() => {
    const refreshVisible = () => { if (document.visibilityState === "visible") refresh(); };
    const syncReadState = (event: StorageEvent) => {
      if (event.key === storageKey) setSeen(readSeen(storageKey) ?? []);
    };
    refreshVisible();
    const timer = window.setInterval(refreshVisible, REFRESH_MS);
    window.addEventListener("focus", refreshVisible);
    window.addEventListener("storage", syncReadState);
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      active.current?.abort();
      active.current = null;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVisible);
      window.removeEventListener("storage", syncReadState);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [refresh, storageKey]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        bell.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const seenKeys = new Set(seen);
  const unread = (notes ?? []).filter(note => !seenKeys.has(readKey(note))).length;
  const requests = notes?.filter(note => note.kind === "request") ?? [];
  const activity = notes?.filter(note => note.kind !== "request") ?? [];

  function markRead(items: Notification[]) {
    const next = [...new Set([...items.map(readKey), ...(readSeen(storageKey) ?? seen)])].slice(0, 250);
    setSeen(next);
    try { window.localStorage.setItem(storageKey, JSON.stringify(next)); }
    catch { /* Keep read state for this visit when storage is unavailable. */ }
  }

  async function accept(note: Notification) {
    if (accepting) return;
    setAccepting(note.item_id);
    setAcceptError("");
    try {
      const { data } = await recordSwipe(note.item_id, "like");
      if (!data.matched || !data.match_id) {
        setAcceptError("This request is no longer available.");
        return;
      }
      setNotes(current => current?.filter(row => row.kind !== "request" || row.item_id !== note.item_id) ?? null);
      setMatched({ id: data.match_id, name: note.partner_name });
    } catch (error) {
      setAcceptError(error instanceof Error ? error.message : "The request could not be accepted. Try again.");
    } finally {
      active.current?.abort();
      active.current = null;
      refresh();
      setAccepting(null);
    }
  }

  return (
    <div className="ss-notify" ref={root}>
      <button type="button" ref={bell} className={`ss-nav-icon${open ? " is-open" : ""}`}
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => { if (!open) refresh(); setOpen(!open); }}>
        <Bell size={20} aria-hidden="true" />
        {unread > 0 && <span className="ss-nav-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <section className="ss-notify-panel" id={panelId} aria-labelledby={`${panelId}-title`}>
          <header className="ss-notify-header">
            <h2 id={`${panelId}-title`}>Notifications</h2>
            {unread > 0 && <button type="button" className="ss-btn-quiet" onClick={() => markRead(notes ?? [])}>Mark all read</button>}
          </header>
          {failed && <div className="ss-notify-empty" role="status">
            <p>Couldn’t refresh notifications.</p>
            <button type="button" className="ss-btn-quiet" onClick={refresh}>Try again</button>
          </div>}
          {notes === null && !failed && <p className="ss-notify-empty" role="status">Loading…</p>}
          {notes?.length === 0 && !failed && !matched && (
            <div className="ss-notify-empty">
              <Girl pose="read" bookOpen className="ss-notify-girl" />
              <p>You’re all caught up.</p>
            </div>
          )}
          {matched && <p className="ss-notify-status" role="status">You matched with {matched.name}.{" "}
            <Link href={`/messages/${matched.id}`} onClick={() => { setMatched(null); setOpen(false); }}>Say hello</Link>
          </p>}
          {acceptError && <p className="ss-notify-status" role="alert">{acceptError}</p>}
          {!!requests.length && <>
            <h3 className="ss-notify-heading">Connection requests</h3>
            <ul>{requests.map(note => (
              <li className={`ss-notify-item${seenKeys.has(readKey(note)) ? "" : " is-new"}`} key={readKey(note)}>
                <Avatar name={note.partner_name} size={34} />
                <span><strong>{note.partner_name}</strong> {summary(note)}</span>
                <button type="button" className="ss-btn-quiet" disabled={accepting !== null}
                  aria-label={`Accept request from ${note.partner_name}`} onClick={() => void accept(note)}>
                  {accepting === note.item_id ? "Accepting…" : "Accept"}
                </button>
              </li>
            ))}</ul>
          </>}
          {!!activity.length && <>
            <h3 className="ss-notify-heading">Recent activity</h3>
            <ul>{activity.map(note => (
              <li key={readKey(note)}>
                <Link className={`ss-notify-item${seenKeys.has(readKey(note)) ? "" : " is-new"}`}
                  href={note.kind.startsWith("session_") ? `/sessions/${note.item_id}` : `/messages/${note.match_id}`}
                  onClick={() => { markRead([note]); setOpen(false); }}>
                  <Avatar name={note.partner_name} src={note.avatar_url} size={34} />
                  <span><strong>{note.partner_name}</strong> {summary(note)}</span>
                </Link>
              </li>
            ))}</ul>
          </>}
        </section>
      )}
    </div>
  );
}
