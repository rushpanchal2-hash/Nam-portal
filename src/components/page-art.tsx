/**
 * Page hero illustrations in the Arman visual language: red emblem geometry, horizontal speed
 * lines, warm paper neutrals. Decorative only (aria-hidden). Designed for the light page hero.
 */

const RED = "#C80000";
const RED_DARK = "#A30000";
const RED_LIGHT = "#FFE3DF";
const INK = "#2B1714";
const PAPER = "#FFFFFF";
const LINE = "#E7DFD9";
const GOLD = "#FFC24B";
const GOLD_LIGHT = "#FFE7A8";
const SKY = "#0EA5E9";
const GREEN = "#059669";

type ArtProps = { className?: string };

function SpeedLines({ x, y, widths, gap = 12, color = RED, opacity = 0.22 }: { x: number; y: number; widths: number[]; gap?: number; color?: string; opacity?: number }) {
  const maxW = Math.max(...widths);
  return (
    <g opacity={opacity}>
      {widths.map((w, i) => (
        <rect key={i} x={x + (maxW - w)} y={y + i * gap} width={w} height={4} rx={2} fill={color} />
      ))}
    </g>
  );
}

function Sheet({ x, y, w, h, r = 12, rotate = 0 }: { x: number; y: number; w: number; h: number; r?: number; rotate?: number }) {
  return (
    <g transform={rotate ? `rotate(${rotate} ${x + w / 2} ${y + h / 2})` : undefined}>
      <rect x={x} y={y + 4} width={w} height={h} rx={r} fill={INK} opacity="0.08" />
      <rect x={x} y={y} width={w} height={h} rx={r} fill={PAPER} stroke={LINE} />
    </g>
  );
}

function Float({ children }: { children: React.ReactNode }) {
  return (
    <g className="animate-float" style={{ transformBox: "fill-box" }}>
      {children}
    </g>
  );
}

function Svg({ className, children }: ArtProps & { children: React.ReactNode }) {
  return (
    <svg viewBox="0 0 240 150" className={className} aria-hidden fill="none">
      {children}
    </svg>
  );
}

/** Petty cash: wallet with notes and a coin. */
export function PettyCashArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={52} widths={[54, 36, 64, 30]} />
      <g transform="rotate(-8 150 50)">
        <rect x="104" y="24" width="96" height="46" rx="8" fill="#A7F3D0" />
        <circle cx="152" cy="47" r="11" fill="#6EE7B7" />
      </g>
      <g transform="rotate(4 150 60)">
        <rect x="100" y="34" width="96" height="46" rx="8" fill="#D1FAE5" />
        <circle cx="148" cy="57" r="11" fill="#A7F3D0" />
      </g>
      <rect x="84" y="58" width="128" height="78" rx="16" fill={RED} />
      <rect x="84" y="58" width="128" height="20" rx="10" fill={RED_DARK} />
      <rect x="164" y="84" width="54" height="30" rx="10" fill={RED_DARK} />
      <circle cx="182" cy="99" r="6" fill={GOLD} />
      <Float>
        <circle cx="66" cy="110" r="20" fill={GOLD} />
        <circle cx="66" cy="110" r="14" fill={GOLD_LIGHT} />
        <text x="66" y="117" textAnchor="middle" fontSize="18" fontWeight="800" fill="#B45309" fontFamily="var(--font-display)">
          ₹
        </text>
      </Float>
    </Svg>
  );
}

/** Rent: branch shopfront with a key. */
export function RentArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={70} widths={[50, 34, 60, 28]} />
      <rect x="86" y="40" width="118" height="100" rx="8" fill={PAPER} stroke={LINE} />
      <path d="M80 44 h130 l-10 -24 h-110 z" fill={RED} />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={`M${86 + i * 24} 44 v10 a12 12 0 0 0 24 0 v-10`} fill={i % 2 ? PAPER : RED_LIGHT} stroke={LINE} />
      ))}
      <rect x="100" y="76" width="34" height="64" rx="4" fill={INK} opacity="0.85" />
      <circle cx="127" cy="110" r="2.5" fill={GOLD} />
      <rect x="144" y="76" width="46" height="34" rx="4" fill="#E0F2FE" stroke={LINE} />
      <path d="M150 104 l12 -12 M164 104 l12 -12" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <Float>
        <g transform="rotate(-18 52 96)">
          <circle cx="40" cy="96" r="14" stroke={GOLD} strokeWidth="7" />
          <rect x="52" y="92" width="34" height="8" rx="4" fill={GOLD} />
          <rect x="74" y="98" width="6" height="10" rx="2" fill={GOLD} />
        </g>
      </Float>
    </Svg>
  );
}

/** History: stacked claim cards with a clock. */
export function HistoryArt({ className }: ArtProps) {
  const rows = [
    { y: 22, x: 86, w: 110, rot: -4, c: GREEN },
    { y: 58, x: 80, w: 120, rot: 0, c: SKY },
    { y: 94, x: 86, w: 110, rot: 3, c: RED },
  ];
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={44} widths={[50, 30, 58, 36]} />
      {rows.map((r) => (
        <g key={r.y}>
          <Sheet x={r.x} y={r.y} w={r.w} h={34} rotate={r.rot} />
          <g transform={r.rot ? `rotate(${r.rot} ${r.x + r.w / 2} ${r.y + 17})` : undefined}>
            <circle cx={r.x + 16} cy={r.y + 17} r="7" fill={r.c} />
            <rect x={r.x + 30} y={r.y + 11} width="46" height="5" rx="2.5" fill={INK} opacity="0.75" />
            <rect x={r.x + 30} y={r.y + 21} width="30" height="4" rx="2" fill={LINE} />
          </g>
        </g>
      ))}
      <Float>
        <circle cx="204" cy="40" r="22" fill={RED} />
        <circle cx="204" cy="40" r="16" fill={PAPER} />
        <path d="M204 31 v10 l7 5" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      </Float>
    </Svg>
  );
}

/** Resubmit: calendar month with a circular arrow. */
export function ResubmitArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={60} widths={[48, 30, 60, 26]} />
      <Sheet x={80} y={28} w={104} h={104} r={16} />
      <rect x="80" y="28" width="104" height="30" rx="16" fill={RED} />
      <rect x="80" y="44" width="104" height="14" fill={RED} />
      <rect x="102" y="18" width="7" height="20" rx="3.5" fill={INK} />
      <rect x="155" y="18" width="7" height="20" rx="3.5" fill={INK} />
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={92 + c * 21} y={68 + r * 19} width="13" height="11" rx="3" fill={r === 1 && c === 2 ? RED : RED_LIGHT} />),
      )}
      <Float>
        <circle cx="196" cy="112" r="24" fill={PAPER} stroke={LINE} />
        <path d="M185 112 a11 11 0 1 1 4 8.5" stroke={GREEN} strokeWidth="4.5" strokeLinecap="round" />
        <path d="M183 104 l2 9 l8 -4" stroke={GREEN} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </Float>
    </Svg>
  );
}

/** Reports: spreadsheet with a rising bar chart. */
export function ReportArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={50} widths={[52, 34, 62, 30]} />
      <Sheet x={70} y={24} w={128} h={108} r={14} />
      <rect x="70" y="24" width="128" height="22" rx="14" fill="#047857" />
      <rect x="70" y="36" width="128" height="10" fill="#047857" />
      {[0, 1, 2, 3].map((r) => (
        <g key={r}>
          <rect x="82" y={56 + r * 18} width="34" height="8" rx="3" fill={LINE} />
          <rect x="124" y={56 + r * 18} width="40" height="8" rx="3" fill={r % 2 ? LINE : "#D1FAE5"} />
        </g>
      ))}
      <Float>
        <rect x="172" y="70" width="58" height="62" rx="12" fill={RED} />
        <rect x="183" y="104" width="8" height="18" rx="2" fill="#fff" opacity="0.6" />
        <rect x="197" y="94" width="8" height="28" rx="2" fill="#fff" opacity="0.8" />
        <rect x="211" y="82" width="8" height="40" rx="2" fill="#fff" />
      </Float>
    </Svg>
  );
}

function Person({ cx, cy, s, body, head }: { cx: number; cy: number; s: number; body: string; head: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={34 * s} fill={PAPER} stroke={LINE} />
      <circle cx={cx} cy={cy - 8 * s} r={11 * s} fill={head} />
      <path d={`M${cx - 20 * s} ${cy + 22 * s} a${20 * s} ${17 * s} 0 0 1 ${40 * s} 0`} fill={body} />
    </g>
  );
}

/** Users: three team avatars with a role badge. */
export function TeamArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={56} widths={[46, 30, 56, 24]} />
      <Person cx={96} cy={86} s={0.8} body={SKY} head="#FCD9B8" />
      <Person cx={196} cy={86} s={0.8} body={GREEN} head="#E8B48F" />
      <Person cx={146} cy={74} s={1.05} body={RED} head="#F2C29B" />
      <Float>
        <rect x="160" y="108" width="54" height="22" rx="11" fill={INK} />
        <path d="M172 119 l4 4 l8 -8" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="188" y="116" width="18" height="5" rx="2.5" fill="#fff" opacity="0.7" />
      </Float>
    </Svg>
  );
}

/** Mapping: branches linked to an area manager node. */
export function MappingArt({ className }: ArtProps) {
  const nodes = [
    { x: 70, y: 34, c: SKY },
    { x: 62, y: 80, c: GREEN },
    { x: 76, y: 124, c: GOLD },
  ];
  return (
    <Svg className={className}>
      {nodes.map((n) => (
        <path key={n.y} d={`M${n.x + 22} ${n.y} C 130 ${n.y}, 130 78, 162 78`} stroke={RED} strokeWidth="2.5" strokeDasharray="5 6" opacity="0.55" />
      ))}
      {nodes.map((n) => (
        <g key={`n${n.y}`}>
          <rect x={n.x - 22} y={n.y - 15} width="44" height="30" rx="9" fill={PAPER} stroke={LINE} />
          <rect x={n.x - 13} y={n.y - 3} width="26" height="5" rx="2.5" fill={n.c} />
        </g>
      ))}
      <Float>
        <circle cx="190" cy="78" r="30" fill={RED} />
        <circle cx="190" cy="70" r="9" fill="#fff" />
        <path d="M174 94 a16 13 0 0 1 32 0" fill="#fff" />
      </Float>
    </Svg>
  );
}

/** Audit: shield with a checked list. */
export function AuditArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={54} widths={[50, 30, 58, 34]} />
      <Sheet x={70} y={26} w={100} h={110} r={14} />
      {[0, 1, 2, 3].map((r) => (
        <g key={r}>
          <circle cx="88" cy={50 + r * 22} r="6" fill={r < 3 ? GREEN : LINE} />
          <rect x="100" y={47 + r * 22} width={r % 2 ? 44 : 56} height="6" rx="3" fill={r < 3 ? INK : LINE} opacity={r < 3 ? 0.7 : 1} />
        </g>
      ))}
      <Float>
        <path d="M190 40 l32 12 v24 c0 22 -14 36 -32 44 c-18 -8 -32 -22 -32 -44 v-24 z" fill={RED} />
        <path d="M176 80 l10 10 l20 -22" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      </Float>
    </Svg>
  );
}

/** Password: padlock with a masked password chip. */
export function KeyArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={56} widths={[48, 30, 56, 26]} />
      <path d="M110 66 v-14 a28 28 0 0 1 56 0 v14" stroke={INK} strokeWidth="10" />
      <rect x="92" y="62" width="92" height="72" rx="16" fill={RED} />
      <circle cx="138" cy="94" r="10" fill="#fff" />
      <rect x="134" y="98" width="8" height="18" rx="4" fill="#fff" />
      <Float>
        <rect x="178" y="28" width="52" height="20" rx="10" fill={PAPER} stroke={LINE} />
        {[0, 1, 2, 3].map((i) => (
          <circle key={i} cx={190 + i * 9} cy={38} r="2.8" fill={INK} />
        ))}
      </Float>
    </Svg>
  );
}

/** Claim detail: document with a round approval seal. */
export function ClaimDocArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={50} widths={[54, 34, 62, 30]} />
      <Sheet x={86} y={18} w={100} h={124} r={12} rotate={-3} />
      <g transform="rotate(-3 136 80)">
        <rect x="100" y="36" width="44" height="7" rx="3.5" fill={INK} opacity="0.8" />
        {[0, 1, 2, 3, 4].map((r) => (
          <rect key={r} x="100" y={54 + r * 12} width={r % 2 ? 56 : 70} height="5" rx="2.5" fill={LINE} />
        ))}
        <rect x="100" y="120" width="30" height="7" rx="3.5" fill={RED} />
      </g>
      <Float>
        <circle cx="192" cy="106" r="26" fill={PAPER} stroke={RED} strokeWidth="3" strokeDasharray="4 4" />
        <circle cx="192" cy="106" r="18" fill={RED} />
        <path d="M183 106 l6 6 l12 -13" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </Float>
    </Svg>
  );
}

/** Rent agreement: a signed, stamped paper with its expiry month on a small calendar. */
export function AgreementArt({ className }: ArtProps) {
  return (
    <Svg className={className}>
      <SpeedLines x={6} y={48} widths={[52, 34, 60, 28]} />
      <Sheet x={78} y={14} w={96} h={128} r={10} rotate={-4} />
      <g transform="rotate(-4 126 78)">
        <rect x="92" y="28" width="68" height="20" rx="4" fill={RED_LIGHT} />
        <rect x="98" y="35" width="40" height="6" rx="3" fill={RED} />
        {[0, 1, 2, 3].map((r) => (
          <rect key={r} x="92" y={58 + r * 11} width={r === 3 ? 44 : 68} height="5" rx="2.5" fill={LINE} />
        ))}
        <path d="M92 122 c6 -14 10 -14 10 -2 c2 6 8 -12 12 -6 c3 5 6 2 12 -2" stroke={INK} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="148" cy="116" r="11" stroke={RED} strokeWidth="2.5" opacity="0.7" />
        <circle cx="148" cy="116" r="6" stroke={RED} strokeWidth="1.5" opacity="0.7" />
      </g>
      <Float>
        <rect x="172" y="62" width="58" height="56" rx="9" fill={PAPER} stroke={LINE} />
        <path d="M172 71 a9 9 0 0 1 9 -9 h40 a9 9 0 0 1 9 9 v7 h-58 z" fill={RED} />
        <rect x="184" y="56" width="5" height="12" rx="2.5" fill={INK} />
        <rect x="213" y="56" width="5" height="12" rx="2.5" fill={INK} />
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <rect key={i} x={181 + (i % 3) * 15} y={87 + Math.floor(i / 3) * 14} width="9" height="8" rx="2" fill={i === 4 ? GOLD : LINE} />
        ))}
      </Float>
    </Svg>
  );
}
