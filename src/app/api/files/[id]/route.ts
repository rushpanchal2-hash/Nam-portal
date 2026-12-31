import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { attachments, submissions } from "@/db/schema";
import { AuthError, requireActionUser } from "@/lib/dal";
import { fileResponse } from "@/lib/file-response";
import { canViewSubmission } from "@/server/submissions";

/** Every attachment download is permission-checked against the submission it belongs to. */
export async function GET(request: Request, ctx: RouteContext<"/api/files/[id]">) {
  try {
    const user = await requireActionUser();
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });

    const [row] = await db
      .select({ file: attachments, module: submissions.module, branchUserId: submissions.branchUserId, amReviewerId: submissions.amReviewerId, rmReviewerId: submissions.rmReviewerId, hoReviewerId: submissions.hoReviewerId })
      .from(attachments)
      .innerJoin(submissions, eq(submissions.id, attachments.submissionId))
      .where(eq(attachments.id, id))
      .limit(1);
    // Same 404 for "missing" and "not yours" so ids can't be probed.
    if (!row || !(await canViewSubmission(user, row))) return new Response("Not found", { status: 404 });

    return await fileResponse(request, row.file);
  } catch (e) {
    if (e instanceof AuthError) return new Response("Unauthorized", { status: 401 });
    console.error(e);
    return new Response("Not found", { status: 404 });
  }
}
