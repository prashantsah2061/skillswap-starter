"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { PageHeader, Avatar, Chips } from "@/components/ui/simple";
import { ProfileTabs } from "@/components/ui/profile-tabs";
import { loadPublicOnboarding, savePublicOnboarding, withSkillChoices, PublicApiError, type PublicSkill, type PublicSelection, type SkillChoice } from "@/lib/discovery/client";

const noChoices: SkillChoice[] = [];

export function PublicOnboarding({ choices = noChoices }: { choices?: SkillChoice[] }) {
  const [catalog, setCatalog] = useState<PublicSkill[]>([]);
  const [selections, setSelections] = useState<PublicSelection[]>([]);
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [preference, setPreference] = useState<"online" | "in_person" | "either" | "">("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [authPath, setAuthPath] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadPublicOnboarding(controller.signal).then(value => {
      if (controller.signal.aborted) return;
      const available = new Set(value.catalog.map(skill => skill.id));
      setCatalog(value.catalog);
      setSelections(withSkillChoices(value.selections, choices.filter(choice => available.has(choice.skill_id))));
      setName(value.profile?.display_name || ""); setBio(value.profile?.bio || "");
      setPreference(value.profile?.meeting_preference || "");
      setReady(true); setError(""); setAuthPath(null);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : "Your public profile could not be loaded.");
      if (reason instanceof PublicApiError) setAuthPath(reason.status === 401 ? "/login" : reason.code === "MFA_REQUIRED" ? "/mfa" : null);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [choices, reload]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving || !ready) return;
    setSaved(false); setError("");
    if (!selections.length) {
      setError("Choose at least one skill to learn or teach."); return;
    }
    setSaving(true);
    try { await savePublicOnboarding({ display_name: name.trim(), bio: bio.trim(), meeting_preference: preference || null }, selections); setSaved(true); }
    catch (reason) {
      const message = reason instanceof Error ? reason.message : "The save could not be completed.";
      setError(`${message} Some changes may already be saved. Retry to finish, or reload to review saved choices.`);
      if (reason instanceof PublicApiError) setAuthPath(reason.status === 401 ? "/login" : reason.code === "MFA_REQUIRED" ? "/mfa" : null);
    } finally { setSaving(false); }
  }
  function retry() { setLoading(true); setReady(false); setSaved(false); setReload(value => value + 1); }
  const skillName = (skillId: string) => catalog.find(skill => skill.id === skillId)?.name || "Unavailable skill";
  const chipsFor = (direction: "teach" | "learn") => selections.filter(row => row.direction === direction).map(row => ({ id: row.skill_id, name: skillName(row.skill_id) }));
  const missingForMatching = [
    !bio.trim() && "Add a short bio so people know what you’re looking for.",
    !selections.length && "Add at least one skill to learn or teach.",
    !preference && "Choose how you prefer to meet (online, in person, or either).",
  ].filter(Boolean) as string[];
  const MEET = { online: "Online", in_person: "In person", either: "Either" } as const;
  return <div className="ss-page">
    <PageHeader title="Profile" pose="read"><ProfileTabs current="skills" /></PageHeader>
    {loading ? <p className="ss-loading" role="status">Loading your profile…</p> : <form className="profile-grid" onSubmit={save}>
      <section className={`ss-card profile-readiness${missingForMatching.length ? " has-missing" : ""}`} aria-labelledby="readiness-title">
        <h2 id="readiness-title">Your public matching profile</h2>
        <p>Add a skill to learn, a skill to teach, or both.</p>
        {missingForMatching.length
          ? <ul>{missingForMatching.map(item => <li key={item}>{item}</li>)}</ul>
          : <p className="ss-note">Your key matching details are filled in.</p>}
      </section>
      <aside className="ss-card profile-card" aria-label="How others see you">
        <span className="ss-label">How others see you</span>
        <Avatar name={name || "?"} size={64} />
        <h2>{name || "Your name"}</h2>
        {bio && <p className="person-bio">{bio}</p>}
        {preference && <span className="ss-muted">{preference === "either" ? "Online or in person" : MEET[preference]}</span>}
        {chipsFor("teach").length > 0 && <div className="profile-card-skills"><span className="ss-label">Teaches</span><Chips items={chipsFor("teach")} tone="teach" /></div>}
        {chipsFor("learn").length > 0 && <div className="profile-card-skills"><span className="ss-label">Wants to learn</span><Chips items={chipsFor("learn")} tone="learn" /></div>}
      </aside>
      <section className="ss-card profile-form-card">
        <fieldset className="profile-fields" disabled={!ready || saving}>
          <label className="ss-field">Name<input className="ss-input" required minLength={2} maxLength={80} value={name} onChange={event => { setName(event.target.value); setSaved(false); }} /></label>
          <label className="ss-field">About you<textarea className="ss-textarea" rows={3} maxLength={500} placeholder="A line or two about you" value={bio} onChange={event => { setBio(event.target.value); setSaved(false); }} /></label>
          <div className="ss-field" role="group" aria-label="How you like to meet">How you like to meet
            <div className="ss-seg">{(["online", "in_person", "either"] as const).map(value => <button type="button" key={value} aria-pressed={preference === value} onClick={() => { setPreference(current => current === value ? "" : value); setSaved(false); }}>{MEET[value]}</button>)}</div>
          </div>
          {(["teach", "learn"] as const).map(direction => <fieldset key={direction} className="profile-skillset">
            <legend className="ss-field">{direction === "teach" ? "I can teach" : "I want to learn"}</legend>
            {selections.filter(row => row.direction === direction).map(row => <div className={`profile-skill profile-skill-${direction}`} key={row.skill_id}>
              <strong>{skillName(row.skill_id)}</strong>
              <select className="ss-select" aria-label={`${skillName(row.skill_id)} ${direction} current level`} value={row.level} onChange={event => { const level = event.target.value as PublicSelection["level"]; setSelections(value => value.map(item => item.skill_id === row.skill_id && item.direction === direction ? { ...item, level } : item)); setSaved(false); }}><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option></select>
              {direction === "learn" && <select className="ss-select" aria-label={`${skillName(row.skill_id)} learning goal level`} value={row.goal_level || ""} onChange={event => { const goal_level = (event.target.value || null) as PublicSelection["goal_level"]; setSelections(value => value.map(item => item.skill_id === row.skill_id && item.direction === direction ? { ...item, goal_level } : item)); setSaved(false); }}><option value="">Goal: not sure</option><option value="beginner">Goal: beginner</option><option value="intermediate">Goal: intermediate</option><option value="advanced">Goal: advanced</option></select>}
              <button type="button" className="ss-icon-btn profile-skill-remove" aria-label={`Remove ${skillName(row.skill_id)} from ${direction}`} onClick={() => { setSelections(value => value.filter(item => item !== row)); setSaved(false); }}><X size={16} aria-hidden="true" /></button>
            </div>)}
            <select className="ss-select profile-add" aria-label={`Add a skill to ${direction}`} value="" onChange={event => { const skill_id = event.target.value; if (skill_id) { setSelections(value => [...value, { skill_id, direction, level: "beginner", goal_level: null }]); setSaved(false); } }}>
              <option value="">+ Add a skill</option>
              {catalog.filter(skill => !selections.some(row => row.skill_id === skill.id && row.direction === direction)).map(skill => <option value={skill.id} key={skill.id}>{skill.name}</option>)}
            </select>
          </fieldset>)}
          {!catalog.length && ready && <p className="ss-error">No skills are set up yet.</p>}
          <div className="profile-save">
            <button className="ss-btn" disabled={!catalog.length}>{saving ? "Saving…" : "Save"}</button>
            {!saving && <button type="button" className="ss-btn-quiet" onClick={retry}>Undo changes</button>}
          </div>
          <p className="ss-muted">Signed-in members can see this.</p>
        </fieldset>
        {error && <p className="ss-error" role="alert">{error}</p>}
        {authPath && <Link className="ss-btn" href={authPath}>{authPath === "/mfa" ? "Verify sign-in" : "Sign in again"}</Link>}
        {saved && <p className="ss-note" role="status">Saved. <Link href="/discover">Find matches →</Link></p>}
      </section>
    </form>}
  </div>;
}
