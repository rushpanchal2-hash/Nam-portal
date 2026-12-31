import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { MODULE_LABEL, PETTY_CASH_GROUPS, SUBMISSION_STATUS_LABEL } from "@/lib/constants";
import { amountInWords, formatDateTime, formatMonthKey } from "@/lib/format";
import { isRejected } from "@/lib/review";
import type { SubmissionDetail } from "@/server/submissions";

/* A4 in points, with generous margins: reads as a report, not an invoice. */
const W = 595.28;
const H = 841.89;
const M = 46;
const CONTENT_W = W - M * 2;
const FOOTER_Y = 30;
const BOTTOM = 62;

const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const C = {
  brand: hex("#bf3a2b"),
  brandDark: hex("#80281f"),
  brandSoft: hex("#fbeae6"),
  brandLine: hex("#f5d2ca"),
  ink: hex("#2d2422"),
  muted: hex("#78716c"),
  faint: hex("#a8a29e"),
  line: hex("#e7e5e4"),
  paper: hex("#faf7f5"),
  white: rgb(1, 1, 1),
  green: hex("#047857"),
  greenSoft: hex("#ecfdf5"),
  amber: hex("#b45309"),
  amberSoft: hex("#fffbeb"),
  sky: hex("#0369a1"),
  skySoft: hex("#f0f9ff"),
};

/** Characters the embedded app fonts can draw (Latin plus ₹); filled when the fonts load. */
let drawable = new Set<number>();

/** Anything the fonts cannot draw is replaced rather than crashing the export. */
function safe(text: string | null | undefined) {
  const s = (text ?? "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...");
  let out = "";
  for (const ch of s) out += ch === "\n" || drawable.has(ch.codePointAt(0)!) ? ch : "?";
  return out;
}

const num = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (v: number | string) => num.format(Number(v) || 0);
const qty = (v: number | string) => {
  const n = Number(v) || 0;
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};

type Bill = { name: string; mimeType: string; bytes: Uint8Array | null };

type Ctx = {
  doc: PDFDocument;
  page: PDFPage;
  y: number;
  regular: PDFFont;
  bold: PDFFont;
  display: PDFFont;
  logo: PDFImage | null;
  s: SubmissionDetail;
  reportPages: PDFPage[];
};

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of safe(text).split(/\r?\n/)) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      // A single word wider than the column is cut to fit.
      let w = word;
      while (font.widthOfTextAtSize(w, size) > width && w.length > 1) {
        let cut = w.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(w.slice(0, cut), size) > width) cut--;
        out.push(w.slice(0, cut));
        w = w.slice(cut);
      }
      line = w;
    }
    out.push(line);
  }
  return out;
}

function fit(text: string, font: PDFFont, size: number, width: number) {
  let t = safe(text);
  if (font.widthOfTextAtSize(t, size) <= width) return t;
  while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > width) t = t.slice(0, -1);
  return `${t}...`;
}

function text(ctx: Ctx, t: string, x: number, y: number, size: number, opts: { bold?: boolean; display?: boolean; color?: ReturnType<typeof rgb>; align?: "left" | "right" | "center"; width?: number } = {}) {
  const font = opts.display ? ctx.display : opts.bold ? ctx.bold : ctx.regular;
  const s = opts.width ? fit(t, font, size, opts.width) : safe(t);
  const w = font.widthOfTextAtSize(s, size);
  const dx = opts.align === "right" ? -w : opts.align === "center" ? -w / 2 : 0;
  ctx.page.drawText(s, { x: x + dx, y, size, font, color: opts.color ?? C.ink });
}

/* ---------- page furniture ---------- */

function newPage(ctx: Ctx, first = false) {
  ctx.page = ctx.doc.addPage([W, H]);
  ctx.reportPages.push(ctx.page);
  const p = ctx.page;
  p.drawRectangle({ x: 0, y: H - 5, width: W, height: 5, color: C.brand });
  if (first) {
    if (ctx.logo) {
      const h = 30;
      const w = (ctx.logo.width / ctx.logo.height) * h;
      p.drawImage(ctx.logo, { x: M, y: H - 34 - h, width: w, height: h });
    } else text(ctx, "Arman Financial Services Ltd.", M, H - 52, 14, { bold: true });
    text(ctx, "Arman Financial Services Ltd.", W - M, H - 42, 9, { bold: true, align: "right" });
    text(ctx, "Branch Expense Portal", W - M, H - 54, 8, { color: C.muted, align: "right" });
    text(ctx, "Finance and Accounts", W - M, H - 65, 8, { color: C.muted, align: "right" });
    p.drawLine({ start: { x: M, y: H - 80 }, end: { x: W - M, y: H - 80 }, thickness: 0.6, color: C.line });
    ctx.y = H - 104;
  } else {
    text(ctx, `${MODULE_LABEL[ctx.s.module]} expense report`, M, H - 30, 8, { bold: true, color: C.brand });
    text(ctx, `${ctx.s.branchName}  |  ${formatMonthKey(ctx.s.monthKey)}  |  ${ctx.s.code}`, W - M, H - 30, 8, { color: C.muted, align: "right" });
    p.drawLine({ start: { x: M, y: H - 40 }, end: { x: W - M, y: H - 40 }, thickness: 0.6, color: C.line });
    ctx.y = H - 62;
  }
}

function ensure(ctx: Ctx, needed: number) {
  if (ctx.y - needed < BOTTOM) newPage(ctx);
}

function section(ctx: Ctx, n: number, title: string, note?: string) {
  ensure(ctx, 70);
  ctx.y -= 10;
  ctx.page.drawRectangle({ x: M, y: ctx.y - 3, width: 3, height: 14, color: C.brand });
  text(ctx, `${n}.`, M + 10, ctx.y, 10.5, { display: true, color: C.brand });
  text(ctx, title.toUpperCase(), M + 26, ctx.y, 10, { display: true });
  if (note) text(ctx, note, W - M, ctx.y, 8, { color: C.muted, align: "right" });
  ctx.y -= 10;
  ctx.page.drawLine({ start: { x: M, y: ctx.y }, end: { x: W - M, y: ctx.y }, thickness: 0.6, color: C.brandLine });
  ctx.y -= 16;
}

/** Two-column key/value grid with hairlines between rows. */
function details(ctx: Ctx, rows: [string, string, boolean?][]) {
  const colW = CONTENT_W / 2;
  for (let i = 0; i < rows.length; i += 2) {
    const pair = rows.slice(i, i + 2);
    const lines = pair.map(([, v]) => wrap(v || "-", ctx.bold, 9.5, colW - 18));
    const h = 14 + Math.max(...lines.map((l) => l.length)) * 12;
    ensure(ctx, h + 4);
    pair.forEach(([label], j) => {
      const x = M + j * colW;
      text(ctx, label.toUpperCase(), x, ctx.y, 6.8, { bold: true, color: C.muted });
      lines[j]!.forEach((l, k) => text(ctx, l, x, ctx.y - 12 - k * 12, 9.5, { bold: true }));
    });
    ctx.y -= h;
    ctx.page.drawLine({ start: { x: M, y: ctx.y + 4 }, end: { x: W - M, y: ctx.y + 4 }, thickness: 0.4, color: C.line });
    ctx.y -= 8;
  }
}

type Col = { title: string; w: number; align?: "left" | "right" };

function tableHeader(ctx: Ctx, cols: Col[]) {
  ensure(ctx, 40);
  ctx.page.drawRectangle({ x: M, y: ctx.y - 6, width: CONTENT_W, height: 19, color: C.ink });
  let x = M;
  for (const c of cols) {
    const tx = c.align === "right" ? x + c.w - 6 : x + 6;
    text(ctx, c.title.toUpperCase(), tx, ctx.y, 6.8, { bold: true, color: C.white, align: c.align === "right" ? "right" : "left" });
    x += c.w;
  }
  ctx.y -= 22;
}

function tableRow(ctx: Ctx, cols: Col[], cells: string[], opts: { bold?: boolean; shade?: ReturnType<typeof rgb>; color?: ReturnType<typeof rgb>; onBreak?: () => void; size?: number } = {}) {
  const size = opts.size ?? 8.5;
  const font = opts.bold ? ctx.bold : ctx.regular;
  const wrapped = cells.map((c, i) => (cols[i]!.align === "right" ? [safe(c)] : wrap(c, font, size, cols[i]!.w - 12)));
  const h = Math.max(...wrapped.map((l) => l.length)) * 11 + 7;
  if (ctx.y - h < BOTTOM) {
    newPage(ctx);
    tableHeader(ctx, cols);
    opts.onBreak?.();
  }
  if (opts.shade) ctx.page.drawRectangle({ x: M, y: ctx.y - h + 9, width: CONTENT_W, height: h, color: opts.shade });
  let x = M;
  wrapped.forEach((lines, i) => {
    const c = cols[i]!;
    lines.forEach((l, k) => {
      const tx = c.align === "right" ? x + c.w - 6 : x + 6;
      text(ctx, l, tx, ctx.y - k * 11, size, { bold: opts.bold, color: opts.color, align: c.align === "right" ? "right" : "left" });
    });
    x += c.w;
  });
  ctx.y -= h;
  ctx.page.drawLine({ start: { x: M, y: ctx.y + 9 }, end: { x: W - M, y: ctx.y + 9 }, thickness: 0.4, color: C.line });
}

/* ---------- report sections ---------- */

function statusTone(status: SubmissionDetail["status"]) {
  if (status === "approved") return { fg: C.green, bg: C.greenSoft };
  if (isRejected(status)) return { fg: C.brandDark, bg: C.brandSoft };
  if (status === "pending_head_office") return { fg: C.sky, bg: C.skySoft };
  return { fg: C.amber, bg: C.amberSoft };
}

function titleBlock(ctx: Ctx) {
  const s = ctx.s;
  text(ctx, `${MODULE_LABEL[s.module]} expense report`.toUpperCase(), M, ctx.y, 8, { bold: true, color: C.brand });
  ctx.y -= 24;
  text(ctx, `${s.branchName} branch`, M, ctx.y, 20, { display: true, width: CONTENT_W - 170 });
  ctx.y -= 16;
  text(ctx, `Reporting period: ${formatMonthKey(s.monthKey)}`, M, ctx.y, 10, { color: C.muted });

  // Status badge, top right of the title block.
  const label = SUBMISSION_STATUS_LABEL[s.status].toUpperCase();
  const tone = statusTone(s.status);
  const bw = ctx.bold.widthOfTextAtSize(label, 8) + 22;
  ctx.page.drawRectangle({ x: W - M - bw, y: ctx.y + 26, width: bw, height: 20, color: tone.bg, borderColor: tone.fg, borderWidth: 0.8 });
  text(ctx, label, W - M - bw / 2, ctx.y + 32.5, 8, { bold: true, color: tone.fg, align: "center" });
  text(ctx, `Ref. ${s.code}`, W - M, ctx.y + 12, 9, { bold: true, color: C.brand, align: "right" });
  ctx.y -= 26;

  // Key figure strip.
  const boxH = 54;
  ctx.page.drawRectangle({ x: M, y: ctx.y - boxH, width: CONTENT_W, height: boxH, color: C.paper, borderColor: C.line, borderWidth: 0.6 });
  ctx.page.drawRectangle({ x: M, y: ctx.y - boxH, width: 3, height: boxH, color: C.brand });
  text(ctx, "TOTAL AMOUNT CLAIMED", M + 16, ctx.y - 16, 6.8, { bold: true, color: C.muted });
  text(ctx, `₹${money(s.amount)}`, M + 16, ctx.y - 36, 18, { display: true, color: C.brandDark });
  const words = wrap(amountInWords(s.amount), ctx.regular, 8, 250);
  words.slice(0, 3).forEach((l, i) => text(ctx, l, W - M - 14, ctx.y - 20 - i * 11, 8, { color: C.muted, align: "right" }));
  ctx.y -= boxH + 14;
}

function pettyCashSummary(ctx: Ctx, n: number) {
  const items = ctx.s.items;
  const total = Number(ctx.s.amount) || 0;
  section(ctx, n, "Summary by expense head", "All heads shown, including nil");
  const cols: Col[] = [
    { title: "Sl.", w: 32 },
    { title: "Expense head", w: 230 },
    { title: "Lines", w: 56, align: "right" },
    { title: "Share", w: 64, align: "right" },
    { title: "Amount (₹)", w: CONTENT_W - 382, align: "right" },
  ];
  tableHeader(ctx, cols);
  for (const g of PETTY_CASH_GROUPS) {
    const rows = items.filter((i) => i.headOfAccount === g.head);
    const amt = rows.reduce((a, i) => a + Number(i.total), 0);
    tableRow(ctx, cols, [String(g.slNo), g.head, String(rows.length), total ? `${((amt / total) * 100).toFixed(1)}%` : "-", amt ? money(amt) : "-"], {
      color: amt ? C.ink : C.faint,
    });
  }
  tableRow(ctx, cols, ["", "Total", String(items.length), total ? "100.0%" : "-", money(total)], { bold: true, shade: C.brandSoft });
  ctx.y -= 6;
}

function pettyCashLines(ctx: Ctx, n: number) {
  const items = ctx.s.items;
  section(ctx, n, "Line item detail", `${items.length} line${items.length === 1 ? "" : "s"}`);
  if (!items.length) {
    text(ctx, "No expense lines were entered.", M, ctx.y, 9, { color: C.muted });
    ctx.y -= 18;
    return;
  }
  const cols: Col[] = [
    { title: "#", w: 26 },
    { title: "Item", w: 150 },
    { title: "Remarks", w: 150 },
    { title: "Qty", w: 46, align: "right" },
    { title: "Rate", w: 62, align: "right" },
    { title: "Amount", w: CONTENT_W - 434, align: "right" },
  ];
  tableHeader(ctx, cols);
  for (const g of PETTY_CASH_GROUPS) {
    const rows = items.filter((i) => i.headOfAccount === g.head);
    if (!rows.length) continue;
    const head = () => tableRow(ctx, cols, ["", `${g.slNo}. ${g.head}`, "", "", "", ""], { bold: true, color: C.brand, size: 8 });
    // Never leave a head title alone at the bottom of a page.
    if (ctx.y - 64 < BOTTOM) {
      newPage(ctx);
      tableHeader(ctx, cols);
    }
    head();
    rows.forEach((i, k) =>
      tableRow(ctx, cols, [String(k + 1), i.subHead, i.remarks || "-", qty(i.quantity), money(i.rate), money(i.total)], { onBreak: head }),
    );
    const sub = rows.reduce((a, i) => a + Number(i.total), 0);
    tableRow(ctx, cols, ["", "", `Subtotal, ${g.head}`, "", "", money(sub)], { bold: true, shade: C.paper, size: 8 });
  }
  tableRow(ctx, cols, ["", "Grand total", "", "", "", money(ctx.s.amount)], { bold: true, shade: C.brandSoft, size: 9.5, color: C.brandDark });
  ctx.y -= 6;
}

function approvalTrail(ctx: Ctx, n: number) {
  const s = ctx.s;
  section(ctx, n, "Approval trail");
  const cols: Col[] = [
    { title: "Stage", w: 112 },
    { title: "Officer", w: 96 },
    { title: "Outcome", w: 84 },
    { title: "Date and time", w: 98 },
    { title: "Remarks", w: CONTENT_W - 390 },
  ];
  tableHeader(ctx, cols);
  const first = s.first;
  const hoDone = s.status === "approved" || s.status === "rejected_head_office";
  tableRow(ctx, cols, ["Submitted by branch", s.branchName, "Submitted", formatDateTime(s.createdAt), s.notes || "-"]);
  tableRow(ctx, cols, [
    `${first.label} review`,
    first.reviewer ?? first.expected ?? "-",
    first.state === "rejected" ? "Rejected" : first.state === "done" ? "Verified" : "Pending",
    first.at ? formatDateTime(first.at) : "-",
    first.remarks || "-",
  ]);
  if (first.state !== "rejected")
    tableRow(ctx, cols, [
      "Head Office approval",
      hoDone ? (s.hoReviewer ?? "-") : "-",
      s.status === "approved" ? "Approved" : s.status === "rejected_head_office" ? "Rejected" : "Pending",
      hoDone ? formatDateTime(s.hoReviewedAt) : "-",
      s.hoRemarks || "-",
    ]);
  ctx.y -= 6;
}

function documents(ctx: Ctx, n: number, bills: Bill[], merged: boolean) {
  section(ctx, n, "Supporting documents", merged && bills.length ? "Bills follow this report, in this order" : undefined);
  if (!ctx.s.files.length) {
    text(ctx, "No documents were attached to this claim.", M, ctx.y, 9, { color: C.muted });
    ctx.y -= 18;
    return;
  }
  const cols: Col[] = [
    { title: "#", w: 26 },
    { title: "File", w: 300 },
    { title: "Type", w: 70 },
    { title: "Size", w: CONTENT_W - 396, align: "right" },
  ];
  tableHeader(ctx, cols);
  ctx.s.files.forEach((f, i) =>
    tableRow(ctx, cols, [String(i + 1), f.name, f.mimeType === "application/pdf" ? "PDF" : "Image", `${Math.max(1, Math.round(Number(f.size) / 1024))} KB`]),
  );
  ctx.y -= 6;
}

function signOff(ctx: Ctx) {
  const s = ctx.s;
  ensure(ctx, 96);
  ctx.y -= 24;
  const colW = (CONTENT_W - 24) / 3;
  const blocks: [string, string, string | null | undefined, Date | null | undefined][] = [
    ["Prepared by", "Branch", s.branchName, s.createdAt],
    ["Verified by", s.first.label, s.first.reviewer, s.first.at],
    ["Approved by", "Head Office", s.status === "approved" ? s.hoReviewer : null, s.status === "approved" ? s.hoReviewedAt : null],
  ];
  blocks.forEach(([role, title, name, at], i) => {
    const x = M + i * (colW + 12);
    if (name) text(ctx, name, x, ctx.y, 11, { bold: true, color: C.brandDark, width: colW });
    ctx.page.drawLine({ start: { x, y: ctx.y - 10 }, end: { x: x + colW, y: ctx.y - 10 }, thickness: 0.8, color: C.ink });
    text(ctx, role.toUpperCase(), x, ctx.y - 22, 6.8, { bold: true, color: C.muted });
    text(ctx, title, x, ctx.y - 34, 9, { bold: true });
    text(ctx, at ? `Digitally on ${formatDateTime(at)}` : "Pending", x, ctx.y - 45, 7.5, { color: C.muted });
  });
  ctx.y -= 60;
}

/* ---------- bills ---------- */

function billBanner(doc: PDFDocument, page: PDFPage, fonts: { regular: PDFFont; bold: PDFFont }, label: string, code: string) {
  const { width, height } = page.getSize();
  page.drawRectangle({ x: 0, y: height - 18, width, height: 18, color: C.paper });
  page.drawRectangle({ x: 0, y: height - 18, width: 3, height: 18, color: C.brand });
  page.drawText(fit(label, fonts.bold, 7.5, width - 140), { x: 10, y: height - 12.5, size: 7.5, font: fonts.bold, color: C.ink });
  const right = safe(code);
  page.drawText(right, { x: width - 10 - fonts.regular.widthOfTextAtSize(right, 7.5), y: height - 12.5, size: 7.5, font: fonts.regular, color: C.muted });
  void doc;
}

async function appendBills(doc: PDFDocument, bills: Bill[], code: string, fonts: { regular: PDFFont; bold: PDFFont }) {
  for (const [i, b] of bills.entries()) {
    const label = `Bill ${i + 1} of ${bills.length}: ${b.name}`;
    const placeholder = (why: string) => {
      const p = doc.addPage([W, H]);
      billBanner(doc, p, fonts, label, code);
      p.drawText(safe(why), { x: M, y: H / 2, size: 11, font: fonts.regular, color: C.muted });
    };
    if (!b.bytes) {
      placeholder("This bill could not be read from storage. Open it from the portal.");
      continue;
    }
    try {
      if (b.mimeType === "application/pdf") {
        const src = await PDFDocument.load(b.bytes, { ignoreEncryption: true });
        const pages = await doc.copyPages(src, src.getPageIndices());
        for (const p of pages) {
          doc.addPage(p);
          // A thin banner over the very top edge names the bill without hiding its content.
          billBanner(doc, p, fonts, label, code);
        }
      } else if (b.mimeType === "image/jpeg" || b.mimeType === "image/png") {
        const img = b.mimeType === "image/png" ? await doc.embedPng(b.bytes) : await doc.embedJpg(b.bytes);
        const landscape = img.width > img.height * 1.15;
        const [pw, ph] = landscape ? [H, W] : [W, H];
        const p = doc.addPage([pw, ph]);
        billBanner(doc, p, fonts, label, code);
        const maxW = pw - 48;
        const maxH = ph - 18 - 48;
        const scale = Math.min(maxW / img.width, maxH / img.height, 1.5);
        const w = img.width * scale;
        const h = img.height * scale;
        p.drawImage(img, { x: (pw - w) / 2, y: (ph - 18 - h) / 2, width: w, height: h });
      } else {
        placeholder("This bill is in a format that cannot be merged (WEBP). Open it from the portal.");
      }
    } catch {
      placeholder("This bill could not be merged (the file may be damaged or protected). Open it from the portal.");
    }
  }
}

let logoBytes: Promise<Uint8Array | null> | null = null;
/** The app's own typefaces (Instrument Sans for text, Archivo for headings), static cuts with ₹. */
const FONT_DIR = path.join(process.cwd(), "src", "server", "fonts");
let fontBytes: Promise<Buffer[]> | null = null;
function loadFonts() {
  fontBytes ??= Promise.all(["InstrumentSans-Regular.ttf", "InstrumentSans-SemiBold.ttf", "Archivo-ExtraBold.ttf"].map((f) => readFile(path.join(FONT_DIR, f))));
  return fontBytes;
}

function loadLogo() {
  logoBytes ??= readFile(path.join(process.cwd(), "public", "brand", "arman-logo.png")).catch(() => null);
  return logoBytes;
}

/**
 * The claim as a corporate finance report: report details, payee, the expense summary and lines,
 * the approval trail and sign-off. With `bills`, every bill follows the report in upload order.
 */
export async function buildClaimPdf(s: SubmissionDetail, opts: { generatedBy: string; bills?: Bill[] }) {
  const doc = await PDFDocument.create();
  doc.setTitle(`${s.code} ${MODULE_LABEL[s.module]} expense report`);
  doc.setAuthor("Arman Financial Services Ltd.");
  doc.setSubject(`${s.branchName}, ${formatMonthKey(s.monthKey)}`);
  doc.setCreator("AFSL Branch Expense Portal");

  doc.registerFontkit(fontkit);
  const [[regularRaw, boldRaw, displayRaw], logoRaw] = await Promise.all([loadFonts(), loadLogo()]);
  const [regular, bold, display] = await Promise.all([regularRaw!, boldRaw!, displayRaw!].map((b) => doc.embedFont(b, { subset: true })));
  const displaySet = new Set(display.getCharacterSet());
  drawable = new Set(regular.getCharacterSet().filter((c) => displaySet.has(c)));
  const logo = logoRaw ? await doc.embedPng(logoRaw).catch(() => null) : null;
  const ctx = { doc, regular, bold, display, logo, s, reportPages: [], y: 0 } as unknown as Ctx;
  newPage(ctx, true);

  titleBlock(ctx);

  let n = 1;
  section(ctx, n++, "Report details");
  details(ctx, [
    ["Claim reference", s.code],
    ["Reporting period", formatMonthKey(s.monthKey)],
    ["Branch", s.branchName],
    ["Cluster (Area Manager)", s.areaManagerName ?? "Not mapped"],
    ["Expense category", MODULE_LABEL[s.module]],
    ["Approval status", SUBMISSION_STATUS_LABEL[s.status]],
    ["Submitted on", formatDateTime(s.createdAt)],
    ["Last action", formatDateTime(s.hoReviewedAt ?? s.first.at ?? s.createdAt)],
  ]);

  section(ctx, n++, "Payee and bank details");
  details(ctx, [
    ["Beneficiary", s.beneficiaryName],
    ...(s.module === "rent" ? [["Property owner", s.ownerName ?? "-"] as [string, string]] : []),
    ...(s.designation ? [["Designation", s.designation] as [string, string]] : []),
    ...(s.employeeCode ? [["Employee code", s.employeeCode] as [string, string]] : []),
    ["Account holder", s.accountName],
    ["Account number", s.accountNumber],
    ["IFSC", s.ifscCode],
    ["Bank", s.bankName],
  ]);

  if (s.module === "petty_cash") {
    pettyCashSummary(ctx, n++);
    pettyCashLines(ctx, n++);
  }
  approvalTrail(ctx, n++);
  documents(ctx, n++, opts.bills ?? [], !!opts.bills);
  signOff(ctx);

  const reportPages = ctx.reportPages.length;
  if (opts.bills?.length) await appendBills(doc, opts.bills, s.code, { regular, bold });

  // Footer on every page, now that the page count is known.
  const total = doc.getPageCount();
  const stamp = `Generated ${formatDateTime(new Date())} by ${opts.generatedBy}`;
  doc.getPages().forEach((p, i) => {
    const { width } = p.getSize();
    if (i < reportPages) {
      p.drawLine({ start: { x: M, y: FOOTER_Y + 12 }, end: { x: width - M, y: FOOTER_Y + 12 }, thickness: 0.5, color: C.line });
      p.drawText(safe(`${s.code}  |  ${stamp}  |  System-generated report; approvals are recorded digitally.`), { x: M, y: FOOTER_Y, size: 6.8, font: regular, color: C.muted });
    }
    const label = `Page ${i + 1} of ${total}`;
    const size = 6.8;
    const x = width - (i < reportPages ? M : 10) - bold.widthOfTextAtSize(label, size);
    p.drawText(label, { x, y: i < reportPages ? FOOTER_Y : 6, size, font: bold, color: C.muted });
  });

  return doc.save();
}
