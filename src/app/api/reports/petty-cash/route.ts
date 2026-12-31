import { connection } from "next/server";
import { z } from "zod";
import { canUseModule } from "@/lib/access";
import { audit } from "@/lib/audit";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { periodSlug, parsePeriod } from "@/lib/period";
import { buildPettyCashWorkbook } from "@/server/petty-cash-export";

const query = z.object({
  scope: z.enum(["approved", "open"]).default("open"),
  cluster: z.uuid().optional(),
  branch: z.uuid().optional(),
});

/** Petty Cash workbook for Head Office: every head and item in form order, branch by branch. */
export async function GET(request: Request) {
  await connection();
  try {
    const user = await requireActionUser(ROLES.reviewers);
    if (!canUseModule(user, "petty_cash")) return new Response("You do not handle Petty Cash.", { status: 403 });
    const sp = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = query.safeParse({ scope: sp.scope, cluster: sp.cluster, branch: sp.branch });
    if (!parsed.success) return new Response("Invalid export parameters.", { status: 400 });
    const period = parsePeriod(sp);
    const { buffer, claims, branches } = await buildPettyCashWorkbook(user, {
      period,
      scope: parsed.data.scope,
      clusterId: parsed.data.cluster,
      branchId: parsed.data.branch,
    });
    await audit({ actor: user, action: "report.exported", details: { module: "petty_cash", period, rows: claims, branches, scope: parsed.data.scope } });
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="crm_portal_petty_cash_${parsed.data.scope === "approved" ? "approved" : "all"}_${periodSlug(period)}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return new Response(e.message, { status: 403 });
    console.error(e);
    return new Response("Could not build the workbook.", { status: 500 });
  }
}
