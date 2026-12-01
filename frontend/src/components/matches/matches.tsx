"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, MessageCircle } from "lucide-react";
import { loadMatches, type MatchSummary } from "@/lib/discovery/client";
import { SafetyActions } from "@/components/safety/safety-actions";
import { PageHeader, Empty, Avatar, MoreMenu } from "@/components/ui/simple";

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
    {loading && <p className="ss-loading" role="status">Loading matches…</p>}
    {error && <div className="ss-error"><span role="alert">{error}</span><button className="ss-btn-ghost" onClick={() => { setLoading(true); setError(""); setRetry(value => value + 1); }}>Try again</button></div>}
    {!loading && !error && !matches.length && <Empty title="No matches yet"><Link className="ss-btn" href="/dashboard">Find someone to swap with</Link></Empty>}
    {!!matches.length && <div className="ss-grid">{matches.map(match => <article key={match.id} className="ss-card match-tile">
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
      {match.partner.bio && <p className="person-bio">{match.partner.bio}</p>}
      <div className="person-actions">
        <Link className="ss-btn" href={`/messages/${match.id}`}><MessageCircle size={16} aria-hidden="true" /> Message</Link>
        <Link className="ss-icon-btn" href="/sessions" aria-label={`Schedule a session with ${match.partner.display_name}`} title="Schedule a session"><CalendarDays size={18} aria-hidden="true" /></Link>
      </div>
    </article>)}</div>}
  </div>;
}
