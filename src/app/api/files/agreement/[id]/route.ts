import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { rentAgreements } from "@/db/schema";
import { AuthError, requireActionUser } from "@/lib/dal";
import { fileResponse } from "@/lib/file-response";
import { canViewSubmission } from "@/server/submissions";

/** A rent agreement PDF, for the people who may see that branch's Rent claims. */
export async function GET(request: Request, ctx: RouteContext<"/api/files/agreement/[id]">) {
  try {
    const user = await requireActionUser();
    const { id } = await ctx.params;
    if (!z.uuid().safeParse(id).success) return new Response("Not found", { status: 404 });
    const [a] = await db.select().from(rentAgreements).where(eq(rentAgreements.id, id));
    // Same 404 for "missing" and "not yours" so ids can't be probed.
    if (!a || !(await canViewSubmission(user, { module: "rent", branchUserId: a.branchUserId, amReviewerId: null, rmReviewerId: null, hoReviewerId: null }))) {
      return new Response("Not found", { status: 404 });
    }
    return await fileResponse(request, { storageKey: a.storageKey, originalName: a.originalName, mimeType: "application/pdf" });
  } catch (e) {
    if (e instanceof AuthError) return new Response("Unauthorized", { status: 401 });
    console.error(e);
    return new Response("Not found", { status: 404 });
  }
}
