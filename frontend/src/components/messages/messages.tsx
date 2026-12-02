"use client";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loadMatches, loadMessages, loadRealtimeToken, loadSessions, sendMessage, type MatchSummary, type PersistedMessage, type SessionSummary } from "@/lib/discovery/client";
import { createClient } from "@/lib/supabase/client";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { ArrowLeft, CalendarDays, RefreshCw, SendHorizontal, Video } from "lucide-react";
import { SafetyActions } from "@/components/safety/safety-actions";
import { Avatar, Empty, MoreMenu } from "@/components/ui/simple";

type RealtimeStatus = "connecting" | "connected" | "reconnecting" | "offline";

function mergeMessages(...groups: PersistedMessage[][]) {
  const byId = new Map<string, PersistedMessage>();
  groups.flat().forEach(message => byId.set(message.id, message));
  return [...byId.values()].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
}

export function Messages({ selectedId }: { selectedId?: string }) {
  const router = useRouter();
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [messages, setMessages] = useState<PersistedMessage[]>([]);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeStatus>("connecting");
  const [retry, setRetry] = useState(0);
  const [realtimeConfigured] = useState(() => { try { getSupabaseConfig(); return true; } catch { return false; } });
  const active = useMemo(() => selectedId ? matches.find(match => match.id === selectedId) : matches[0], [matches, selectedId]);
  const confirmedSession = active ? sessions.find(session => session.match_id === active.id && session.status === "confirmed") : undefined;
  const loadingConversation = Boolean(active && loadedFor !== active.id && !error);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    loadMatches(controller.signal).then(result => {
      if (!controller.signal.aborted) setMatches(result.data);
      void loadSessions(controller.signal).then(sessionResult => { if (!controller.signal.aborted) setSessions(sessionResult.data); }).catch(() => {});
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Conversations could not be loaded.");
    })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setLoadedFor(null); setMessages([]); setCursor(null); setError("");
    loadMessages(active.id, null, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setMessages(current => mergeMessages(result.data, current)); setCursor(result.meta.next_cursor); setLoadedFor(active.id); setError("");
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Messages could not be loaded.");
    })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [active?.id]);

  useEffect(() => {
    if (!active) { setRealtimeStatus("offline"); return; }
    const matchId = active.id;
    if (!realtimeConfigured) return;
    const client = createClient();
    let channel: ReturnType<typeof client.channel> | null = null;
    let stopped = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let tokenTimer: ReturnType<typeof setTimeout> | null = null;
    let retryDelay = 1000;
    let connecting = false;

    const clearTimers = () => {
      if (retryTimer) clearTimeout(retryTimer);
      if (tokenTimer) clearTimeout(tokenTimer);
      retryTimer = null; tokenTimer = null;
    };

    const scheduleRetry = () => {
      if (stopped || retryTimer) return;
      setRealtimeStatus("reconnecting");
      retryTimer = setTimeout(() => {
        retryTimer = null;
        void connect();
      }, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 15000);
    };

    const connect = async () => {
      if (stopped || connecting) return;
      connecting = true;
      if (tokenTimer) clearTimeout(tokenTimer);
      tokenTimer = null;
      try {
        const { data } = await loadRealtimeToken();
        if (stopped) return;
        await client.realtime.setAuth(data.access_token);
        if (stopped) return;
        if (channel) await client.removeChannel(channel);
        channel = client.channel(`messages:${matchId}`).on("postgres_changes", {
          event: "INSERT", schema: "public", table: "messages", filter: `match_id=eq.${matchId}`,
        }, payload => {
          const row = payload.new as Omit<PersistedMessage, "mine">;
          if (!row?.id || row.match_id !== matchId || !row.sender_id || !row.created_at || typeof row.body !== "string") return;
          setMessages(current => mergeMessages(current, [{ ...row, mine: row.sender_id === data.user_id }]));
        }).subscribe(status => {
          if (stopped) return;
          if (status === "SUBSCRIBED") {
            retryDelay = 1000;
            if (retryTimer) clearTimeout(retryTimer);
            retryTimer = null;
            setRealtimeStatus("connected");
            // Reconcile any brief disconnect gap and initial-history race.
            void loadMessages(matchId).then(page => {
              if (!stopped) setMessages(current => mergeMessages(current, page.data));
            }).catch(() => { /* The visible Refresh action remains the fallback. */ });
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            scheduleRetry();
          }
        });
        if (data.expires_at) {
          const refreshIn = Math.max(30000, data.expires_at * 1000 - Date.now() - 60000);
          tokenTimer = setTimeout(() => { void connect(); }, refreshIn);
        }
      } catch {
        if (!stopped) scheduleRetry();
      } finally {
        connecting = false;
      }
    };

    setRealtimeStatus("connecting");
    void connect();
    return () => {
      stopped = true;
      clearTimers();
      if (channel) void client.removeChannel(channel);
    };
  }, [active?.id, realtimeConfigured]);

  async function refresh() {
    if (!active) {
      setRetry(value => value + 1);
      return;
    }
    setError("");
    try {
      const page = await loadMessages(active.id);
      setMessages(current => mergeMessages(current, page.data));
      setNotice("Conversation refreshed.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Messages could not be refreshed."); }
  }

  async function loadOlder() {
    if (!active || !cursor) return;
    setError("");
    try {
      const page = await loadMessages(active.id, cursor);
      setMessages(current => mergeMessages(current, page.data)); setCursor(page.meta.next_cursor);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Earlier messages could not be loaded."); }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!active || !draft.trim() || sending) return;
    setSending(true); setError(""); setNotice("");
    try {
      const result = await sendMessage(active.id, draft.trim());
      setMessages(current => mergeMessages(current, [result.data])); setDraft(""); setNotice("Message sent.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Message could not be sent. Retry when you’re back online."); }
    finally { setSending(false); }
  }

  const time = (value: string) => new Date(value).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return <div className={`ss-page chat-page${selectedId ? " has-selection" : ""}`}>
    <div className="chat ss-card">
      <aside className="chat-list" aria-label="Conversations">
        <h1>Messages</h1>
        {matches.map(match => <Link href={`/messages/${match.id}`} className={`chat-person${match.id === active?.id ? " is-active" : ""}`} aria-current={match.id === active?.id ? "page" : undefined} key={match.id}>
          <Avatar name={match.partner.display_name} src={match.partner.avatar_url} size={40} />
          <span><strong>{match.partner.display_name}</strong></span>
        </Link>)}
        {loading && !matches.length && <p className="ss-muted chat-list-note">Loading…</p>}
        {!loading && !error && !matches.length && <p className="ss-muted chat-list-note">No conversations yet.</p>}
      </aside>
      <section className="chat-panel">
        {active ? <>
          <header className="chat-head">
            <Link href="/messages" className="ss-icon-btn chat-back" aria-label="All conversations"><ArrowLeft size={18} aria-hidden="true" /></Link>
            <Avatar name={active.partner.display_name} src={active.partner.avatar_url} size={38} />
            <div className="chat-head-name">
              <strong>{active.partner.display_name}</strong>
              <span className={`chat-live chat-live-${realtimeConfigured ? realtimeStatus : "offline"}`} role="status" aria-live="polite">{!realtimeConfigured ? "Refresh for new messages" : realtimeStatus === "connected" ? "Live" : realtimeStatus === "connecting" ? "Connecting…" : realtimeStatus === "reconnecting" ? "Reconnecting…" : "Refresh for new messages"}</span>
            </div>
            <button className="ss-icon-btn" type="button" onClick={() => void refresh()} aria-label="Refresh conversation" title="Refresh"><RefreshCw size={17} aria-hidden="true" /></button>
            <MoreMenu label={`More options for ${active.partner.display_name}`}>
              <SafetyActions targetId={active.partner.id} matchId={active.id} onBlocked={() => router.push("/matches")} />
            </MoreMenu>
          </header>
          <div className="chat-session-actions">
            <Link className="ss-btn-ghost chat-video-action" href={`/sessions?match=${active.id}`}><CalendarDays size={16} aria-hidden="true" /> Plan a swap or lesson</Link>
            {confirmedSession && <Link className="ss-btn chat-video-action" href={`/sessions/${confirmedSession.id}/call`}><Video size={16} aria-hidden="true" /> Start video call</Link>}
          </div>
          <div className="chat-history">
            {loadedFor === active.id && cursor && <button className="ss-btn-quiet chat-older" type="button" onClick={() => void loadOlder()}>Load earlier messages</button>}
            {(loading || loadingConversation) && <p className="ss-loading" role="status">Loading conversation…</p>}
            {!loading && loadedFor === active.id && !messages.length && <Empty pose="cheer" title={`Say hi to ${active.partner.display_name}`} />}
            {loadedFor === active.id && messages.map(message => <div key={message.id} className={`chat-bubble${message.mine ? " is-mine" : ""}`}><p>{message.body}</p><time dateTime={message.created_at}>{time(message.created_at)}</time></div>)}
          </div>
          {error && <p className="ss-error chat-error" role="alert">{error}</p>}
          {notice && <p className="sr-only" role="status">{notice}</p>}
          <form className="chat-compose" onSubmit={submit}>
            <input className="ss-input" aria-label="Message" placeholder="Message" maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} />
            <button className="ss-btn" disabled={!draft.trim() || sending} aria-label={sending ? "Sending" : "Send"}><SendHorizontal size={17} aria-hidden="true" /></button>
          </form>
        </> : <div className="chat-empty">
          {error && <p className="ss-error" role="alert">{error}</p>}
          <Empty pose={error ? "think" : "read"} title={loading ? "Loading…" : error ? "Couldn’t load conversations" : selectedId ? "This conversation isn’t available" : matches.length ? "Pick a conversation" : "No conversations yet"}>
            {error ? <button className="ss-btn-ghost" type="button" onClick={() => void refresh()}>Try again</button> : !matches.length && !loading && <Link className="ss-btn" href="/dashboard">Find someone to swap with</Link>}
          </Empty>
        </div>}
      </section>
    </div>
  </div>;
}
