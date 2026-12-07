"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { MessageCircle, Plus, Video } from "lucide-react";
import { PageHeader, Empty, Avatar } from "@/components/ui/simple";
import { creditAmount, useCredits } from "@/components/credits/credits";
import { changeSession, loadMatches, loadSessions, loadPublicOnboarding, type PublicSkill, type MatchSummary, type SessionSummary } from "@/lib/discovery/client";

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
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [composing, setComposing] = useState(Boolean(initialMatchId));
  const [exchangeChoice, setExchangeChoice] = useState<SessionSummary["exchange_type"] | null>(null);
  const [skillChoice, setSkillChoice] = useState<string | null>(null);
  const [returnSkill, setReturnSkill] = useState("");
  const [ownSkills, setOwnSkills] = useState<PublicSkill[] | null>(null);
  const [skillsError, setSkillsError] = useState(false);
  const [retrySkills, setRetrySkills] = useState(0);
  const { credits, error: creditError, reload: reloadCredits } = useCredits();
  const partner = matches.find(match => match.id === matchId)?.partner;
  const learningFit = partner?.compatibility.you_can_learn[0];
  const oneWayLesson = learningFit && !partner.compatibility.you_can_teach.length;
  const exchangeType = exchangeChoice ?? (oneWayLesson ? "lesson" : "swap");
  const skill = skillChoice ?? (exchangeType === "lesson" ? learningFit?.id ?? "" : "");
  const canPropose = exchangeType === "swap" || Boolean(
    skill && (exchangeType === "lesson" ? credits && credits.available >= duration : returnSkill)
  );

  useEffect(() => {
    if (exchangeType !== "earning_swap") return;
    const controller = new AbortController();
    loadPublicOnboarding(controller.signal).then(({ catalog, selections }) => {
      if (controller.signal.aborted) return;
      const offered = new Set(selections.filter(row => row.direction === "teach").map(row => row.skill_id));
      setOwnSkills(catalog.filter(row => offered.has(row.id)));
      setSkillsError(false);
    }).catch(() => { if (!controller.signal.aborted) setSkillsError(true); });
    return () => controller.abort();
  }, [exchangeType, retrySkills]);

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
      setMatchId(current => current || (matchResult.data.some(match => match.id === initialMatchId) ? initialMatchId : matchResult.data[0]?.id) || "");
    }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : "Sessions could not be loaded."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialMatchId, loadAttempt]);

  async function submitProposal(event: FormEvent) {
    event.preventDefault();
    if (!matchId || !date || saving || !canPropose) return;
    setSaving(true); setError(""); setNotice("");
    try {
      await changeSession({
        action: "propose", match_id: matchId, scheduled_at: new Date(date).toISOString(), duration_minutes: duration,
        notes: notes.trim(), exchange_type: exchangeType,
        ...(exchangeType !== "swap" ? { skill_id: skill } : {}),
        ...(exchangeType === "earning_swap" ? { return_skill_id: returnSkill } : {}),
      });
      setDate(""); setNotes(""); setComposing(false); await refresh(); setNotice("Session proposal sent.");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "The session could not be proposed."); }
    finally { setSaving(false); }
  }

  async function act(input: Record<string, unknown>, success: string) {
    if (saving) return;
    setSaving(true); setError(""); setNotice("");
    try { await changeSession(input); reloadCredits(); await refresh(); setRescheduling(null); setNotice(success); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "The session could not be updated."); }
    finally { setSaving(false); }
  }

  function controls(session: SessionSummary) {
    const status = session.status;
    const tracked = session.exchange_type !== "swap";
    const started = Date.parse(session.scheduled_at) <= Date.now();
    const proposalOpen = Date.parse(session.proposed_at ?? session.scheduled_at) > Date.now();
    const hasVote = session.your_completion != null || session.partner_completion != null;
    const canAccept = session.can_accept && ["proposed", "reschedule_requested"].includes(status)
      && (!tracked || (proposalOpen && !hasVote));
    const canCancel = status === "proposed" || (["confirmed", "reschedule_requested"].includes(status) && (!tracked || !started));
    return <div className="session-buttons">
      {status === "confirmed" && (!tracked || !session.can_complete) && <Link className="ss-btn" href={`/sessions/${session.id}/call`}><Video size={16} aria-hidden="true" /> Join</Link>}
      {canAccept && <button className="ss-btn" disabled={saving || (session.exchange_type === "lesson" && status === "proposed" &&
        (session.learner_available_minutes ?? -1) < session.duration_minutes)}
        onClick={() => void act({ action: "accept", session_id: session.id }, "Session confirmed.")}>
        {status === "reschedule_requested" ? "Accept new time" : session.exchange_type === "lesson" ? "Accept and reserve credits" : "Accept"}
      </button>}
      {status === "confirmed" && (!tracked || !started) && <button className="ss-btn-ghost" disabled={saving} onClick={() => { setRescheduling(session.id); setRescheduleDate(localDateTime(session.scheduled_at)); }}>Suggest new time</button>}
      {session.can_complete && session.your_completion !== true && <button className="ss-btn" disabled={saving}
        onClick={() => void act({ action: "complete", session_id: session.id }, tracked ? "Your completion response was saved." : "Session marked complete.")}>
        {tracked ? "Confirm it happened" : "Mark complete"}
      </button>}
      {tracked && session.can_complete && session.your_completion !== false && <button className="ss-btn-ghost" disabled={saving}
        onClick={() => void act({ action: "did_not_happen", session_id: session.id }, "Your completion response was saved.")}>Report that it did not happen</button>}
      {canCancel && <button className="ss-btn-quiet" disabled={saving} onClick={() => void act({ action: "cancel", session_id: session.id }, "Session cancelled.")}>
        {status === "proposed" && session.can_accept ? "Decline" : "Cancel session"}
      </button>}
      {rescheduling === session.id && <form className="session-reschedule-form" onSubmit={event => { event.preventDefault(); void act({ action: "reschedule", session_id: session.id, scheduled_at: new Date(rescheduleDate).toISOString() }, "New time proposed."); }}>
        <input className="ss-input" aria-label="New proposed time" type="datetime-local" required value={rescheduleDate} onChange={event => setRescheduleDate(event.target.value)} />
        <button className="ss-btn" disabled={saving || !rescheduleDate}>Send</button><button type="button" className="ss-btn-quiet" onClick={() => setRescheduling(null)}>Keep time</button>
      </form>}
    </div>;
  }

  const STATUS: Record<SessionSummary["status"], string> = { proposed: "Proposed", confirmed: "Confirmed", reschedule_requested: "New time suggested", cancelled: "Cancelled", completed: "Done" };
  const isOpen = (s: SessionSummary) => ["proposed", "confirmed", "reschedule_requested"].includes(s.status);
  const now = Date.now();
  const needsReply = sessions.filter(s => isOpen(s) && ["proposed", "reschedule_requested"].includes(s.status)
    && s.can_accept && Date.parse(s.proposed_at ?? s.scheduled_at) > now);
  const waiting = sessions.filter(s => isOpen(s) && s.exchange_type !== "swap" && s.status !== "proposed"
    && Date.parse(s.scheduled_at) <= now && !needsReply.includes(s));
  const upcoming = sessions.filter(s => isOpen(s) && !needsReply.includes(s) && !waiting.includes(s)
    && Date.parse(s.scheduled_at) >= now).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const past = sessions.filter(s => !needsReply.includes(s) && !waiting.includes(s) && !upcoming.includes(s));
  const showForm = composing && matches.length > 0;

  function card(session: SessionSummary) {
    const when = new Date(session.scheduled_at);
    const disputed = session.your_completion === false || session.partner_completion === false;
    const recorded = session.your_completion != null || session.partner_completion != null;
    const pending = isOpen(session) && session.exchange_type !== "swap" && recorded;
    const statusLabel = pending ? (disputed ? "Needs review" : "Awaiting completion") : STATUS[session.status];
    return <article className={`ss-card session-item${session.id === selectedId ? " is-selected" : ""}`} key={session.id} id={`session-${session.id}`}>
      <div className="session-date" aria-hidden="true"><span>{when.toLocaleDateString(undefined, { month: "short" })}</span><strong>{when.getDate()}</strong></div>
      <div className="session-body">
        <div className="session-who"><Avatar name={session.partner.display_name} size={28} /><strong>{session.partner.display_name}</strong><span className={`session-status session-status-${session.status}`}>{statusLabel}</span></div>
        <p className="session-when">{when.toLocaleString(undefined, { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })} · {session.duration_minutes} min</p>
        {session.status === "reschedule_requested" && session.proposed_at && <p className="session-when">Suggested: {new Date(session.proposed_at).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>}
        {session.exchange_type === "swap" && <p className="session-when">Direct skill swap · no credits</p>}
        {session.exchange_type === "lesson" && <p className="session-notes">
          Credit lesson · {session.learner_is_you ? session.partner.display_name : "You"} {session.learner_is_you ? "teaches" : "teach"} {session.teaching_skill}
          {" · "}{creditAmount(session.duration_minutes)}
        </p>}
        {session.exchange_type === "earning_swap" && <p className="session-notes">
          Credit-earning swap · {session.teaching_skill} and {session.return_skill} · each earns {creditAmount(session.duration_minutes / 2)} after both confirm
        </p>}
        {session.exchange_type === "lesson" && session.status === "proposed" && <p className="session-when">
          {session.learner_available_minutes == null ? "Learner balance unavailable. Reload to check." :
            `Learner available: ${creditAmount(session.learner_available_minutes)}. ${session.learner_available_minutes >= session.duration_minutes
              ? "Acceptance reserves the lesson cost."
              : "The learner needs more credits before this can be accepted."}`}
        </p>}
        {pending && <p className="session-when">
          {disputed ? "A participant reported that the session did not happen. Credits stay on hold until both responses agree."
            : session.your_completion === true ? "You confirmed. Waiting for your partner." : "Your partner confirmed. Record whether the session happened."}
        </p>}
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
    <p className="ss-muted sessions-intro">Plan a direct swap or learn with time credits. 1 credit = 1 hour of teaching. <Link href="/profile#credits-title">View your credits</Link></p>
    {showForm && <form className="ss-card session-new" onSubmit={submitProposal}>
      <label className="ss-field">With<select className="ss-select" required value={matchId} onChange={event => { setMatchId(event.target.value); setExchangeChoice(null); setSkillChoice(null); }}><option value="">Choose a match</option>{matches.map(match => <option value={match.id} key={match.id}>{match.partner.display_name}</option>)}</select></label>
      <label className="ss-field">Session type<select className="ss-select" value={exchangeType}
        onChange={event => { setExchangeChoice(event.target.value as SessionSummary["exchange_type"]); setSkillChoice(null); setReturnSkill(""); }}>
        <option value="swap">Direct skill swap</option>
        <option value="lesson">Credit lesson · I want to learn</option>
        <option value="earning_swap">Credit-earning swap · we both teach</option>
      </select></label>
      {exchangeType !== "swap" && <label className="ss-field">Skill {partner?.display_name ?? "your partner"} will teach
        <select className="ss-select" required value={skill} onChange={event => setSkillChoice(event.target.value)}>
          <option value="">Choose a skill</option>
          {(partner?.teaches ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        {partner && !partner.teaches?.length && <span>This member has no listed teaching skills.</span>}
      </label>}
      {exchangeType === "earning_swap" && <label className="ss-field">Skill you will teach
        <select className="ss-select" required value={returnSkill} onChange={event => setReturnSkill(event.target.value)}>
          <option value="">Choose a skill</option>
          {ownSkills?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        {!ownSkills && !skillsError && <span role="status">Loading your skills…</span>}
        {ownSkills?.length === 0 && <Link href="/onboarding">Add a teaching skill to your profile</Link>}
      </label>}
      {exchangeType === "earning_swap" && skillsError && <p role="alert">Could not load your skills. <button type="button" className="ss-btn-quiet" onClick={() => setRetrySkills(value => value + 1)}>Retry</button></p>}
      <label className="ss-field">When<input className="ss-input" type="datetime-local" required value={date} onChange={event => setDate(event.target.value)} /></label>
      <label className="ss-field">How long<select className="ss-select" value={duration} onChange={event => setDuration(Number(event.target.value))}><option value={30}>30 min</option><option value={60}>1 hour</option><option value={90}>1.5 hours</option><option value={120}>2 hours</option></select></label>
      <label className="ss-field session-new-notes">What to work on<input className="ss-input" maxLength={1000} placeholder="Optional" value={notes} onChange={event => setNotes(event.target.value)} /></label>
      {exchangeType === "lesson" && <div className="session-credit-terms">
        <p>Teacher: {partner?.display_name ?? "Choose a match"} · {partner?.teaches?.find(item => item.id === skill)?.name ?? "Choose a skill"} · {duration} minutes · costs {creditAmount(duration)}.</p>
        {credits && <p>Available: {creditAmount(credits.available)}.</p>}
        {!credits && !creditError && <p role="status">Checking your balance…</p>}
        {creditError && <p role="alert">{creditError} <button type="button" className="ss-btn-quiet" onClick={reloadCredits}>Retry</button></p>}
        {credits && credits.available < duration && <p>You need more available credits for this lesson. Earn more by teaching a lesson or taking part in a credit-earning swap.</p>}
        <p>Your teacher can see your available balance while this proposal is open. Acceptance reserves the cost. Cancel before the start to release it. Both participants confirm after the lesson before credits transfer.</p>
      </div>}
      {exchangeType === "earning_swap" && <p className="session-credit-terms">Each person teaches for {duration / 2} minutes and earns {creditAmount(duration / 2)} once both confirm. There is no booking charge.</p>}
      <button className="ss-btn" disabled={saving || !matchId || !date || !canPropose}>{saving ? "Sending…" : "Send proposal"}</button>
    </form>}
    {error && <p className="ss-error" role="alert">{error}{" "}
      <button type="button" className="ss-btn-quiet" onClick={() => {
        setError(""); setLoading(true); reloadCredits(); setLoadAttempt(value => value + 1);
      }}>Refresh sessions</button>
    </p>}{notice && <p className="ss-note" role="status">{notice}</p>}
    {loading && <p className="ss-loading" role="status">Loading sessions…</p>}
    {!loading && !error && !matches.length && !sessions.length && <Empty title="Match with someone to plan a session"><Link className="ss-btn" href="/dashboard">Find someone to swap with</Link></Empty>}
    {!loading && matches.length > 0 && !sessions.length && !error && <p className="ss-muted">No sessions yet. Choose New session to propose a time.</p>}
    {!!needsReply.length && <section><h2 className="ss-section-title">Needs your reply</h2><div className="session-list">{needsReply.map(card)}</div></section>}
    {!!upcoming.length && <section><h2 className="ss-section-title">Upcoming</h2><div className="session-list">{upcoming.map(card)}</div></section>}
    {!!waiting.length && <section><h2 className="ss-section-title">Completion and review</h2><div className="session-list">{waiting.map(card)}</div></section>}
    {!!past.length && <section><h2 className="ss-section-title">Past sessions</h2><div className="session-list is-past">{past.sort((a,b) => b.scheduled_at.localeCompare(a.scheduled_at)).map(card)}</div></section>}
    {selectedId && !loading && !sessions.some(session => session.id === selectedId) && <Empty title="This session isn’t available"><Link className="ss-btn-ghost" href="/sessions">All sessions</Link></Empty>}
  </div>;
}
