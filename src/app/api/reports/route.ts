import { connection } from "next/server";
import { z } from "zod";
import { canUseModule } from "@/lib/access";
import { audit } from "@/lib/audit";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { parsePeriod, periodSlug } from "@/lib/period";
import { buildApprovedReportXlsx } from "@/server/reports";

const query = z.object({
  module: z.enum(["petty_cash", "rent"]),
});

export async function GET(request: Request) {
  // Always per-request: never prerender this at build time.
  await connection();
  try {
    const user = await requireActionUser(ROLES.managers);
    const sp = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = query.safeParse({ module: sp.module });
    if (!parsed.success) return new Response("Invalid report parameters.", { status: 400 });
    const { module } = parsed.data;
    const period = parsePeriod(sp);
    if (!canUseModule(user, module)) return new Response("You do not handle this module.", { status: 403 });
    const { buffer, count } = await buildApprovedReportXlsx(module, period);
    await audit({ actor: user, action: "report.exported", details: { module, period, rows: count } });
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="crm_portal_${module}_approved_${periodSlug(period)}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return new Response(e.message, { status: 403 });
    console.error(e);
    return new Response("Could not build the report.", { status: 500 });
  }
}
