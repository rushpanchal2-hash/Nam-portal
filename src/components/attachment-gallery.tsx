"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Paperclip, X } from "lucide-react";
import { Spinner } from "./loaders";
import { cn } from "./ui";

export type GalleryFile = { id: string; name: string; mimeType: string; size: number };

const isImage = (f: GalleryFile) => f.mimeType.startsWith("image/");
const isPdf = (f: GalleryFile) => f.mimeType === "application/pdf";
const url = (f: GalleryFile, download?: boolean) => `/api/files/${f.id}${download ? "?download=1" : ""}`;

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Bills as a grid of thumbnails; a click opens them in a full-screen viewer with previous and next. */
export function AttachmentGallery({ files }: { files: GalleryFile[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const current = index === null ? null : files[index];

  const open = (i: number) => {
    setIndex(i);
    setLoaded(false);
    ref.current?.showModal();
  };
  const step = useCallback(
    (d: number) => {
      setIndex((i) => (i === null ? i : (i + d + files.length) % files.length));
      setLoaded(false);
    },
    [files.length],
  );

  useEffect(() => {
    const dlg = ref.current;
    if (!dlg) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      if (e.key === "ArrowLeft") step(-1);
    };
    dlg.addEventListener("keydown", onKey);
    return () => dlg.removeEventListener("keydown", onKey);
  }, [step]);

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:p-6 2xl:grid-cols-4">
        {files.map((f, i) => (
          <li key={f.id}>
            <button
              type="button"
              onClick={() => open(i)}
              className="group block w-full cursor-zoom-in overflow-hidden rounded-xl bg-white text-left ring-1 ring-stone-200 transition-[box-shadow,transform] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-18px_rgb(20_34_43/0.5)] hover:ring-brand-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
            >
              <span className="relative grid aspect-[4/3] place-items-center overflow-hidden bg-stone-100">
                {isImage(f) ? (
                  // eslint-disable-next-line @next/next/no-img-element -- private, permission-checked files; next/image would cache them
                  <img src={url(f)} alt="" loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                ) : (
                  <span className="flex flex-col items-center gap-2 text-brand-700">
                    {isPdf(f) ? <FileText className="size-9" strokeWidth={1.5} aria-hidden /> : <Paperclip className="size-9" strokeWidth={1.5} aria-hidden />}
                    <span className="rounded-md bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{isPdf(f) ? "PDF" : "FILE"}</span>
                  </span>
                )}
              </span>
              <span className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="min-w-0 truncate text-sm font-medium text-ink group-hover:text-brand-700">{f.name}</span>
                <span className="shrink-0 text-xs tabular text-stone-400">{formatSize(f.size)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={ref}
        aria-label={current ? `Preview of ${current.name}` : "Preview"}
        onClose={() => setIndex(null)}
        onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
        className="lightbox m-0 size-full whitespace-normal max-h-none max-w-none bg-transparent p-0 backdrop:bg-[rgb(8_15_20/0.88)] backdrop:backdrop-blur-sm"
      >
        {current ? (
          <div className="pointer-events-none flex size-full flex-col">
            <div className="pointer-events-auto flex items-center gap-3 px-4 py-3 text-white sm:px-6">
              <p className="min-w-0 flex-1 truncate text-sm font-semibold">
                {current.name}
                {files.length > 1 ? <span className="ml-2 font-normal text-white/60 tabular">{index! + 1} of {files.length}</span> : null}
              </p>
              <a href={url(current)} target="_blank" rel="noopener noreferrer" className="lb-btn" title="Open in a new tab" aria-label="Open in a new tab">
                <ExternalLink className="size-4" aria-hidden />
              </a>
              <a href={url(current, true)} download className="lb-btn" title="Download" aria-label="Download">
                <Download className="size-4" aria-hidden />
              </a>
              <button type="button" onClick={() => ref.current?.close()} className="lb-btn" title="Close" aria-label="Close" autoFocus>
                <X className="size-5" aria-hidden />
              </button>
            </div>

            <div className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-4 sm:px-16">
              {!loaded && (isImage(current) || isPdf(current)) ? <Spinner className="absolute size-8 text-white/70" /> : null}
              {isImage(current) ? (
                // eslint-disable-next-line @next/next/no-img-element -- see above
                <img
                  key={current.id}
                  src={url(current)}
                  alt={current.name}
                  onLoad={() => setLoaded(true)}
                  className={cn("pointer-events-auto max-h-full max-w-full rounded-lg object-contain shadow-2xl transition-opacity duration-200", loaded ? "opacity-100" : "opacity-0")}
                />
              ) : isPdf(current) ? (
                <iframe
                  key={current.id}
                  src={url(current)}
                  title={current.name}
                  onLoad={() => setLoaded(true)}
                  className="pointer-events-auto size-full max-w-5xl rounded-lg bg-white shadow-2xl"
                />
              ) : (
                <div className="pointer-events-auto rounded-2xl bg-white p-6 text-center">
                  <p className="text-sm text-stone-600">This file can&apos;t be previewed here.</p>
                  <a href={url(current, true)} download className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700">
                    <Download className="size-4" aria-hidden /> Download it
                  </a>
                </div>
              )}

              {files.length > 1 ? (
                <>
                  <button type="button" onClick={() => step(-1)} className="lb-btn lb-nav left-2 sm:left-4" aria-label="Previous file">
                    <ChevronLeft className="size-6" aria-hidden />
                  </button>
                  <button type="button" onClick={() => step(1)} className="lb-btn lb-nav right-2 sm:right-4" aria-label="Next file">
                    <ChevronRight className="size-6" aria-hidden />
                  </button>
                </>
              ) : null}
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
