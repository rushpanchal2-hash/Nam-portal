// Shared formatting helpers (client + server). All dates shown in India time.

const TZ = "Asia/Kolkata";

export function monthKeyOf(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")!.value;
  const m = parts.find((p) => p.type === "month")!.value;
  return `${y}-${m}`;
}

/** Today in India as "YYYY-MM-DD". */
export function todayKey(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** An agreement period: 11 is "11 months", 36 is "3 years". */
export function formatPeriodMonths(n: number): string {
  if (n % 12) return `${n} ${n === 1 ? "month" : "months"}`;
  return `${n / 12} ${n === 12 ? "year" : "years"}`;
}

export function formatMonthKey(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" })
    .format(date)
    .replaceAll("/", "-");
}

export function formatDateTime(d: Date | string | null | undefined): string {
  if (!d) return "-";
  const date = typeof d === "string" ? new Date(d) : d;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2 });
export function formatINR(v: number | string | null | undefined): string {
  const n = typeof v === "string" ? Number(v) : (v ?? 0);
  return inr.format(Number.isFinite(n) ? n : 0);
}

export function maskAccount(last4: string): string {
  return `•••• ${last4}`;
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function below100(n: number) {
  return n < 20 ? ONES[n]! : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`;
}
function below1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? below100(r) : ""].filter(Boolean).join(" ");
}

/** Indian numbering: "Rupees Six Hundred Twenty Five and Fifty Paise Only". */
export function amountInWords(v: number | string): string {
  const n = Math.round(Number(v) * 100);
  if (!Number.isFinite(n) || n < 0) return "";
  let rupees = Math.floor(n / 100);
  const paise = n % 100;
  const parts: string[] = [];
  const crore = Math.floor(rupees / 1_00_00_000);
  rupees %= 1_00_00_000;
  const lakh = Math.floor(rupees / 1_00_000);
  rupees %= 1_00_000;
  const thousand = Math.floor(rupees / 1000);
  rupees %= 1000;
  if (crore) parts.push(`${below1000(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (rupees) parts.push(below1000(rupees));
  const words = parts.join(" ") || "Zero";
  return `Rupees ${words}${paise ? ` and ${below100(paise)} Paise` : ""} Only`;
}

/** Compact rupees for chart axes and tiles: ₹950, ₹12.5K, ₹3.2L, ₹1.4Cr (Indian units). */
export function formatINRCompact(v: number): string {
  const n = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  const fmt = (x: number) => (x >= 100 ? Math.round(x).toString() : x.toFixed(x % 1 === 0 ? 0 : 1));
  if (n >= 1e7) return `${sign}₹${fmt(n / 1e7)}Cr`;
  if (n >= 1e5) return `${sign}₹${fmt(n / 1e5)}L`;
  if (n >= 1e3) return `${sign}₹${fmt(n / 1e3)}K`;
  return `${sign}₹${Math.round(n)}`;
}

/** The last `count` month keys ending with the current one, oldest first. */
export function recentMonthKeys(count: number, now = new Date()): string[] {
  const [y, m] = monthKeyOf(now).split("-").map(Number) as [number, number];
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (count - 1 - i), 15));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/** Short month label for chart axes: "Dec" or "Dec 26" when the year changes. */
export function shortMonth(key: string, withYear = false): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  const name = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1] ?? key;
  return withYear ? `${name} ${String(y).slice(-2)}` : name;
}
