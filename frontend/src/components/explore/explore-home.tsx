"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { Dices, Search, X } from "lucide-react";
import { categories } from "@/lib/frontend-data";
import { Girl, type GirlPose } from "@/components/girl/girl";
import { useReducedEffects } from "@/components/auth/motion-preferences";
import { AreaArt } from "./area-art";
import "./explore.css";

function randomId(pool: { id: string }[]) {
  return pool[Math.floor(Math.random() * pool.length)].id;
}

export function ExploreHome() {
  const reduced = useReducedEffects();
  const [query, setQuery] = useState("");
  const [hovered, setHovered] = useState<string | null>(null);
  const [shuffling, setShuffling] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const tileRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const q = query.trim().toLowerCase();
  const areas = categories.filter(c => !q || `${c.name} ${c.examples} ${c.skills.join(" ")}`.toLowerCase().includes(q));

  function pickForMe() {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    const pool = areas.length ? areas : categories;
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
          <h1>What do you want to learn?</h1>
          <div className="explore-tools">
            <label className="explore-search">
              <Search size={18} aria-hidden="true" />
              <input type="search" aria-label="Search learning areas" value={query} onChange={e => { setQuery(e.target.value); setPicked(null); }} placeholder="Search" />
              {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={16} /></button>}
            </label>
            <button type="button" className="explore-pick" onClick={pickForMe} disabled={!!shuffling}>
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
            <Link
              href={`/explore/${c.id}`}
              ref={el => { tileRefs.current[c.id] = el; }}
              className={`explore-tile${highlighted === c.id ? " is-highlighted" : ""}`}
              onPointerMove={e => { if (e.pointerType === "mouse" && hovered !== c.id) setHovered(c.id); }} onPointerLeave={() => setHovered(null)}
              onFocus={() => setHovered(c.id)} onBlur={() => setHovered(null)}
            >
              <span className="explore-tile-well"><AreaArt id={c.id} className="explore-tile-art" /></span>
              <span className="explore-tile-name">{c.name}</span>
            </Link>
          </motion.div>
        ))}
      </div>

      {!areas.length && (
        <div className="explore-empty">
          <p>Nothing for “{query}” yet.</p>
          <button type="button" onClick={() => setQuery("")}>Show everything</button>
        </div>
      )}
    </div>
  );
}
