"use client";

import { useEffect, useRef, useState } from "react";
import { CircleCheck, FileText, ImageIcon, Info, LoaderCircle, RotateCw, TriangleAlert, UploadCloud, X } from "lucide-react";
import { compressPdf } from "@/lib/compress-pdf";
import { toast } from "./toast";
import { ATTACHMENT_LIMITS, type UploadKind } from "@/lib/constants";
import { prepareUploadsAction } from "@/server/upload-actions";
import { cn } from "./ui";

type Item = {
  id: number;
  name: string;
  size: number;
  type: string;
  file: File;
  state: "shrinking" | "uploading" | "done" | "error" | "local";
  key?: string;
  error?: string;
  shrunk?: boolean;
  /** Size before compression, to show what was saved. */
  original?: number;
};

/** Wording for bills, and for the one rent agreement PDF. */
const BILLS = { title: "Attach bills or receipts", what: "bill", types: "JPG, PNG, WEBP or PDF", busy: "Uploading bills… you can keep filling the form." };
const AGREEMENT = { title: "Attach the rent agreement", what: "agreement", types: "PDF", busy: "Uploading the agreement… you can keep filling the form." };

let nextId = 1;
const kb = (n: number) => (n >= 1024 * 1024 ? `${Number((n / 1024 / 1024).toFixed(1))} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Re-encodes a photo as JPEG, stepping quality and size down until it fits the limit. */
async function shrinkImage(file: File, maxBytes: number): Promise<File | null> {
  try {
    const bitmap = await createImageBitmap(file);
    let scale = Math.min(1, 2200 / Math.max(bitmap.width, bitmap.height));
    for (let attempt = 0; attempt < 8; attempt++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      for (const q of [0.85, 0.72, 0.6]) {
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
        if (blob && blob.size <= maxBytes) return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
      }
      scale *= 0.75;
    }
  } catch {
    /* fall through */
  }
  return null;
}

async function putFile(url: string, file: File) {
  const body = new FormData();
  body.append("cacheControl", "3600");
  body.append("", file);
  const res = await fetch(url, { method: "PUT", body, headers: { "x-upsert": "false" } });
  if (!res.ok) throw new Error(String(res.status));
}

/**
 * Bills and receipts. Each file uploads straight to storage the moment it is picked, so a claim can
 * carry many bills without hitting request-size limits. Photos and PDFs over the limit are compressed in the browser.
 */
export function AttachmentsInput({ module, error }: { module: UploadKind; error?: string }) {
  const limit = ATTACHMENT_LIMITS[module];
  const copy = module === "agreement" ? AGREEMENT : BILLS;
  const [items, setItems] = useState<Item[]>([]);
  const [note, setNote] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const localFiles = useRef<HTMLInputElement>(null);

  const patch = (id: number, p: Partial<Item>) => setItems((cur) => cur.map((i) => (i.id === id ? { ...i, ...p } : i)));
  /** Marks a file as failed and says so in a popup, so nobody misses it in the list. */
  const failed = (i: Pick<Item, "id" | "name">, error: string) => {
    patch(i.id, { state: "error", error });
    toast.error(`Couldn't attach ${i.name}`, error);
  };

  const upload = async (list: Item[]) => {
    const res = await prepareUploadsAction(module, list.map((i) => ({ name: i.name, size: i.file.size, type: i.file.type })));
    if (!res.ok) {
      for (const i of list) failed(i, res.message ?? "Upload failed. Please try again.");
      return;
    }
    if (res.mode === "form") {
      // Local development without storage: the files post with the form.
      for (const i of list) patch(i.id, { state: "local" });
      return;
    }
    await Promise.all(
      list.map(async (i, n) => {
        const slot = res.slots[n]!;
        try {
          await putFile(slot.url, i.file);
          patch(i.id, { state: "done", key: slot.key });
        } catch {
          failed(i, "Upload failed. Check your connection and retry.");
        }
      }),
    );
  };

  const add = async (picked: File[]) => {
    setNote(null);
    const room = limit.count - items.filter((i) => i.state !== "error").length;
    if (picked.length > room) {
      const msg = room > 0 ? `Only ${room} more ${room === 1 ? "file fits" : "files fit"}; the rest were left out.` : limit.count === 1 ? "Only one file can be attached. Remove it first to choose another." : `You can attach at most ${limit.count} files.`;
      setNote(msg);
      toast.error("Too many files", msg);
    }
    const take = picked.slice(0, Math.max(0, room));
    const fresh: Item[] = [];
    for (const f of take) {
      const base: Item = { id: nextId++, name: f.name, size: f.size, type: f.type, file: f, state: "uploading" };
      if (!(limit.types as readonly string[]).includes(f.type)) {
        fresh.push({ ...base, state: "error", error: `Only ${copy.types}.` });
        toast.error(`Couldn't attach ${f.name}`, `Only ${copy.types} files can be attached.`);
      } else if ((f.size > limit.bytes && f.type.startsWith("image/")) || f.type === "image/webp") {
        // Large photos are reduced; WEBP becomes JPEG so it can be merged into the claim PDF.
        fresh.push({ ...base, state: "shrinking" });
      } else if (f.size > limit.bytes) {
        // Large PDFs are compressed in the browser too (pages redrawn as lighter images).
        fresh.push({ ...base, state: "shrinking" });
      } else fresh.push(base);
    }
    setItems((cur) => [...cur, ...fresh]);

    const ready: Item[] = fresh.filter((i) => i.state === "uploading");
    for (const i of fresh.filter((x) => x.state === "shrinking")) {
      const pdf = i.type === "application/pdf";
      const small = pdf ? await compressPdf(i.file, limit.bytes, module === "agreement" ? 30 : undefined).catch(() => null) : await shrinkImage(i.file, limit.bytes);
      if (!small) {
        failed(i, pdf ? `Could not bring this PDF under ${kb(limit.bytes)}. ${module === "agreement" ? "Scan it at a lower quality and try again." : "Try fewer pages, or attach a photo of each page."}` : `Could not bring this photo under ${kb(limit.bytes)}. Try a closer, clearer photo.`);
        continue;
      }
      const next = { ...i, file: small, size: small.size, type: small.type, name: small.name, state: "uploading" as const, shrunk: true, original: i.file.size };
      patch(i.id, next);
      ready.push(next);
    }
    if (ready.length) await upload(ready);
  };

  const retry = (i: Item) => {
    patch(i.id, { state: "uploading", error: undefined });
    void upload([i]);
  };

  // Keep the hidden native input in step for the local (no storage) fallback.
  useEffect(() => {
    const el = localFiles.current;
    if (!el) return;
    const fill = () => {
      const dt = new DataTransfer();
      for (const i of items.filter((x) => x.state === "local")) dt.items.add(i.file);
      el.files = dt.files;
    };
    fill();
    // The form is reset after every send, which empties the input; put the files back.
    const refill = () => setTimeout(fill);
    el.form?.addEventListener("reset", refill);
    return () => el.form?.removeEventListener("reset", refill);
  }, [items]);

  const live = items.filter((i) => i.state !== "error");
  const busy = items.some((i) => i.state === "uploading" || i.state === "shrinking");

  // Hold the form back while a file is still on its way, or it would be sent without that file.
  useEffect(() => {
    const form = input.current?.form;
    if (!form || !busy) return;
    const hold = (e: SubmitEvent) => {
      e.preventDefault();
      e.stopPropagation();
      toast.error("Your file is still uploading", "Wait for it to finish, then send the form again.");
    };
    form.addEventListener("submit", hold);
    return () => form.removeEventListener("submit", hold);
  }, [busy]);

  return (
    <div className="space-y-2">
      <label
        htmlFor="attachments"
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          void add(Array.from(e.dataTransfer.files));
        }}
        className={cn(
          "group flex cursor-pointer items-center gap-4 rounded-2xl border-2 border-dashed px-5 py-5 text-sm text-stone-600 transition-colors has-[+input:focus-visible]:border-brand-500 has-[+input:focus-visible]:bg-brand-50/50",
          drag ? "border-brand-500 bg-brand-50/60" : "border-stone-300 bg-paper hover:border-brand-400 hover:bg-brand-50/50",
        )}
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-brand-600 shadow-sm ring-1 ring-stone-200 transition-transform duration-200 group-hover:-translate-y-0.5">
          <UploadCloud className="size-5" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-ink group-hover:text-brand-700">{copy.title}</span>
          <span className="text-xs text-stone-500">
            {copy.types}, up to {kb(limit.bytes)}{limit.count > 1 ? ` each, max ${limit.count} files` : ""}.
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold tabular text-stone-600 ring-1 ring-stone-200">
          {live.length}/{limit.count}
        </span>
      </label>
      <p className="flex gap-2 rounded-xl bg-sky-50 px-3 py-2.5 text-xs text-sky-900 ring-1 ring-inset ring-sky-200">
        <Info className="mt-px size-3.5 shrink-0 text-sky-600" aria-hidden />
        <span>
          <b className="font-semibold">
            {limit.count > 1 ? "Each" : "The"} {copy.what} must be {kb(limit.bytes)} or smaller.
          </b>{" "}
          {limit.count > 1
            ? `Bigger photos and PDFs are compressed for you before upload. Files already under ${kb(limit.bytes)} are kept as they are. Please check that a compressed bill is still readable.`
            : "A bigger PDF is compressed for you before upload. Please check that it is still readable."}
        </span>
      </p>
      <input
        ref={input}
        id="attachments"
        type="file"
        multiple={limit.count > 1}
        accept={limit.types.join(",")}
        className="sr-only"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          e.target.value = "";
          void add(list);
        }}
      />
      {/* Fallback only: posts files with the form when storage is not configured. */}
      <input ref={localFiles} type="file" name="attachments" multiple hidden tabIndex={-1} aria-hidden />
      {items
        .filter((i) => i.state === "done" && i.key)
        .map((i) => (
          <input key={i.id} type="hidden" name="upload" value={`${i.key}|${i.name}`} />
        ))}

      {items.length ? (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {items.map((i) => (
            <li
              key={i.id}
              className={cn(
                "flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs ring-1 animate-pop",
                i.state === "error" ? "text-rose-700 ring-rose-200" : "text-stone-700 ring-stone-200",
              )}
            >
              {i.type === "application/pdf" ? <FileText className="size-3.5 shrink-0 text-brand-600" aria-hidden /> : <ImageIcon className="size-3.5 shrink-0 text-brand-600" aria-hidden />}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{i.name}</span>
                {i.error ? <span className="block text-[11px] text-rose-600">{i.error}</span> : null}
                {i.shrunk && i.state !== "error" ? <span className="block text-[11px] text-emerald-700">Compressed from {kb(i.original ?? i.size)} to {kb(i.size)}</span> : null}
              </span>
              <span className="shrink-0 tabular text-stone-400">{kb(i.size)}</span>
              {i.state === "uploading" || i.state === "shrinking" ? (
                <LoaderCircle className="size-4 shrink-0 animate-spin text-brand-600" aria-label={i.state === "shrinking" ? "Reducing size" : "Uploading"} />
              ) : i.state === "done" || i.state === "local" ? (
                <CircleCheck className="size-4 shrink-0 text-emerald-600" aria-label="Attached" />
              ) : i.file.size <= limit.bytes && i.error?.startsWith("Upload failed") ? (
                <button type="button" onClick={() => retry(i)} className="cursor-pointer rounded p-0.5 text-rose-600 hover:bg-rose-50" aria-label={`Retry ${i.name}`}>
                  <RotateCw className="size-3.5" aria-hidden />
                </button>
              ) : (
                <TriangleAlert className="size-4 shrink-0" aria-hidden />
              )}
              <button
                type="button"
                onClick={() => setItems((cur) => cur.filter((x) => x.id !== i.id))}
                className="cursor-pointer rounded p-0.5 text-stone-400 hover:bg-stone-100 hover:text-rose-600"
                aria-label={`Remove ${i.name}`}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {busy ? <p className="text-xs text-stone-500">{copy.busy}</p> : null}
      {note || error ? <p className="text-xs font-medium text-rose-600">{note ?? error}</p> : null}
    </div>
  );
}
