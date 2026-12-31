/**
 * Browser-only: shrinks a PDF bill to fit the upload limit by redrawing each page as a JPEG and
 * rebuilding the PDF. Text becomes part of the picture, which is fine for scanned bills.
 * Both libraries load on demand, so they cost nothing until someone attaches a large PDF.
 */

/** Each step trades sharpness for size: render scale (1 = 72 dpi) and JPEG quality. */
const STEPS: [number, number][] = [
  [1.6, 0.72],
  [1.4, 0.62],
  [1.2, 0.55],
  [1.0, 0.5],
  [0.85, 0.45],
  [0.7, 0.4],
];

let worker: Worker | null = null;

export async function compressPdf(file: File, maxBytes: number, maxPages = 15): Promise<File | null> {
  const pdfjs = await import("pdfjs-dist");
  const { PDFDocument } = await import("pdf-lib");
  if (!worker) {
    worker = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
    pdfjs.GlobalWorkerOptions.workerPort = worker;
  }

  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const doc = await task.promise;
    if (doc.numPages > maxPages) return null;
    const pages = await Promise.all(Array.from({ length: doc.numPages }, (_, i) => doc.getPage(i + 1)));

    for (const [scale, quality] of STEPS) {
      const out = await PDFDocument.create();
      for (const page of pages) {
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) return null;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, viewport }).promise;
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", quality));
        if (!blob) return null;
        const img = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        // Keep the page's printed size; only the pixels inside get smaller.
        const { width, height } = page.getViewport({ scale: 1 });
        out.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height });
      }
      const bytes = await out.save({ useObjectStreams: true });
      if (bytes.byteLength <= maxBytes) return new File([bytes as BlobPart], file.name, { type: "application/pdf" });
    }
    return null;
  } finally {
    await task.destroy();
  }
}
