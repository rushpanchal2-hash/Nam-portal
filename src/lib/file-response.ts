import "server-only";
import { readStored } from "./storage";

/** A stored file for the browser: shown in place, or saved with ?download=1. */
export async function fileResponse(request: Request, file: { storageKey: string; originalName: string; mimeType: string }) {
  const bytes = await readStored(file.storageKey);
  const download = new URL(request.url).searchParams.get("download") === "1";
  const name = encodeURIComponent(file.originalName);
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.mimeType,
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${name}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      // Content is already verified by magic bytes; images are additionally sandboxed.
      // (Chrome refuses to render PDFs inside a sandboxed document, so PDFs get a no-script policy instead.)
      "Content-Security-Policy":
        file.mimeType === "application/pdf"
          ? "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'; frame-ancestors 'self'"
          : "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'self'; sandbox",
    },
  });
}
