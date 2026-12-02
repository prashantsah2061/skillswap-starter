"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { MessageCircle, Plus, Video } from "lucide-react";
import { PageHeader, Empty, Avatar } from "@/components/ui/simple";
import { changeSession, loadMatches, loadSessions, type MatchSummary, type SessionSummary } from "@/lib/discovery/client";

function localDateTime(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

export function Sessions({ selectedId, initialMatchId = "" }: { selectedId?: string; initialMatchId?: string }) {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [matchId, setMatchId] = useState("");
  const [date, setDate] = useState("");
  const [duration, setDuration] = useState(60);
  const [notes, setNotes] = useState("");
  const [rescheduling, setRescheduling] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [composing, setComposing] = useState(false);

  const refresh = useCallback(async () => {
    const [matchResult, sessionResult] = await Promise.all([loadMatches(), loadSessions()]);
    setMatches(matchResult.data); setSessions(sessionResult.data);
    setMatchId(current => current || matchResult.data[0]?.id || "");
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadMatches(), loadSessions()]).then(([matchResult, sessionResult]) => {
      if (!active) return;
      setMatches(matchResult.data); setSessions(sessionResult.data);
      setMatchId(current => current || initialMatchId || matchResult.data[0]?.id || "");
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Sessions could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialMatchId]);

  async function submitProposal(event: FormEvent) {
    event.preventDefault();
    if (!matchId || !date || saving) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await changeSession({ action: "propose", match_id: matchId, scheduled_at: new Date(date).toISOString(), duration_minutes: duration, notes: notes.trim() });
      setDate(""); setNotes(""); setComposing(false); await refresh(); setNotice("Session proposal sent.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The session could not be proposed."); }
    finally { setSaving(false); }
  }

  async function act(input: Record<string, unknown>, success: string) {
    if (saving) return;
    setSaving(true); setError(""); setNotice("");
    try { await changeSession(input); await refresh(); setRescheduling(null); setNotice(success); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The session could not be updated."); }
    finally { setSaving(false); }
  }

  function controls(session: SessionSummary) {
    const status = session.status;
    return <div className="session-buttons">
      {status === "confirmed" && <Link className="ss-btn" href={`/sessions/${session.id}/call`}><Video size={16} aria-hidden="true" /> Join</Link>}
      {(status === "proposed" || status === "reschedule_requested") && session.can_accept && <button className="ss-btn" disabled={saving} onClick={() => void act({ action: "accept", session_id: session.id }, status === "proposed" ? "Session confirmed." : "New time confirmed.")}>{status === "proposed" ? "Accept" : "Accept new time"}</button>}
      {status === "confirmed" && <button className="ss-btn-ghost" disabled={saving} onClick={() => { setRescheduling(session.id); setRescheduleDate(localDateTime(session.scheduled_at)); }}>New time</button>}
      {status === "confirmed" && session.can_complete && <button className="ss-btn-ghost" disabled={saving} onClick={() => void act({ action: "complete", session_id: session.id }, "Session marked complete.")}>Done</button>}
      {["proposed", "confirmed", "reschedule_requested"].includes(status) && <button className="ss-btn-quiet" disabled={saving} onClick={() => void act({ action: "cancel", session_id: session.id }, "Session cancelled.")}>{session.can_accept ? "Decline" : "Cancel"}</button>}
      {rescheduling === session.id && <form className="session-reschedule-form" onSubmit={event => { event.preventDefault(); void act({ action: "reschedule", session_id: session.id, scheduled_at: new Date(rescheduleDate).toISOString() }, "New time proposed."); }}>
        <input className="ss-input" aria-label="New proposed time" type="datetime-local" required value={rescheduleDate} onChange={event => setRescheduleDate(event.target.value)} />
        <button className="ss-btn" disabled={saving || !rescheduleDate}>Send</button><button type="button" className="ss-btn-quiet" onClick={() => setRescheduling(null)}>Keep time</button>
      </form>}
    </div>;
  }

  const STATUS: Record<SessionSummary["status"], string> = { proposed: "Proposed", confirmed: "Confirmed", reschedule_requested: "New time suggested", cancelled: "Cancelled", completed: "Done" };
  const isOpen = (s: SessionSummary) => ["proposed", "confirmed", "reschedule_requested"].includes(s.status);
  const needsReply = sessions.filter(s => isOpen(s) && s.can_accept);
  const upcoming = sessions.filter(s => isOpen(s) && !s.can_accept && new Date(s.scheduled_at).getTime() >= Date.now()).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const past = sessions.filter(s => !isOpen(s) || new Date(s.scheduled_at).getTime() < Date.now());
  const showForm = composing || (!loading && !sessions.length && matches.length > 0);

  function card(session: SessionSummary) {
    const when = new Date(session.scheduled_at);
    return <article className={`ss-card session-item${session.id === selectedId ? " is-selected" : ""}`} key={session.id} id={`session-${session.id}`}>
      <div className="session-date" aria-hidden="true"><span>{when.toLocaleDateString(undefined, { month: "short" })}</span><strong>{when.getDate()}</strong></div>
      <div className="session-body">
        <div className="session-who"><Avatar name={session.partner.display_name} size={28} /><strong>{session.partner.display_name}</strong><span className={`session-status session-status-${session.status}`}>{STATUS[session.status]}</span></div>
        <p className="session-when">{when.toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })} · {session.duration_minutes} min</p>
        {session.status === "reschedule_requested" && session.proposed_at && <p className="session-when">Suggested: {new Date(session.proposed_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>}
        {session.notes && <p className="session-notes">{session.notes}</p>}
        <Link className="ss-btn-quiet session-conversation" href={`/messages/${session.match_id}`}><MessageCircle size={15} aria-hidden="true" /> Open conversation</Link>
        {isOpen(session) && controls(session)}
      </div>
    </article>;
  }

  return <div className="ss-page">
    <PageHeader title="Sessions" pose="read">
      {matches.length > 0 && <button type="button" className="ss-btn" aria-expanded={showForm} onClick={() => setComposing(value => !value)}><Plus size={16} aria-hidden="true" /> New session</button>}
    </PageHeader>
    <p className="ss-muted sessions-intro">Plan and manage skill-exchange meetings with your matches. Start or join a video call from a confirmed session; messages remain in the conversation.</p>
    {showForm && <form className="ss-card session-new" onSubmit={submitProposal}>
      <label className="ss-field">With<select className="ss-select" required value={matchId} onChange={event => setMatchId(event.target.value)}><option value="">Choose a match</option>{matches.map(match => <option value={match.id} key={match.id}>{match.partner.display_name}</option>)}</select></label>
      <label className="ss-field">When<input className="ss-input" type="datetime-local" required value={date} onChange={event => setDate(event.target.value)} /></label>
      <label className="ss-field">How long<select className="ss-select" value={duration} onChange={event => setDuration(Number(event.target.value))}><option value={30}>30 min</option><option value={60}>1 hour</option><option value={90}>1.5 hours</option><option value={120}>2 hours</option></select></label>
      <label className="ss-field session-new-notes">What to work on<input className="ss-input" maxLength={1000} placeholder="Optional" value={notes} onChange={event => setNotes(event.target.value)} /></label>
      <button className="ss-btn" disabled={saving || !matchId || !date}>{saving ? "Sending…" : "Send"}</button>
    </form>}
    {error && <p className="ss-error" role="alert">{error}</p>}{notice && <p className="ss-note" role="status">{notice}</p>}
    {loading && <p className="ss-loading" role="status">Loading sessions…</p>}
    {!loading && !matches.length && !sessions.length && <Empty title="Match with someone to plan a session"><Link className="ss-btn" href="/dashboard">Find someone to swap with</Link></Empty>}
    {!loading && matches.length > 0 && !sessions.length && !error && <p className="ss-muted">No sessions yet — pick a time above.</p>}
    {!!needsReply.length && <section><h2 className="ss-section-title">Needs your reply</h2><div className="session-list">{needsReply.map(card)}</div></section>}
    {!!upcoming.length && <section><h2 className="ss-section-title">Upcoming</h2><div className="session-list">{upcoming.map(card)}</div></section>}
    {!!past.length && <section><h2 className="ss-section-title">Past sessions</h2><div className="session-list is-past">{past.sort((a,b) => b.scheduled_at.localeCompare(a.scheduled_at)).map(card)}</div></section>}
    {selectedId && !loading && !sessions.some(session => session.id === selectedId) && <Empty title="This session isn’t available"><Link className="ss-btn-ghost" href="/sessions">All sessions</Link></Empty>}
  </div>;
}
