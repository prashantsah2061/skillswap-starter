"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { useReducedEffects } from "./motion-preferences";
import { Girl } from "@/components/girl/girl";

// Login companion: she strolls in from the left edge of the screen, passes
// behind the centered sign-in box, stops on its right, opens her book and
// reads. When sign-in succeeds she closes it and walks off to the right.

type Phase = "walking" | "opening" | "reading" | "leaving";

const WALK_IN = 8; // seconds to stroll from the left edge to her spot

export function ReadingGirl({ leaving }: { leaving: boolean }) {
  const reduced = useReducedEffects();
  const [intro, setIntro] = useState<Exclude<Phase, "leaving">>("walking");

  useEffect(() => {
    if (reduced) return;
    const toOpening = setTimeout(() => setIntro("opening"), WALK_IN * 1000);
    const toReading = setTimeout(() => setIntro("reading"), WALK_IN * 1000 + 700);
    return () => { clearTimeout(toOpening); clearTimeout(toReading); };
  }, [reduced]);

  const phase: Phase = leaving ? "leaving" : reduced ? "reading" : intro;
  const walking = phase === "walking" || phase === "leaving";

  return (
    <motion.div
      className="reading-girl"
      aria-hidden="true"
      initial={reduced ? false : { x: "-100vw" }}
      animate={{ x: phase === "leaving" && !reduced ? "60vw" : "0vw" }}
      transition={{ duration: phase === "leaving" ? 2 : WALK_IN, ease: phase === "leaving" ? "easeIn" : [0.25, 0.1, 0.35, 1] }}
    >
      <Girl className="reading-girl-svg" pose={walking ? "walk" : "read"} step={1.5} carryBook bookOpen={phase === "opening" || phase === "reading"} />
    </motion.div>
  );
}
