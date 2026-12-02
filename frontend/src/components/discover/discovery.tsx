"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import type { DiscoverResponse, DiscoveryCandidate, PendingInterest } from "@shared/discovery";
import { loadDiscovery, loadPendingInterests, loadPublicOnboarding, recordSwipe, PublicApiError, type PublicSkill, type PublicSelection } from "@/lib/discovery/client";
import { Search, X } from "lucide-react";
import { SkillCard } from "./skill-card";
import { PageHeader, Empty, Avatar } from "@/components/ui/simple";

export function Discovery({ initialSearch = "" }: { initialSearch?: string }) {
  const [result, setResult] = useState<DiscoverResponse | null>(null);
  const [catalog, setCatalog] = useState<PublicSkill[]>([]);
  const [selections, setSelections] = useState<PublicSelection[]>([]);
  const [pending, setPending] = useState<PendingInterest[]>([]);
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [skillId, setSkillId] = useState("");
  const [mode, setMode] = useState<"" | "online" | "in_person">("");
  const [includeSkipped, setIncludeSkipped] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [authPath, setAuthPath] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "pending" | "matched"; name: string; matchId?: string } | null>(null);
  const active = useRef<AbortController | null>(null);
  const filters = { skillId: skillId || undefined, mode: mode || undefined, includeSkipped, browse: true, search };

  function fetchPage(controller: AbortController, cursor: string | null) {
    return loadDiscovery(cursor, controller.signal, filters).then(page => {
      if (controller.signal.aborted) return;
      setResult(previous => ({ ...page, data: cursor ?
        [...(previous?.data || []), ...page.data.filter(row => !previous?.data.some(old => old.id === row.id))] : page.data }));
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : "Partners could not be loaded. Please try again.");
      if (reason instanceof PublicApiError) {
        setAuthPath(reason.status === 401 ? "/login" : reason.code === "MFA_REQUIRED" ? "/mfa" : null);
        if (reason.status === 401 || reason.status === 403 || reason.code === "CURSOR_EXPIRED") setResult(null);
      }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
  }

  function reload(cursor: string | null = null) {
    active.current?.abort();
    const controller = new AbortController(); active.current = controller;
    setLoading(true); setError(""); setAuthPath(null);
    void fetchPage(controller, cursor);
  }

  useEffect(() => {
    const controller = new AbortController();
    void Promise.all([loadPublicOnboarding(controller.signal).then(value => {
      setCatalog(value.catalog); setSelections(value.selections);
    }), loadPendingInterests(controller.signal).then(value => setPending(value.data))]).catch(() => {
      // Discovery has its own retry state; optional filter and pending data can
      // fail independently without making a valid recommendation feed disappear.
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    void fetchPage(controller, null);
    return () => active.current?.abort();
  // Restart from the top when explicit discovery filters change.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skillId, mode, includeSkipped, search]);

  const reason = result?.meta.reason;
  const reciprocal = result?.data.filter(row => row.recommendation_type === "reciprocal") ?? [];
  const oneWay = result?.data.filter(row => row.recommendation_type === "one_way") ?? [];
  const oneWayCanLearn = oneWay.filter(row => row.compatibility.you_can_learn.length > 0);
  const oneWayCanTeach = oneWay.filter(row => row.compatibility.you_can_teach.length > 0);
  const otherMembers = result?.data.filter(row => !row.recommendation_type) ?? [];
  const hasFilters = Boolean(search || skillId || mode);

  async function decide(profileId: string, decision: "like" | "pass") {
    if (!result || busyId) return;
    setBusyId(profileId); setError(""); setNotice(null);
    try {
      const response = await recordSwipe(profileId, decision);
      const profile = result.data.find(row => row.id === profileId);
      setResult(current => current ? { ...current, data: current.data.filter(row => row.id !== profileId) } : current);
      if (decision === "like" && profile) {
        if (response.data.matched && response.data.match_id) setNotice({ kind: "matched", name: profile.display_name, matchId: response.data.match_id });
        else {
          setNotice({ kind: "pending", name: profile.display_name });
          setPending(current => [{ created_at: new Date().toISOString(), partner: profile }, ...current.filter(item => item.partner.id !== profile.id)]);
        }
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your decision could not be saved. Please try again.");
      if (reason instanceof PublicApiError) setAuthPath(reason.status === 401 ? "/login" : reason.code === "MFA_REQUIRED" ? "/mfa" : null);
    } finally { setBusyId(null); }
  }

  function resetFeed() {
    active.current?.abort();
    setResult(null); setError(""); setAuthPath(null); setLoading(true);
  }

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextSearch = searchInput.trim();
    if (nextSearch === search) return;
    resetFeed();
    setSearch(nextSearch);
  }

  function clearFilters() {
    resetFeed();
    setSearchInput(""); setSearch(""); setSkillId(""); setMode("");
  }

  function revisitSkipped(next: boolean) {
    resetFeed();
    setIncludeSkipped(next);
  }

  function renderProfile(profile: DiscoveryCandidate) {
    return <SkillCard key={profile.id} profile={profile} busy={Boolean(busyId)}
      onDecision={reason ? undefined : decision => void decide(profile.id, decision)}
      onBlock={id => setResult(current => current ? { ...current, data: current.data.filter(row => row.id !== id) } : current)} />;
  }

  return <div className="ss-page people-page">
    <PageHeader title="Find people" pose="think">
      <form className="ss-search" onSubmit={applySearch} role="search">
        <Search size={17} aria-hidden="true" />
        <input className="ss-input" type="search" aria-label="Search by name or skill" placeholder="Name or skill" value={searchInput} maxLength={100} onChange={event => setSearchInput(event.target.value)} />
      </form>
      <select className="ss-select people-filter" aria-label="Skill to learn" value={skillId} onChange={event => { resetFeed(); setSkillId(event.target.value); }}>
        <option value="">Any skill</option>
        {selections.filter(row => row.direction === "learn").map(row => <option value={row.skill_id} key={row.skill_id}>{catalog.find(item => item.id === row.skill_id)?.name ?? "Saved skill"}</option>)}
      </select>
      <select className="ss-select people-filter" aria-label="Meeting preference" value={mode} onChange={event => { resetFeed(); setMode(event.target.value as typeof mode); }}>
        <option value="">Online or in person</option><option value="online">Online</option><option value="in_person">In person</option>
      </select>
      {hasFilters && <button className="ss-btn-quiet" type="button" onClick={clearFilters}><X size={15} aria-hidden="true" /> Clear</button>}
    </PageHeader>

    <div aria-busy={loading}>
      {notice?.kind === "matched" && notice.matchId && <div className="ss-note" role="status"><strong>It’s a match with {notice.name}!</strong><Link className="ss-btn" href={`/messages/${notice.matchId}`}>Say hello</Link><button className="ss-btn-quiet" onClick={() => setNotice(null)}>Later</button></div>}
      {notice?.kind === "pending" && <p className="ss-note" role="status">Sent. You’ll match if {notice.name} is interested too.</p>}
      {pending.length > 0 && <div className="people-waiting" aria-label="Waiting to hear back">
        <span className="ss-label">Waiting on</span>
        {pending.map(item => <span key={item.partner.id} className="people-waiting-person" title={`${item.partner.display_name} hasn’t replied yet`}><Avatar name={item.partner.display_name} size={26} />{item.partner.display_name}</span>)}
      </div>}
      {error && <div className="ss-error"><span role="alert">{error}</span>{authPath ? <Link className="ss-btn" href={authPath}>{authPath === "/mfa" ? "Verify sign-in" : "Sign in again"}</Link> : <button className="ss-btn-ghost" onClick={() => reload(result?.meta.next_cursor || null)}>Try again</button>}</div>}
      {reason && <Empty pose="cheer" title={reason === "PROFILE_REQUIRED" ? "Tell people a bit about you first" : "Add a skill you want to learn"}><Link className="ss-btn" href="/onboarding">Set up your profile</Link></Empty>}
      {!loading && !error && result && (!reason || hasFilters) && !result.data.length && <Empty title={hasFilters ? "No one matches that yet" : includeSkipped ? "That’s everyone you skipped" : "No new people right now"}>
        {hasFilters && <button className="ss-btn-ghost" onClick={clearFilters}>Clear filters</button>}
        {!includeSkipped && !hasFilters && <button className="ss-btn-ghost" onClick={() => revisitSkipped(true)}>See people you skipped</button>}
        {includeSkipped && <button className="ss-btn-ghost" onClick={() => revisitSkipped(false)}>Back to new people</button>}
      </Empty>}
      {!!reciprocal.length && <section aria-labelledby="reciprocal-heading"><h2 id="reciprocal-heading" className="ss-section-title">You can swap</h2><div className="ss-grid">{reciprocal.map(renderProfile)}</div></section>}
      {!!oneWayCanLearn.length && <section aria-labelledby="one-way-learn-heading"><h2 id="one-way-learn-heading" className="ss-section-title">Can teach you</h2><p className="ss-muted">This is a one-way learning fit, not a direct swap. Once you both connect, you can request a credit lesson. Verified accounts receive one 60-minute Starter credit.</p><div className="ss-grid">{oneWayCanLearn.map(renderProfile)}</div></section>}
      {!!oneWayCanTeach.length && <section aria-labelledby="one-way-teach-heading"><h2 id="one-way-teach-heading" className="ss-section-title">Want to learn from you</h2><p className="ss-muted">This is a one-way learning fit, not a direct swap. A mutual connection is still required; you can offer a credit lesson.</p><div className="ss-grid">{oneWayCanTeach.map(renderProfile)}</div></section>}
      {!!otherMembers.length && <section aria-labelledby="members-heading"><h2 id="members-heading" className="ss-section-title">More people</h2><div className="ss-grid">{otherMembers.map(renderProfile)}</div></section>}
      {loading && <p className="ss-loading" role="status">{result ? "Loading more…" : "Finding people…"}</p>}
      {!loading && !error && !!result?.meta.next_cursor && <div className="people-more"><button className="ss-btn-ghost" onClick={() => reload(result.meta.next_cursor)}>Show more people</button></div>}
    </div>
  </div>;
}
