import type { ReactNode } from "react";

// One illustration per learning area, all in the same system: a single ink
// line weight with rounded joins, plus a few soft fills from a small muted
// palette. Each picture shows the actual activity. Decorative only.

const INK = "#2d2b27";
const PAPER = "#fffdf9";
const WELL = "#f4efe7"; // matches .explore-tile-well, used to "cut" shapes
const SAGE = "#cfe0d3";
const PEACH = "#f6d2bb";
const BLUE = "#cddbe6";
const MUSTARD = "#f3dfa8";
const ROSE = "#efcccc";
const LILAC = "#ddd4ec";

export function AreaArt({ id, className }: { id: string; className?: string }) {
  return (
    <svg viewBox="0 0 120 90" className={className} aria-hidden="true"
      fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {ART[id] ?? ART.coding}
    </svg>
  );
}

const ART: Record<string, ReactNode> = {
  // code editor window
  coding: <g>
    <rect x="22" y="16" width="76" height="56" rx="5" fill={PAPER} />
    <path d="M22 27h76" />
    <circle cx="29" cy="21.5" r="1.4" fill={INK} /><circle cx="35" cy="21.5" r="1.4" fill={INK} /><circle cx="41" cy="21.5" r="1.4" fill={INK} />
    <path d="M40 42l-7 6 7 6M80 42l7 6-7 6M64 38l-8 20" />
    <rect x="70" y="33" width="20" height="5" rx="2.5" fill={SAGE} stroke="none" />
    <rect x="30" y="63" width="26" height="4" rx="2" fill={BLUE} stroke="none" />
  </g>,

  // phone wireframe + cursor
  ui: <g>
    <rect x="42" y="10" width="36" height="70" rx="7" fill={PAPER} />
    <path d="M55 15h10" />
    <rect x="48" y="22" width="24" height="16" rx="3" fill={BLUE} />
    <path d="M48 45h24M48 51h16" />
    <rect x="48" y="60" width="24" height="9" rx="4.5" fill={PEACH} />
    <path d="M80 54v18l5-5 4 9 4-2-4-9h7z" fill={PAPER} />
  </g>,

  // pen tool curve with anchor handles
  graphic: <g>
    <circle cx="70" cy="56" r="20" fill={LILAC} stroke="none" />
    <path d="M18 70C30 30 74 22 102 38" />
    <path d="M18 70 30 34M102 38 84 20" strokeDasharray="2 4" />
    <rect x="15" y="67" width="6" height="6" fill={PAPER} />
    <rect x="99" y="35" width="6" height="6" fill={PAPER} />
    <circle cx="30" cy="34" r="3" fill={INK} /><circle cx="84" cy="20" r="3" fill={INK} />
    <path d="M60 62l6-16 10 10z" fill={PAPER} /><path d="M66 46l-4-8" />
  </g>,

  // camera
  photography: <g>
    <rect x="22" y="28" width="76" height="46" rx="7" fill={PAPER} />
    <path d="M42 28l5-9h26l5 9" fill={PAPER} />
    <circle cx="60" cy="51" r="16" fill={MUSTARD} />
    <circle cx="60" cy="51" r="8" fill={PAPER} />
    <rect x="84" y="34" width="8" height="5" rx="1.5" fill={INK} stroke="none" />
    <path d="M28 40h8" />
  </g>,

  // editing timeline under a preview
  video: <g>
    <rect x="22" y="12" width="76" height="40" rx="4" fill={PAPER} />
    <path d="M54 24v16l13-8z" fill={PEACH} />
    <rect x="22" y="58" width="76" height="18" rx="3" fill={PAPER} />
    <rect x="25" y="61" width="30" height="12" rx="2" fill={BLUE} stroke="none" />
    <rect x="58" y="61" width="18" height="12" rx="2" fill={PEACH} stroke="none" />
    <rect x="79" y="61" width="16" height="12" rx="2" fill={SAGE} stroke="none" />
    <path d="M64 54v26" /><path d="M61 54h6l-3 4z" fill={INK} />
  </g>,

  // piano keys + notes
  music: <g>
    <rect x="16" y="40" width="88" height="36" rx="3" fill={PAPER} />
    <path d="M27 40v36M38 40v36M49 40v36M60 40v36M71 40v36M82 40v36M93 40v36" />
    {[24, 35, 57, 68, 79].map(x => <rect key={x} x={x} y="40" width="6" height="21" rx="1" fill={INK} stroke="none" />)}
    <path d="M78 12v18" /><path d="M78 12l12 4" />
    <ellipse cx="74" cy="31" rx="5" ry="3.6" fill={MUSTARD} />
    <path d="M38 18v12" /><ellipse cx="34.5" cy="31" rx="4.5" ry="3.2" fill={ROSE} />
  </g>,

  // easel with a little landscape
  drawing: <g>
    <path d="M60 14v8M44 62l-8 22M76 62l8 22M60 62v18" />
    <rect x="32" y="22" width="56" height="40" rx="2" fill={PAPER} />
    <circle cx="74" cy="34" r="6" fill={MUSTARD} />
    <path d="M32 56l16-14 10 8 10-6 20 14v4H32z" fill={SAGE} />
    <path d="M28 62h64" />
  </g>,

  // notebook + fountain pen
  writing: <g>
    <rect x="26" y="14" width="50" height="64" rx="3" fill={PAPER} />
    <path d="M34 14v64" />
    <path d="M42 30h26M42 38h26M42 46h20M42 54h24M42 62h14" />
    <path d="M96 18l8 8-30 30-11 3 3-11z" fill={BLUE} />
    <path d="M90 24l8 8" /><path d="M66 48l6 6" />
  </g>,

  // two speech bubbles in two scripts
  languages: <g>
    <path d="M18 12h48a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H36l-10 9v-9h-8a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z" fill={SAGE} />
    <text x="42" y="33" textAnchor="middle" fontFamily="Georgia, serif" fontSize="14" fill={INK} stroke="none">Hola</text>
    <path d="M54 38h48a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6h-6v9l-10-9H54a6 6 0 0 1-6-6V44a6 6 0 0 1 6-6z" fill={PEACH} />
    <text x="78" y="59" textAnchor="middle" fontFamily="sans-serif" fontSize="13" fill={INK} stroke="none">नमस्ते</text>
  </g>,

  // frying pan with an egg, steam
  cooking: <g>
    <path d="M40 16c-4 4 4 7 0 11M52 12c-4 4 4 7 0 11M64 16c-4 4 4 7 0 11" />
    <circle cx="52" cy="54" r="24" fill={PAPER} />
    <circle cx="52" cy="54" r="18" />
    <path d="M42 52c-2-8 8-12 14-8 8-2 12 6 8 12 2 6-8 10-14 6-6 2-10-4-8-10z" fill="#ffffff" />
    <circle cx="53" cy="53" r="5" fill={MUSTARD} />
    <rect x="76" y="50" width="30" height="8" rx="4" fill={INK} stroke="none" />
  </g>,

  // scored loaf on a board + rolling pin
  baking: <g>
    <path d="M30 22c-3 3 3 5 0 8M42 18c-3 3 3 5 0 8M54 22c-3 3 3 5 0 8" />
    <path d="M18 62c0-18 14-28 32-28s32 10 32 28z" fill={PEACH} />
    <path d="M34 46l6 8M46 42l6 8M58 46l6 8" />
    <rect x="12" y="62" width="76" height="6" rx="2" fill={WELL} />
    <rect x="44" y="72" width="44" height="10" rx="5" fill={PAPER} />
    <path d="M44 77H32M88 77h12" strokeWidth="4" />
  </g>,

  // dumbbell + stopwatch
  fitness: <g>
    <rect x="16" y="34" width="10" height="34" rx="3" fill={BLUE} />
    <rect x="26" y="39" width="8" height="24" rx="2" fill={BLUE} />
    <path d="M34 51h28" strokeWidth="4" />
    <rect x="62" y="39" width="8" height="24" rx="2" fill={BLUE} />
    <rect x="70" y="34" width="10" height="34" rx="3" fill={BLUE} />
    <circle cx="96" cy="58" r="13" fill={PAPER} />
    <path d="M96 58v-7M96 58l5 3M93 41h6M96 41v4" />
    <path d="M96 45a13 13 0 0 1 13 13h-13z" fill={MUSTARD} stroke="none" opacity=".9" />
    <circle cx="96" cy="58" r="13" />
  </g>,

  // seated meditation on a mat
  yoga: <g>
    <circle cx="60" cy="18" r="7" fill={PAPER} />
    <path d="M50 28h20l4 26H46z" fill={SAGE} />
    <path d="M50 30c-6 8-10 16-12 26M70 30c6 8 10 16 12 26" />
    <path d="M28 60c10-9 54-9 64 0-10 8-54 8-64 0z" fill={LILAC} />
    <circle cx="38" cy="57" r="3" fill={PAPER} /><circle cx="82" cy="57" r="3" fill={PAPER} />
    <rect x="16" y="70" width="88" height="7" rx="3.5" fill={PEACH} />
  </g>,

  // dance-step diagram: footprints with the path between them
  dance: <g>
    <path d="M34 66C40 40 70 62 76 36S98 18 100 16" strokeDasharray="2 5" />
    <path d="M96 12l5 3-2 6" />
    {[[28, 66, -10, ROSE], [50, 50, 14, BLUE], [72, 58, -6, ROSE], [86, 30, 20, BLUE]].map(([x, y, r, f]) => (
      <g key={`${x}`} transform={`rotate(${r} ${x} ${y})`}>
        <ellipse cx={x as number} cy={(y as number) + 3} rx="5.5" ry="9" fill={f as string} />
        <circle cx={(x as number) - 4} cy={(y as number) - 9} r="1.8" fill={INK} stroke="none" />
        <circle cx={x as number} cy={(y as number) - 10.5} r="1.8" fill={INK} stroke="none" />
        <circle cx={(x as number) + 4} cy={(y as number) - 9} r="1.8" fill={INK} stroke="none" />
      </g>
    ))}
    <text x="20" y="84" fontFamily="sans-serif" fontSize="9" fill={INK} stroke="none">1</text>
    <text x="96" y="46" fontFamily="sans-serif" fontSize="9" fill={INK} stroke="none">4</text>
  </g>,

  // seedling in a pot + watering can
  gardening: <g>
    <path d="M44 50V28" />
    <path d="M44 38c-12 0-18-7-18-16 12 0 18 7 18 16z" fill={SAGE} />
    <path d="M44 32c10 0 16-6 16-14-10 0-16 6-16 14z" fill={SAGE} />
    <path d="M24 50h40v8H24z" fill={PEACH} />
    <path d="M28 58h32l-4 22H32z" fill={PEACH} />
    <rect x="82" y="34" width="24" height="22" rx="3" fill={BLUE} />
    <path d="M106 38c8 0 8 14 0 14" />
    <path d="M82 42 66 30l-3 4" />
    <path d="M60 36v4M56 40v4M62 44v4" strokeDasharray="0" />
  </g>,

  // wallet with a card + coin stack
  money: <g>
    <rect x="30" y="18" width="40" height="24" rx="3" fill={BLUE} transform="rotate(-10 50 30)" />
    <rect x="18" y="32" width="64" height="42" rx="6" fill={SAGE} />
    <path d="M82 46H66a7 7 0 0 0 0 14h16z" fill={PAPER} />
    <circle cx="68" cy="53" r="2" fill={INK} />
    <ellipse cx="100" cy="74" rx="10" ry="4" fill={MUSTARD} />
    <path d="M90 74v-6M110 74v-6" />
    <ellipse cx="100" cy="68" rx="10" ry="4" fill={MUSTARD} />
    <path d="M90 68v-6M110 68v-6" />
    <ellipse cx="100" cy="62" rx="10" ry="4" fill={MUSTARD} />
  </g>,

  // someone at a podium, speaking into a mic
  speaking: <g>
    <circle cx="56" cy="20" r="8" fill={PAPER} />
    <path d="M40 46c0-11 7-16 16-16s16 5 16 16" fill={BLUE} />
    <path d="M34 44h52v7H34z" fill={PAPER} />
    <path d="M38 51h44l-4 28H42z" fill={PEACH} />
    <path d="M50 64h20" />
    <path d="M72 44l4-12" /><rect x="73" y="24" width="7" height="10" rx="3.5" fill={INK} stroke="none" />
    <path d="M90 16c4 4 4 10 0 14M97 11c7 7 7 18 0 25" />
  </g>,

  // spreadsheet with a chart on top
  data: <g>
    <rect x="16" y="12" width="64" height="58" rx="3" fill={PAPER} />
    <rect x="16" y="12" width="64" height="12" rx="3" fill={SAGE} />
    <path d="M16 36h64M16 48h64M16 60h64M36 12v58M58 12v58" />
    <rect x="58" y="40" width="46" height="38" rx="4" fill={PAPER} />
    <rect x="66" y="60" width="7" height="12" fill={BLUE} />
    <rect x="77" y="52" width="7" height="20" fill={MUSTARD} />
    <rect x="88" y="46" width="7" height="26" fill={BLUE} />
  </g>,

  // yarn ball + knitting needles
  crafts: <g>
    <path d="M74 14l20 62M98 16 80 74" />
    <circle cx="74" cy="14" r="3" fill={MUSTARD} /><circle cx="98" cy="16" r="3" fill={SAGE} />
    <circle cx="48" cy="50" r="24" fill={ROSE} />
    <path d="M28 40c12 4 28 2 40-8M26 52c14 4 32 2 44-8M32 66c12 2 26-2 36-12M42 28c-6 14-4 32 6 44" />
    <path d="M70 62c8 8 18 12 34 8" />
  </g>,

  // wrench + screwdriver crossed
  fixing: <g>
    <g transform="rotate(35 60 45)">
      <rect x="22" y="40" width="22" height="10" rx="4" fill={MUSTARD} />
      <path d="M44 45h40" strokeWidth="3" />
      <path d="M84 42h6v6h-6z" fill={INK} />
    </g>
    <g transform="rotate(-35 60 45)">
      <rect x="28" y="41" width="50" height="8" rx="4" fill={BLUE} />
      <circle cx="86" cy="45" r="11" fill={BLUE} />
      <path d="M88 39h12v12H88z" fill={WELL} stroke="none" />
      <path d="M88 39.5h6M88 50.5h6" />
    </g>
  </g>,
};
