"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, MessageCircle } from "lucide-react";
import { loadMatches, type MatchSummary } from "@/lib/discovery/client";
import { SafetyActions } from "@/components/safety/safety-actions";
import { PageHeader, Empty, Avatar, Chips, MoreMenu } from "@/components/ui/simple";

const DAY = 86_400_000;

export function Matches() {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [now] = useState(() => Date.now());
  useEffect(() => {
    const controller = new AbortController();
    loadMatches(controller.signal).then(result => {
      if (!controller.signal.aborted) setMatches(result.data);
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Matches could not be loaded.");
    })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [retry]);

  return <div className="ss-page">
    <PageHeader title="Matches" pose={matches.length ? "cheer" : "think"}>
      <Link className="ss-btn-ghost" href="/sessions"><CalendarDays size={16} aria-hidden="true" /> Sessions</Link>
    </PageHeader>
    <p className="ss-muted matches-intro">Open a conversation to plan a skill swap or credit lesson.</p>
    {loading && <p className="ss-loading" role="status">Loading matches…</p>}
    {error && <div className="ss-error"><span role="alert">{error}</span><button className="ss-btn-ghost" onClick={() => { setLoading(true); setError(""); setRetry(value => value + 1); }}>Try again</button></div>}
    {!loading && !error && !matches.length && <Empty title="No matches yet"><Link className="ss-btn" href="/dashboard">Find someone to swap with</Link></Empty>}
    {!!matches.length && <div className="ss-grid">{matches.map(match => {
      const { you_can_learn, you_can_teach } = match.partner.compatibility;
      const teachingOnly = !you_can_learn.length && !!you_can_teach.length;
      const learningOnly = !!you_can_learn.length && !you_can_teach.length;
      return <article key={match.id} className="ss-card match-tile">
        <div className="person-top">
          <Avatar name={match.partner.display_name} src={match.partner.avatar_url} size={48} />
          <div className="person-name">
            <h3>{match.partner.display_name}{now - new Date(match.created_at).getTime() < DAY && <span className="match-new">New</span>}</h3>
            <span className="match-when">Matched {new Date(match.created_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</span>
          </div>
          <MoreMenu label={`More options for ${match.partner.display_name}`}>
            <SafetyActions targetId={match.partner.id} matchId={match.id} onBlocked={() => location.reload()} />
          </MoreMenu>
        </div>
        <div className="match-reason">
          {you_can_learn.length > 0 && <p>You can learn {you_can_learn.map(skill => skill.name).join(", ")} from {match.partner.display_name.split(" ")[0]}.</p>}
          {you_can_teach.length > 0 && <p>{match.partner.display_name.split(" ")[0]} can learn {you_can_teach.map(skill => skill.name).join(", ")} from you.</p>}
          {teachingOnly && <p>They can request a credit lesson. You earn one credit per hour after you both confirm the lesson happened.</p>}
          {!you_can_learn.length && !you_can_teach.length && <p>You both showed interest in connecting. Review each other’s skills to choose a topic.</p>}
        </div>
        {match.partner.bio && <p className="person-bio">{match.partner.bio}</p>}
        {match.partner.meeting_preference && <p className="match-when">Prefers {match.partner.meeting_preference === "either" ? "online or in person" : match.partner.meeting_preference === "online" ? "online meetings" : "in-person meetings"}</p>}
        {match.partner.teaches.length > 0 && <div className="match-skills"><span className="ss-label">Can teach</span><Chips items={match.partner.teaches} tone="teach" /></div>}
        {match.partner.learns.length > 0 && <div className="match-skills"><span className="ss-label">Wants to learn</span><Chips items={match.partner.learns} tone="learn" /></div>}
        <div className="person-actions">
          <Link className="ss-btn" href={`/messages/${match.id}`}><MessageCircle size={16} aria-hidden="true" /> Message</Link>
          {!teachingOnly && <Link className="ss-btn-ghost" href={`/sessions?match=${match.id}`}><CalendarDays size={16} aria-hidden="true" /> {learningOnly ? "Request a lesson" : "Plan session"}</Link>}
        </div>
      </article>;
    })}</div>}
  </div>;
}
