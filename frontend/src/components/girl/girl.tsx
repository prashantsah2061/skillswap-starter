"use client";

import { motion } from "motion/react";
import { useReducedEffects } from "@/components/auth/motion-preferences";

// SkillSwap's companion: an original hand-drawn SVG girl in glasses who shows
// up across the site. One figure, several poses. Purely decorative.

export type GirlPose = "walk" | "read" | "think" | "cheer" | "stand";

export const GIRL = {
  skin: "#f2c7a5", skinShade: "#e0a988",
  hair: "#3b2a24", hairLight: "#55402f",
  sweater: "#e4935f", sweaterShade: "#cf7d4b",
  jeans: "#4d6d84", jeansShade: "#3f5b6f",
  shoe: "#fbf7f1", book: "#4f6f5d", page: "#fffaf2",
};

const STEP = 1.2;

export function Girl({ pose, bookOpen = false, carryBook = false, className, step = STEP }: { pose: GirlPose; bookOpen?: boolean; carryBook?: boolean; className?: string; step?: number }) {
  const reduced = useReducedEffects();
  const walking = pose === "walk" && !reduced;
  const reading = pose === "read";
  const idle = !walking;

  return (
    <svg viewBox="0 0 200 420" className={className} aria-hidden="true" style={{ overflow: "visible" }}>
      <motion.ellipse
        cx="100" cy="404" rx="46" ry="7" fill="#3d3222" opacity=".12"
        animate={walking ? { rx: [46, 40, 46] } : { rx: 46 }}
        transition={{ duration: step / 2, repeat: walking ? Infinity : 0, ease: "easeInOut" }}
      />

      <motion.g
        animate={walking ? { y: [0, -5, 0] } : pose === "cheer" && !reduced ? { y: [0, -10, 0] } : idle && !reduced ? { y: [0, -1.5, 0] } : { y: 0 }}
        transition={walking
          ? { duration: step / 2, repeat: Infinity, ease: "easeInOut" }
          : pose === "cheer" ? { duration: .5, repeat: 1, ease: "easeOut" }
          : { duration: 4, repeat: Infinity, ease: "easeInOut" }}
      >
        <Legs walking={walking} step={step} />
        <path d="M74 232h52l2 22H72z" fill={GIRL.jeans} />

        {walking && <SwingArm back step={step} />}

        <path d="M70 168c0-14 12-24 30-24s30 10 30 24l-2 72H72z" fill={GIRL.sweater} />
        <path d="M72 226h56v14H72z" fill={GIRL.sweaterShade} />
        <path d="M88 146c4 7 20 7 24 0" fill="none" stroke={GIRL.sweaterShade} strokeWidth="5" strokeLinecap="round" />
        <path d="M92 128h16v18c-5 4-11 4-16 0z" fill={GIRL.skinShade} />

        {walking && <SwingArm carryBook={carryBook} step={step} />}
        {pose === "read" && <ReadingArms open={bookOpen} reading={reading} reduced={reduced} />}
        {(pose === "think" || pose === "cheer" || pose === "stand") && <RestArm />}
        {pose === "stand" && <RestArm front />}
        {pose === "think" && <ThinkArm />}
        {pose === "cheer" && <CheerArm reduced={reduced} />}
        {pose === "walk" && reduced && <><RestArm /><RestArm front /></>}

        <motion.g
          style={{ transformOrigin: "100px 128px", transformBox: "view-box" }}
          animate={
            reading ? { rotate: [4, 6, 4], y: 3 }
            : pose === "think" ? { rotate: -6, y: 0 }
            : { rotate: 0, y: 0 }
          }
          transition={reading && !reduced ? { duration: 5, repeat: Infinity, ease: "easeInOut" } : { duration: .4 }}
        >
          <Head eyes={reading ? "down" : pose === "think" ? "up" : "ahead"} smile={pose === "cheer" ? "big" : reading ? "soft" : "normal"} reduced={reduced} />
        </motion.g>
      </motion.g>
    </svg>
  );
}

function Legs({ walking, step }: { walking: boolean; step: number }) {
  const swing = (from: number) => walking
    ? { animate: { rotate: [from, -from, from] }, transition: { duration: step, repeat: Infinity, ease: "easeInOut" as const } }
    : { animate: { rotate: 0 }, transition: { duration: .3 } };
  return <>
    <motion.g style={{ transformOrigin: "110px 250px", transformBox: "view-box" }} {...swing(-16)}>
      <path d="M101 246h22l-2 142h-17z" fill={GIRL.jeansShade} />
      <path d="M101 384h21c8 0 14 5 14 12v3h-35z" fill={GIRL.shoe} stroke="#d9d0c4" strokeWidth="1.5" />
    </motion.g>
    <motion.g style={{ transformOrigin: "90px 250px", transformBox: "view-box" }} {...swing(16)}>
      <path d="M77 246h22l-1 142H80z" fill={GIRL.jeans} />
      <path d="M79 384h21v15H65v-3c0-7 6-12 14-12z" fill={GIRL.shoe} stroke="#d9d0c4" strokeWidth="1.5" />
    </motion.g>
  </>;
}

function SwingArm({ back = false, carryBook = false, step }: { back?: boolean; carryBook?: boolean; step: number }) {
  const origin = back ? "128px 158px" : "72px 158px";
  const r = back ? 14 : -14;
  return (
    <motion.g style={{ transformOrigin: origin, transformBox: "view-box" }} animate={{ rotate: [r, -r, r] }} transition={{ duration: step, repeat: Infinity, ease: "easeInOut" }}>
      {back ? <>
        <path d="M122 154c7-2 13 2 14 9l4 66h-14z" fill={GIRL.sweaterShade} />
        <circle cx="133" cy="234" r="7" fill={GIRL.skin} />
      </> : <>
        <path d="M78 154c-7-2-13 2-14 9l-4 66h14z" fill={GIRL.sweater} />
        {carryBook && <>
          <rect x="52" y="214" width="30" height="38" rx="3" fill={GIRL.book} />
          <rect x="54" y="216" width="4" height="34" rx="1" fill="#43604f" />
        </>}
        <circle cx="67" cy="232" r="7" fill={GIRL.skin} />
      </>}
    </motion.g>
  );
}

function RestArm({ front = false }: { front?: boolean }) {
  return front
    ? <g><path d="M78 154c-7-2-13 2-14 9l-4 66h14z" fill={GIRL.sweater} /><circle cx="67" cy="232" r="7" fill={GIRL.skin} /></g>
    : <g><path d="M122 154c7-2 13 2 14 9l4 66h-14z" fill={GIRL.sweaterShade} /><circle cx="133" cy="234" r="7" fill={GIRL.skin} /></g>;
}

function ThinkArm() {
  // elbow resting low, hand up at her chin
  return <g>
    <path d="M74 158 66 202 88 146" fill="none" stroke={GIRL.sweater} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="90" cy="138" r="8" fill={GIRL.skin} />
  </g>;
}

function CheerArm({ reduced }: { reduced: boolean }) {
  return (
    <motion.g
      style={{ transformOrigin: "72px 160px", transformBox: "view-box" }}
      animate={reduced ? undefined : { rotate: [0, -14, 6, -10, 0] }}
      transition={{ duration: 1, ease: "easeInOut" }}
    >
      <path d="M74 160 44 130 34 94" fill="none" stroke={GIRL.sweater} strokeWidth="15" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="32" cy="86" r="8" fill={GIRL.skin} />
    </motion.g>
  );
}

function ReadingArms({ open, reading, reduced }: { open: boolean; reading: boolean; reduced: boolean }) {
  return (
    <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .25 }}>
      <path d="M72 160c-8 4-10 14-8 30l2 30h12l-2-30z" fill={GIRL.sweater} />
      <path d="M128 160c8 4 10 14 8 30l-2 30h-12l2-30z" fill={GIRL.sweaterShade} />
      <Book open={open} reading={reading} reduced={reduced} />
      <path d="M60 214c0-5 4-8 9-8s8 4 8 8v8c0 4-4 6-8 6s-9-2-9-6z" fill={GIRL.skin} />
      <path d="M140 214c0-5-4-8-9-8s-8 4-8 8v8c0 4 4 6 8 6s9-2 9-6z" fill={GIRL.skin} />
    </motion.g>
  );
}

function Head({ eyes, smile, reduced }: { eyes: "ahead" | "down" | "up"; smile: "normal" | "soft" | "big"; reduced: boolean }) {
  const ey = eyes === "down" ? 99 : eyes === "up" ? 93 : 96;
  const ery = eyes === "down" ? 3 : 5.5;
  return (
    <g>
      <circle cx="100" cy="30" r="17" fill={GIRL.hair} />
      <path d="M52 86c-4-34 18-58 48-58s52 24 48 58l-4 34H56z" fill={GIRL.hair} />
      <ellipse cx="57" cy="94" rx="7" ry="10" fill={GIRL.skinShade} />
      <ellipse cx="143" cy="94" rx="7" ry="10" fill={GIRL.skinShade} />
      <ellipse cx="100" cy="92" rx="42" ry="44" fill={GIRL.skin} />
      <path d="M58 82c2-26 20-42 44-42 22 0 38 14 42 36-14-4-26-12-34-24-10 16-30 26-52 30z" fill={GIRL.hair} />
      <path d="M96 44c-8 10-20 18-34 22" fill="none" stroke={GIRL.hairLight} strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="74" cy="110" rx="8" ry="5" fill="#ec9c8f" opacity=".45" />
      <ellipse cx="126" cy="110" rx="8" ry="5" fill="#ec9c8f" opacity=".45" />

      <motion.g
        style={{ transformOrigin: "100px 96px", transformBox: "view-box" }}
        animate={reduced ? undefined : { scaleY: [1, 1, .1, 1, 1] }}
        transition={{ duration: 4.5, times: [0, .9, .93, .96, 1], repeat: Infinity }}
      >
        <ellipse cx={eyes === "up" ? 84 : 82} cy={ey} rx="4.5" ry={ery} fill="#2c2420" />
        <ellipse cx={eyes === "up" ? 120 : 118} cy={ey} rx="4.5" ry={ery} fill="#2c2420" />
        {eyes !== "down" && <>
          <circle cx={eyes === "up" ? 85.5 : 83.5} cy={ey - 2} r="1.5" fill="#fff" />
          <circle cx={eyes === "up" ? 121.5 : 119.5} cy={ey - 2} r="1.5" fill="#fff" />
        </>}
      </motion.g>

      <g fill="none" stroke="#2c2420" strokeWidth="3">
        <circle cx="82" cy="97" r="13" fill="#ffffff22" />
        <circle cx="118" cy="97" r="13" fill="#ffffff22" />
        <path d="M95 96q5-4 10 0" />
        <path d="M69 94l-11-4M131 94l11-4" />
      </g>
      <path d={eyes === "up" ? "M73 75q9-6 17-1M110 76q8-6 17 0" : "M73 78q9-5 17 0M110 78q8-5 17 0"} fill="none" stroke={GIRL.hair} strokeWidth="3" strokeLinecap="round" />
      <path d="M100 104q-3 6 1 8" fill="none" stroke={GIRL.skinShade} strokeWidth="2.5" strokeLinecap="round" />
      {smile === "big"
        ? <path d="M89 117q11 12 22 0z" fill="#a65a5a" />
        : <path d={smile === "soft" ? "M93 121q7 5 14 0" : eyes === "up" ? "M94 121q6 2 12-1" : "M91 119q9 8 18 0"} fill="none" stroke="#a65a5a" strokeWidth="3" strokeLinecap="round" />}
    </g>
  );
}

function Book({ open, reading, reduced }: { open: boolean; reading: boolean; reduced: boolean }) {
  return (
    <g>
      <rect x="100" y="178" width="38" height="44" rx="3" fill={GIRL.book} />
      <motion.rect x="101" y="181" width="34" height="38" rx="1.5" fill={GIRL.page}
        initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: open ? 1 : 0 }} transition={{ duration: .3, delay: open && !reduced ? .35 : 0 }} />
      <g stroke="#d8cfc0" strokeWidth="1.5" opacity={open ? 1 : 0}><path d="M106 190h24M106 196h24M106 202h20M106 208h24" /></g>
      <motion.g
        style={{ transformOrigin: "100px 200px", transformBox: "view-box" }}
        initial={{ scaleX: reduced ? 1 : 0 }} animate={{ scaleX: open ? 1 : 0 }}
        transition={{ duration: reduced ? 0 : .6, ease: "easeInOut" }}
      >
        <rect x="62" y="178" width="38" height="44" rx="3" fill={GIRL.book} />
        <rect x="65" y="181" width="34" height="38" rx="1.5" fill={GIRL.page} />
        <g stroke="#d8cfc0" strokeWidth="1.5"><path d="M70 190h24M70 196h24M70 202h24M70 208h16" /></g>
      </motion.g>
      {reading && open && !reduced && (
        <motion.rect x="101" y="181" width="34" height="38" rx="1.5" fill="#f4ecdf"
          style={{ transformOrigin: "100px 200px", transformBox: "view-box" }}
          animate={{ scaleX: [1, 1, -1, -1], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 7, times: [0, .86, .95, 1], repeat: Infinity, ease: "easeInOut" }} />
      )}
      <path d="M100 178v44" stroke="#3a5546" strokeWidth="2" />
    </g>
  );
}
