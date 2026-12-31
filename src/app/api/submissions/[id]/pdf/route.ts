import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attachments } from "@/db/schema";
import { AuthError, requireActionUser } from "@/lib/dal";
import { readStored } from "@/lib/storage";
import { buildClaimPdf } from "@/server/claim-pdf";
import { getSubmissionDetail } from "@/server/submissions";

export const maxDuration = 60;

/**
 * The claim report as a PDF. For Petty Cash every bill is merged in after the report, so Head Office
 * gets one consolidated file. `?download=1` saves it instead of opening it.
 */
export async function GET(request: Request, ctx: RouteContext<"/api/submissions/[id]/pdf">) {
  try {
    const user = await requireActionUser();
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
    // getSubmissionDetail applies the same view rules as the claim page; "not yours" reads as missing.
    const s = await getSubmissionDetail(user, id);
    if (!s) return new Response("Not found", { status: 404 });

    let bills: { name: string; mimeType: string; bytes: Uint8Array | null }[] | undefined;
    if (s.module === "petty_cash") {
      const rows = await db
        .select({ name: attachments.originalName, mimeType: attachments.mimeType, key: attachments.storageKey })
        .from(attachments)
        .where(eq(attachments.submissionId, id))
        .orderBy(asc(attachments.createdAt), asc(attachments.id));
      bills = await Promise.all(rows.map(async (r) => ({ name: r.name, mimeType: r.mimeType, bytes: await readStored(r.key).catch(() => null) })));
    }

    const bytes = await buildClaimPdf(s, { generatedBy: user.username, bills });
    const download = new URL(request.url).searchParams.get("download") === "1";
    const name = encodeURIComponent(`${s.code}.pdf`);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${name}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; object-src 'self'",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return new Response("Unauthorized", { status: 401 });
    console.error(e);
    return new Response("Could not build the PDF", { status: 500 });
  }
}
