"use client";

import { useRef, useState, useTransition } from "react";
import { AlertTriangle, Check, CircleCheck, CopyX, Download, FileSpreadsheet, Info, KeyRound, LoaderCircle, UploadCloud, UserCheck, X } from "lucide-react";
import { useBusy } from "@/components/busy";
import { Modal } from "@/components/modal";
import { toast } from "@/components/toast";
import { Alert, Button, cn } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { ROLE_LABEL } from "@/lib/constants";
import { checkImportAction, importUsersAction, type CheckedRow, type ImportResult, type ImportRow, type RowStatus } from "@/server/import-users";

const TEMPLATE = [
  "username,email,role,area_manager,modules",
  "CLUSTER1,cluster1@example.com,Area Manager,,",
  "BAYAD,bayad@example.com,Branch,CLUSTER1,",
  "MODASA,modasa@example.com,Branch,CLUSTER1,",
  "HO_RENT,ho.rent@example.com,Head Office,,Rent",
].join("\r\n");

const HEADERS: Record<string, keyof Omit<ImportRow, "line">> = {
  username: "username",
  userid: "username",
  user: "username",
  email: "email",
  emailaddress: "email",
  role: "role",
  areamanager: "areaManager",
  am: "areaManager",
  cluster: "areaManager",
  reportsto: "areaManager",
  modules: "modules",
  handles: "modules",
};

const NL = "\n";
const CR = "\r";

/** Small RFC 4180 reader: quoted fields, doubled quotes, CRLF, a UTF-8 BOM, and ; files from some Excel locales. */
function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, "");
  const firstLine = src.split(/\r?\n/, 1)[0] ?? "";
  const sep = firstLine.split(";").length > firstLine.split(",").length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const endField = () => {
    row.push(field);
    field = "";
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) endField();
    else if (ch === NL || ch === CR) {
      if (ch === CR && src[i + 1] === NL) i++;
      endField();
      rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field || row.length) {
    endField();
    rows.push(row);
  }
  return rows;
}

function toRows(text: string): { rows: ImportRow[]; error?: string } {
  const table = parseCsv(text);
  const header = (table[0] ?? []).map((h) => HEADERS[h.toLowerCase().replace(/[^a-z]/g, "")]);
  const missing = (["username", "email", "role"] as const).filter((k) => !header.includes(k));
  if (missing.length) return { rows: [], error: `The first row must name the columns. Missing: ${missing.join(", ")}. Download the template to see the layout.` };
  const rows: ImportRow[] = [];
  table.slice(1).forEach((cells, i) => {
    if (cells.every((c) => !c.trim())) return;
    const r: ImportRow = { line: i + 2, username: "", email: "", role: "" };
    header.forEach((key, col) => {
      if (key) r[key] = (cells[col] ?? "").trim();
    });
    rows.push(r);
  });
  if (!rows.length) return { rows, error: "The file has column names but no users under them." };
  if (rows.length > 300) return { rows: [], error: `This file has ${rows.length} users. Import at most 300 at a time: split it into smaller files.` };
  return { rows };
}

function download(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

const STATUS: Record<RowStatus, { label: string; chip: string; row: string; note: string; icon: typeof Check }> = {
  new: { label: "New", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", row: "", note: "text-emerald-700", icon: CircleCheck },
  exists: { label: "Already exists", chip: "bg-amber-50 text-amber-800 ring-amber-200", row: "bg-amber-50/50", note: "text-amber-800", icon: UserCheck },
  duplicate: { label: "Repeated", chip: "bg-amber-50 text-amber-800 ring-amber-200", row: "bg-amber-50/50", note: "text-amber-800", icon: CopyX },
  error: { label: "Needs fixing", chip: "bg-rose-50 text-rose-700 ring-rose-200", row: "bg-rose-50/70", note: "text-rose-700", icon: AlertTriangle },
};
const ORDER: RowStatus[] = ["error", "exists", "duplicate", "new"];

/** Bulk "Import CSV" for Head Office and Super Admin: upload, preview with notices, then add. */
export function ImportUsers() {
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [checked, setChecked] = useState<CheckedRow[] | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [saved, setSaved] = useState(false);
  const [drag, setDrag] = useState(false);
  const [common, setCommon] = useState("");
  const [checking, startCheck] = useTransition();
  const [adding, startAdd] = useTransition();

  const created = result?.ok ? result.created : null;
  const count = (s: RowStatus) => checked?.filter((c) => c.status === s).length ?? 0;
  const counts = { new: count("new"), exists: count("exists"), duplicate: count("duplicate"), error: count("error") };
  useBusy(adding, `Adding ${counts.new} ${counts.new === 1 ? "user" : "users"}`);

  const reset = () => {
    setFileName("");
    setRows([]);
    setChecked(null);
    setError("");
    setResult(null);
    setSaved(false);
    if (input.current) input.current.value = "";
  };

  const check = (list: ImportRow[]) =>
    startCheck(async () => {
      const r = await checkImportAction(list);
      if (r.ok) setChecked(r.rows);
      else setError(r.message);
    });

  const read = async (file: File | undefined) => {
    if (!file) return;
    reset();
    if (!/\.csv$/i.test(file.name) && file.type !== "text/csv") {
      setError("Choose a .csv file. In Excel use File > Save As > CSV UTF-8.");
      return;
    }
    const parsed = toRows(await file.text());
    setFileName(file.name);
    setRows(parsed.rows);
    if (parsed.error) setError(parsed.error);
    else check(parsed.rows);
  };

  const savePasswords = () => {
    if (!created) return;
    const lines = ["username,email,role,area_manager,temporary_password", ...created.map((c) => [c.username, c.email, ROLE_LABEL[c.role], c.areaManager ?? "", c.password].map(cell).join(","))];
    download(`afsl-new-users-${new Date().toISOString().slice(0, 10)}.csv`, lines.join("\r\n"));
    setSaved(true);
  };

  const byLine = new Map(checked?.map((c) => [c.line, c]) ?? []);
  const sorted = [...rows].sort((a, b) => ORDER.indexOf(byLine.get(a.line)?.status ?? "new") - ORDER.indexOf(byLine.get(b.line)?.status ?? "new") || a.line - b.line);

  return (
    <>
      <Button
        variant="secondary"
        onClick={() => {
          if (created) reset();
          ref.current?.showModal();
        }}
      >
        <FileSpreadsheet className="size-4" aria-hidden /> Import CSV
      </Button>
      <Modal
        ref={ref}
        size="lg"
        tone={created ? "success" : "brand"}
        icon={created ? <Check className="size-5" aria-hidden /> : <FileSpreadsheet className="size-5" aria-hidden />}
        title={created ? `${created.length} ${created.length === 1 ? "user" : "users"} added` : "Import users from CSV"}
        description={created ? (result?.ok && result.skipped ? `${result.skipped} skipped because they already exist or were repeated.` : undefined) : "Add branches, Area Managers and Head Office users in one go."}
        onClose={() => created && reset()}
      >
        {created ? (
          <div className="space-y-4 pb-2">
            <Alert tone={saved ? "success" : "warning"}>
              {saved
                ? "Passwords file downloaded. Share each person's line with them privately, then delete the file."
                : "Download the passwords file now. Temporary passwords are shown only once and cannot be recovered."}
            </Alert>
            <ul className="max-h-60 divide-y divide-stone-100 overflow-auto rounded-2xl ring-1 ring-stone-200">
              {created.map((c) => (
                <li key={c.username} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{c.username}</span>
                    <span className="block truncate text-xs text-stone-500">
                      {ROLE_LABEL[c.role]}
                      {c.areaManager ? ` · mapped to ${c.areaManager}` : ""}
                    </span>
                  </span>
                  <KeyRound className="size-4 shrink-0 text-stone-300" aria-hidden />
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant={saved ? "secondary" : "primary"} onClick={savePasswords}>
                <Download className="size-4" aria-hidden /> {saved ? "Download again" : "Download passwords"}
              </Button>
              {saved ? <Button onClick={() => ref.current?.close()}>Done</Button> : null}
            </div>
          </div>
        ) : (
          <div className="space-y-4 pb-2">
            {rows.length === 0 ? (
              <>
                <div className="rounded-2xl bg-stone-50 p-4 text-sm text-stone-600 ring-1 ring-stone-200">
                  <p>
                    Columns: <b className="text-ink">username</b>, <b className="text-ink">email</b>, <b className="text-ink">role</b> (Branch, Area Manager, Regional Manager or Head Office), then optional{" "}
                    <b className="text-ink">area_manager</b> to map a branch to its Area Manager, and <b className="text-ink">modules</b> for Head Office (Petty Cash, Rent or both).
                  </p>
                  <button type="button" onClick={() => download("afsl-users-template.csv", TEMPLATE)} className="mt-2 inline-flex cursor-pointer items-center gap-1.5 font-semibold text-brand-700 hover:underline">
                    <Download className="size-4" aria-hidden /> Download template
                  </button>
                </div>
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    void read(e.dataTransfer.files[0]);
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors",
                    drag ? "border-brand-500 bg-brand-50" : "border-stone-300 hover:border-brand-400 hover:bg-brand-50/40",
                  )}
                >
                  <span className="grid size-12 place-items-center rounded-2xl bg-brand-600 text-white shadow-[0_10px_22px_-10px_rgb(43_134_191/0.8)]">
                    <UploadCloud className="size-6" aria-hidden />
                  </span>
                  <span className="font-semibold text-ink">Drop your CSV here, or choose a file</span>
                  <span className="text-xs text-stone-500">Up to 300 users per file. You will see a preview before anything is added.</span>
                  <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => void read(e.target.files?.[0])} />
                </label>
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-ink">
                    <FileSpreadsheet className="size-4 shrink-0 text-brand-600" aria-hidden />
                    <span className="truncate">{fileName}</span>
                  </span>
                  <span className="text-xs text-stone-500 tabular">{rows.length} rows</span>
                  <button type="button" onClick={reset} className="ml-auto inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-stone-500 hover:text-ink">
                    <X className="size-3.5" aria-hidden /> Choose another file
                  </button>
                </div>

                {checking ? (
                  <p className="flex items-center gap-2 rounded-2xl bg-stone-50 px-4 py-6 text-sm text-stone-600 ring-1 ring-stone-200">
                    <LoaderCircle className="size-4 animate-spin text-brand-600" aria-hidden /> Checking {rows.length} rows against existing users…
                  </p>
                ) : checked ? (
                  <>
                    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {(["new", "exists", "duplicate", "error"] as const).map((s) => (
                        <div key={s} className={cn("rounded-xl px-3 py-2 ring-1 ring-inset", counts[s] ? STATUS[s].chip : "bg-stone-50 text-stone-400 ring-stone-200")}>
                          <dt className="text-[11px] font-semibold">{s === "new" ? "Will be added" : s === "error" ? "Needs fixing" : `${STATUS[s].label}, skipped`}</dt>
                          <dd className="font-display text-xl font-extrabold tabular">{counts[s]}</dd>
                        </div>
                      ))}
                    </dl>

                    <div className="flex gap-2.5 rounded-xl bg-sky-50 px-3.5 py-2.5 text-xs leading-5 text-sky-900 ring-1 ring-inset ring-sky-200">
                      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                      <p>
                        Users that already exist are skipped and left unchanged. A username repeated in the file is added once, from its first line. Rows marked Needs fixing must be corrected first:
                        nothing is added until they are.
                      </p>
                    </div>

                    <ol className="max-h-60 divide-y divide-stone-100 overflow-auto rounded-2xl ring-1 ring-stone-200">
                      {sorted.map((r) => {
                        const c = byLine.get(r.line);
                        const st = STATUS[c?.status ?? "new"];
                        return (
                          <li key={r.line} className={cn("flex gap-3 px-4 py-2.5 text-sm", st.row)}>
                            <span className="w-7 shrink-0 pt-0.5 text-right text-xs tabular text-stone-400" title="Line in the file">
                              {r.line}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <b className="text-ink">{r.username || "(no username)"}</b>
                                <span className="text-xs text-stone-500">{r.role || "(no role)"}</span>
                                {r.areaManager ? <span className="text-xs text-stone-500">· maps to {r.areaManager}</span> : null}
                                {r.modules ? <span className="text-xs text-stone-500">· {r.modules}</span> : null}
                                <span className={cn("ml-auto rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset", st.chip)}>{st.label}</span>
                              </p>
                              <p className="truncate text-xs text-stone-400">{r.email || "(no email)"}</p>
                              {c?.notes.map((m) => (
                                <p key={m} className={cn("mt-1 flex items-start gap-1.5 text-xs font-medium", st.note)}>
                                  <st.icon className="mt-px size-3.5 shrink-0" aria-hidden /> {m}
                                </p>
                              ))}
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </>
                ) : null}
              </div>
            )}

            {checked && counts.new > 0 ? (
              <div className="rounded-xl bg-stone-50 p-4 ring-1 ring-stone-200/70">
                <label htmlFor="import-common-password" className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <KeyRound className="size-4 text-brand-600" aria-hidden /> Same starting password for everyone (optional)
                </label>
                <p className="mt-0.5 text-xs text-stone-500">
                  Leave empty to give each user their own random password. Everyone must change it when they first sign in. At least 10 characters with an uppercase letter, a lowercase letter and a number.
                </p>
                <PasswordInput
                  id="import-common-password"
                  value={common}
                  onChange={(e) => setCommon(e.target.value)}
                  autoComplete="new-password"
                  placeholder="e.g. Afsl@2026Start"
                  className="mt-2"
                />
              </div>
            ) : null}

            {error ? <Alert tone="error">{error}</Alert> : null}
            {result && !result.ok ? <Alert tone="error">{result.message}</Alert> : null}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {checked && counts.error ? <p className="mr-auto text-xs font-medium text-rose-700">Fix the file and upload it again.</p> : null}
              <Button type="button" variant="ghost" onClick={() => ref.current?.close()}>
                Cancel
              </Button>
              <Button
                disabled={!checked || checking || adding || counts.error > 0 || counts.new === 0}
                onClick={() =>
                  startAdd(async () => {
                    const r = await importUsersAction(rows, common.trim() || undefined);
                    setResult(r);
                    if (r.ok) toast.success("Users added", `${r.created.length} added${r.skipped ? `, ${r.skipped} skipped` : ""}.`);
                    else {
                      if (r.rows) setChecked(r.rows);
                      toast.error("Nothing was added", r.message);
                    }
                  })
                }
              >
                <UploadCloud className="size-4" aria-hidden /> {adding ? "Adding…" : `Add ${counts.new} new ${counts.new === 1 ? "user" : "users"}`}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
