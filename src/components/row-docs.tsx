"use client";

import { useId, useRef } from "react";
import { Download, Eye, FileText, ImageIcon, Paperclip } from "lucide-react";
import type { RowFile } from "@/server/submissions";
import { cn } from "./ui";

const iconBtn =
  "inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-semibold text-stone-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600";

/**
 * Claim PDF and uploaded bills, right on the row: view the claim document, download it as PDF,
 * and open or download each bill without leaving the list.
 */
export function RowDocs({ id, code, files }: { id: string; code: string; files: RowFile[] }) {
  const menuId = `bills-${useId()}`;
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const openMenu = () => {
    const b = btn.current?.getBoundingClientRect();
    const m = menu.current;
    if (!b || !m) return;
    m.showPopover();
    const w = m.offsetWidth;
    const left = Math.max(8, Math.min(b.left, document.documentElement.clientWidth - w - 8));
    const below = b.bottom + 6 + m.offsetHeight < window.innerHeight;
    m.style.left = `${left}px`;
    m.style.top = `${below ? b.bottom + 6 : b.top - 6 - m.offsetHeight}px`;
  };

  return (
    <div className="flex items-center gap-1.5">
      <a href={`/api/submissions/${id}/pdf`} target="_blank" rel="noopener" className={iconBtn} title={`View ${code} as PDF`}>
        <FileText className="size-3.5" aria-hidden />
        PDF
      </a>
      <a href={`/api/submissions/${id}/pdf?download=1`} download className={cn(iconBtn, "px-2")} title={`Download ${code} as PDF`} aria-label={`Download ${code} as PDF`}>
        <Download className="size-3.5" aria-hidden />
      </a>
      {files.length ? (
        <>
          <button
            ref={btn}
            type="button"
            className={cn(iconBtn, "px-2")}
            aria-haspopup="true"
            aria-controls={menuId}
            aria-label={`${files.length} ${files.length === 1 ? "bill" : "bills"} attached to ${code}`}
            title={`${files.length} ${files.length === 1 ? "bill" : "bills"} attached`}
            onClick={() => (menu.current?.matches(":popover-open") ? menu.current.hidePopover() : openMenu())}
          >
            <Paperclip className="size-3.5" aria-hidden />
            {files.length}
          </button>
          <div
            ref={menu}
            id={menuId}
            popover="auto"
            className="m-0 w-72 rounded-xl border border-stone-200 bg-white p-1.5 text-left shadow-[0_18px_40px_-18px_rgb(43_23_20/0.45)]"
          >
            <p className="px-2.5 pb-1.5 pt-1 text-xs font-semibold text-stone-500">Bills for {code}</p>
            <ul>
              {files.map((f) => (
                <li key={f.id} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-stone-50">
                  {f.mimeType === "application/pdf" ? (
                    <FileText className="size-4 shrink-0 text-brand-600" aria-hidden />
                  ) : (
                    <ImageIcon className="size-4 shrink-0 text-brand-600" aria-hidden />
                  )}
                  <span className="min-w-0 flex-1 truncate text-sm text-stone-800" title={f.name}>
                    {f.name}
                  </span>
                  <a href={`/api/files/${f.id}`} target="_blank" rel="noopener" className="rounded-md p-1 text-stone-500 hover:bg-white hover:text-brand-700" aria-label={`Open ${f.name}`} title="Open">
                    <Eye className="size-4" aria-hidden />
                  </a>
                  <a href={`/api/files/${f.id}?download=1`} className="rounded-md p-1 text-stone-500 hover:bg-white hover:text-brand-700" aria-label={`Download ${f.name}`} title="Download">
                    <Download className="size-4" aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </>
      ) : null}
    </div>
  );
}
