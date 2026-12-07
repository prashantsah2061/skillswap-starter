"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Check, Dices, Search, X } from "lucide-react";
import { categories } from "@/lib/frontend-data";
import { Girl, type GirlPose } from "@/components/girl/girl";
import { useReducedEffects } from "@/components/auth/motion-preferences";
import { loadPublicOnboarding, saveExploredSkills, type SkillChoice } from "@/lib/discovery/client";
import { AreaArt } from "./area-art";
import "./explore.css";

type Direction = SkillChoice["direction"];
type SkillSearch = { query: string; expanded?: string | null };

function randomId(pool: { id: string }[]) {
  return pool[Math.floor(Math.random() * pool.length)].id;
}

const catalogName = (name: string) => name.trim().normalize("NFC").toLowerCase();

export function ExploreHome() {
  const router = useRouter();
  const reduced = useReducedEffects();
  const [searches, setSearches] = useState<Record<Direction, SkillSearch>>({
    learn: { query: "" },
    teach: { query: "" },
  });
  const [hovered, setHovered] = useState<string | null>(null);
  const [shuffling, setShuffling] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [direction, setDirection] = useState<Direction>("learn");
  const [selected, setSelected] = useState<SkillChoice[]>([]);
  const [profileData, setProfileData] = useState<Awaited<ReturnType<typeof loadPublicOnboarding>> | null>(null);
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const tileRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    const controller = new AbortController();
    loadPublicOnboarding(controller.signal).then(data => {
      if (!controller.signal.aborted) setProfileData(data);
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "Skills could not be loaded.");
    });
    return () => controller.abort();
  }, [retry]);

  const { query, expanded: areaChoice } = searches[direction];
  const q = catalogName(query);
  const searchLabel = direction === "teach" ? "Search skills to teach" : "Search skills to learn";
  const catalog = profileData?.catalog ?? [];
  const groupedNames = new Set(categories.flatMap(area => area.skills.map(catalogName)));
  const catalogAreas = [
    ...categories.map(area => {
      const names = new Set(area.skills.map(catalogName));
      return { ...area, skills: catalog.filter(skill => names.has(catalogName(skill.name))) };
    }),
    { id: "more", name: "More skills", examples: "", skills: catalog.filter(skill => !groupedNames.has(catalogName(skill.name))) },
  ].filter(area => area.skills.length);
  const areas = q ? catalogAreas.map(area => ({
    ...area,
    skills: catalogName(area.name).includes(q)
      ? area.skills
      : area.skills.filter(skill => catalogName(skill.name).includes(q)),
  })).filter(area => area.skills.length) : catalogAreas;
  const expanded = areaChoice === undefined && q ? areas[0]?.id : areaChoice;

  function resetPick() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPicked(null);
    setShuffling(null);
  }

  function setQuery(next: string) {
    resetPick();
    setSearches(current => ({ ...current, [direction]: { query: next } }));
  }

  function switchDirection(next: Direction) {
    if (next === direction) return;
    resetPick();
    setHovered(null);
    setDirection(next);
  }

  async function findMatches() {
    if (saving || !profileData) return;
    if (!profileData.profile) {
      const choices = new URLSearchParams();
      selected.forEach(choice => choices.append(choice.direction, choice.skill_id));
      router.push(`/onboarding?${choices}`);
      return;
    }
    setSaving(true); setSaveError("");
    try {
      await saveExploredSkills(selected);
      router.push("/discover");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Your skills could not be saved. Try again.");
      setSaving(false);
    }
  }

  function pickForMe() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const pool = areas;
    if (!pool.length) return;
    const final = randomId(pool);
    setPicked(null);
    if (reduced) { land(final); return; }
    // flick through a few tiles, slowing down, then land
    let t = 0;
    for (let i = 0; i < 10; i++) {
      t += 70 + i * 22;
      const id = i === 9 ? final : randomId(pool);
      timers.current.push(setTimeout(() => setShuffling(id), t));
    }
    timers.current.push(setTimeout(() => land(final), t + 250));
  }
  function land(id: string) {
    setShuffling(null);
    setPicked(id);
    const tile = tileRefs.current[id];
    tile?.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
    tile?.focus({ preventScroll: true });
  }

  const thinkingAbout = shuffling ?? hovered ?? picked;
  const pose: GirlPose = picked && !shuffling && (!hovered || hovered === picked) ? "cheer" : "think";
  const highlighted = shuffling ?? picked;

  return (
    <div className="explore-home">
      <header className="explore-hero">
        <div className="explore-hero-copy">
            <h1>Find your next skill swap</h1>
            <p className="explore-intro">Choose skills you want to learn or can teach. Finding matches adds these skills to your public profile.</p>
            <div className="explore-direction" role="group" aria-label="Choose what the selected skill means">
              <button type="button" aria-pressed={direction === "learn"} onClick={() => switchDirection("learn")}>I want to learn</button>
              <button type="button" aria-pressed={direction === "teach"} onClick={() => switchDirection("teach")}>I can teach</button>
            </div>
          <div className="explore-tools">
            <label className="explore-search">
              <Search size={18} aria-hidden="true" />
              <input type="search" aria-label={searchLabel} value={query} onChange={e => setQuery(e.target.value)} placeholder={searchLabel} />
              {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={16} /></button>}
            </label>
            <button type="button" className="explore-pick" onClick={pickForMe} disabled={!!shuffling || !areas.length}>
              <Dices size={18} aria-hidden="true" /> Pick for me
            </button>
          </div>
        </div>
        <div className="explore-companion" aria-hidden="true">
          <div className="explore-bubble">
            <AnimatePresence mode="wait" initial={false}>
              {thinkingAbout
                ? <motion.div key={thinkingAbout} className="explore-bubble-art"
                    initial={{ opacity: 0, scale: reduced ? 1 : .85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: shuffling ? .06 : .18 }}>
                    <AreaArt id={thinkingAbout} />
                  </motion.div>
                : <motion.div key="dots" className="explore-bubble-dots" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {[0, 1, 2].map(i => <motion.span key={i} animate={reduced ? undefined : { y: [0, -4, 0] }} transition={{ duration: 1.2, delay: i * .15, repeat: Infinity }} />)}
                  </motion.div>}
            </AnimatePresence>
            <i /><i />
          </div>
          <Girl pose={pose} className="explore-girl" />
        </div>
      </header>

      <div className="explore-grid">
        {areas.map((c, i) => (
          <motion.div key={c.id}
            initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: .35, delay: reduced ? 0 : Math.min(i, 20) * .025 }}>
            <article
              className={`explore-tile${highlighted === c.id || expanded === c.id ? " is-highlighted" : ""}`}
              onPointerMove={e => { if (e.pointerType === "mouse" && hovered !== c.id) setHovered(c.id); }} onPointerLeave={() => setHovered(null)}
            >
              <button type="button" ref={el => { tileRefs.current[c.id] = el; }} className="explore-tile-toggle" aria-expanded={expanded === c.id}
                onFocus={() => setHovered(c.id)} onBlur={() => setHovered(null)} onClick={() => {
                  setSearches(current => ({ ...current, [direction]: { query, expanded: expanded === c.id ? null : c.id } }));
                  setPicked(c.id);
                }}>
                <span className="explore-tile-well"><AreaArt id={c.id} className="explore-tile-art" /></span>
                <span className="explore-tile-name">{c.name}</span>
              </button>
              {expanded === c.id && <div className="explore-skill-options">
                {c.skills.map(skill => {
                  const isChoice = (item: SkillChoice) => item.skill_id === skill.id && item.direction === direction;
                  const saved = profileData?.selections.some(isChoice);
                  const active = selected.some(isChoice);
                  return <span key={skill.id} className="explore-skill-row">
                    <span>{skill.name}</span>
                    <span className="explore-skill-actions">
                      <button type="button" className={active || saved ? "is-selected" : ""} aria-label={`${direction === "teach" ? "Teach" : "Learn"} ${skill.name}${saved ? " (saved)" : ""}`} aria-pressed={Boolean(active || saved)} disabled={saving || saved} onClick={() => setSelected(current => current.some(isChoice) ? current.filter(item => !isChoice(item)) : [...current, { skill_id: skill.id, direction }])}>
                        {active || saved ? <><Check size={14} aria-hidden="true" /> {saved ? "Saved" : "Selected"}</> : `Select to ${direction}`}
                      </button>
                    </span>
                  </span>;
                })}
              </div>}
            </article>
          </motion.div>
        ))}
      </div>

      {(selected.length > 0 || !!profileData?.selections.length) && <div className="explore-selection" aria-live="polite">
        <div>
          <strong>{selected.length ? `${selected.length} new skill choices` : "Your skills are saved"}</strong>
          {!!selected.length && <span>{selected.map(item => `${item.direction === "learn" ? "Learn" : "Teach"} ${catalog.find(skill => skill.id === item.skill_id)?.name}`).join(" · ")}</span>}
          {saveError && <p className="ss-error" role="alert">{saveError}</p>}
        </div>
        <button type="button" className="ss-btn" onClick={() => void findMatches()} disabled={saving}>{saving ? "Saving…" : "Find matches"}</button>
      </div>}

      {loadError && <div className="explore-empty">
        <p role="alert">{loadError}</p>
        <button type="button" onClick={() => { setLoadError(""); setRetry(value => value + 1); }}>Try again</button>
      </div>}
      {!profileData && !loadError && <p className="ss-loading" role="status">Loading skills…</p>}
      {profileData && !areas.length && (
        <div className="explore-empty">
          <p>{q ? `Nothing for “${query}” yet.` : "No skills are available yet."}</p>
          {q && <button type="button" onClick={() => setQuery("")}>Show everything</button>}
        </div>
      )}
    </div>
  );
}
