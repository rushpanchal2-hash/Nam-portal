/**
 * Custom SVG illustrations in the Arman visual language:
 * red (#C80000) emblem geometry, horizontal speed lines, warm paper neutrals.
 * Decorative only (aria-hidden).
 */

const RED = "#C80000";
const RED_LIGHT = "#FFE3DF";
const INK = "#2B1714";
const PAPER = "#FFFFFF";
const LINE = "#E7DFD9";

function SpeedLines({ x, y, widths, gap = 9, color = RED, opacity = 1 }: { x: number; y: number; widths: number[]; gap?: number; color?: string; opacity?: number }) {
  const maxW = Math.max(...widths);
  return (
    <g opacity={opacity}>
      {widths.map((w, i) => (
        <rect key={i} x={x + (maxW - w)} y={y + i * gap} width={w} height={4} rx={2} fill={color} />
      ))}
    </g>
  );
}

/** Branch → Area Manager → Head Office: a claim moving through the approval chain. */
export function ApprovalFlowArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 300" className={className} aria-hidden fill="none">
      <defs>
        <linearGradient id="af-card" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#FFF6F4" />
        </linearGradient>
        <filter id="af-shadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="#5C0A07" floodOpacity="0.35" />
        </filter>
      </defs>

      {/* connector path */}
      <path d="M70 230 C 140 230, 150 150, 220 150 S 300 70, 370 70" stroke="#fff" strokeOpacity="0.35" strokeWidth="2" strokeDasharray="6 8" />

      {/* nodes */}
      {[
        { cx: 70, cy: 230, label: "Branch" },
        { cx: 220, cy: 150, label: "Area Manager" },
        { cx: 370, cy: 70, label: "Head Office" },
      ].map((n, i) => (
        <g key={n.label}>
          <circle cx={n.cx} cy={n.cy} r="22" fill="#fff" fillOpacity={i === 2 ? 1 : 0.14} stroke="#fff" strokeOpacity="0.5" />
          {i === 2 ? (
            <path d={`M${n.cx - 8} ${n.cy} l6 6 l11 -12`} stroke={RED} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          ) : (
            <circle cx={n.cx} cy={n.cy} r="6" fill="#fff" />
          )}
          <text x={n.cx} y={n.cy + 42} textAnchor="middle" fontSize="12" fontWeight="600" fill="#fff" fillOpacity="0.85" fontFamily="var(--font-body)">
            {n.label}
          </text>
        </g>
      ))}

      {/* floating claim card */}
      <g filter="url(#af-shadow)" className="animate-float" style={{ transformBox: "fill-box" }}>
        <rect x="120" y="40" width="150" height="104" rx="14" fill="url(#af-card)" />
        <rect x="136" y="58" width="56" height="8" rx="4" fill={INK} fillOpacity="0.85" />
        <rect x="136" y="74" width="90" height="6" rx="3" fill={LINE} />
        <rect x="136" y="86" width="74" height="6" rx="3" fill={LINE} />
        <rect x="136" y="110" width="60" height="18" rx="9" fill={RED_LIGHT} />
        <text x="166" y="123" textAnchor="middle" fontSize="10" fontWeight="700" fill={RED} fontFamily="var(--font-body)">
          ₹ 4,820
        </text>
        <g transform="translate(224 102)">
          <circle r="16" fill={RED} />
          <path d="M0 -12 L11 7 L-11 7 Z" fill="#fff" />
          <circle cy="2.5" r="4.6" fill={RED} />
        </g>
      </g>
      <SpeedLines x={40} y={78} widths={[70, 50, 80, 40]} color="#fff" opacity={0.35} />
    </svg>
  );
}

/** Empty inbox: neat stack of claims with a red approval stamp. */
export function EmptyClaimsArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 140" className={className} aria-hidden fill="none">
      <ellipse cx="108" cy="126" rx="62" ry="7" fill={INK} opacity="0.06" />
      <SpeedLines x={14} y={52} widths={[44, 30, 52, 24]} color={RED} opacity={0.18} />
      <rect x="70" y="30" width="90" height="88" rx="10" fill={PAPER} stroke={LINE} transform="rotate(6 115 74)" />
      <rect x="62" y="24" width="90" height="90" rx="10" fill={PAPER} stroke={LINE} />
      <rect x="76" y="40" width="40" height="7" rx="3.5" fill={INK} opacity="0.75" />
      <rect x="76" y="55" width="62" height="5" rx="2.5" fill={LINE} />
      <rect x="76" y="66" width="52" height="5" rx="2.5" fill={LINE} />
      <rect x="76" y="77" width="58" height="5" rx="2.5" fill={LINE} />
      <g transform="translate(140 96) rotate(-14)">
        <circle r="20" fill="#fff" stroke={RED} strokeWidth="2.5" strokeDasharray="3 3" />
        <path d="M-8 0 l5 5 l11 -11" stroke={RED} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

/** Locked month: calendar page with a small lock. */
export function LockedMonthArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 110" className={className} aria-hidden fill="none">
      <rect x="14" y="18" width="80" height="78" rx="12" fill="#fff" stroke="#F3D9A4" strokeWidth="2" />
      <rect x="14" y="18" width="80" height="22" rx="12" fill="#F59E0B" opacity="0.9" />
      <rect x="14" y="30" width="80" height="10" fill="#F59E0B" opacity="0.9" />
      <rect x="32" y="10" width="6" height="16" rx="3" fill={INK} opacity="0.7" />
      <rect x="70" y="10" width="6" height="16" rx="3" fill={INK} opacity="0.7" />
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((c) => <rect key={`${r}${c}`} x={26 + c * 15} y={50 + r * 13} width="9" height="7" rx="2" fill="#FDE7C2" />),
      )}
      <g transform="translate(86 76)">
        <circle r="20" fill={RED} />
        <rect x="-8" y="-3" width="16" height="13" rx="3" fill="#fff" />
        <path d="M-5 -3 v-4 a5 5 0 0 1 10 0 v4" stroke="#fff" strokeWidth="2.6" fill="none" />
      </g>
    </svg>
  );
}

/** Done/approved: emblem-like circle with a tick and speed lines. */
export function SuccessArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 100" className={className} aria-hidden fill="none">
      <SpeedLines x={8} y={30} widths={[60, 42, 70, 36]} color={RED} opacity={0.25} gap={11} />
      <circle cx="110" cy="50" r="38" fill="#ECFDF5" />
      <circle cx="110" cy="50" r="28" fill="#059669" />
      <path d="M97 50 l9 9 l17 -18" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Dashboard banner art: rupee coin + receipt with speed lines. */
export function LedgerArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 260 160" className={className} aria-hidden fill="none">
      <SpeedLines x={0} y={58} widths={[90, 60, 110, 70, 50]} color="#fff" opacity={0.28} gap={12} />
      <g transform="rotate(-6 170 80)">
        <path d="M128 22 h88 v118 l-11 -7 l-11 7 l-11 -7 l-11 7 l-11 -7 l-11 7 l-11 -7 l-11 7 z" fill="#fff" />
        <rect x="142" y="40" width="48" height="7" rx="3.5" fill={INK} opacity="0.8" />
        <rect x="142" y="56" width="60" height="5" rx="2.5" fill={LINE} />
        <rect x="142" y="67" width="52" height="5" rx="2.5" fill={LINE} />
        <rect x="142" y="78" width="58" height="5" rx="2.5" fill={LINE} />
        <rect x="142" y="100" width="34" height="6" rx="3" fill={RED} />
        <rect x="182" y="100" width="20" height="6" rx="3" fill={RED} opacity="0.4" />
      </g>
      <g className="animate-float" style={{ transformBox: "fill-box" }}>
        <circle cx="120" cy="112" r="30" fill="#FFC24B" />
        <circle cx="120" cy="112" r="23" fill="#FFD77A" />
        <text x="120" y="121" textAnchor="middle" fontSize="26" fontWeight="800" fill="#B45309" fontFamily="var(--font-display)">
          ₹
        </text>
      </g>
    </svg>
  );
}
