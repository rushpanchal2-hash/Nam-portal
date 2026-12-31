import { connection } from "next/server";
import { canUseModule } from "@/lib/access";
import { audit } from "@/lib/audit";
import { AuthError, requireActionUser, ROLES } from "@/lib/dal";
import { todayKey } from "@/lib/format";
import { buildAgreementsWorkbook, parseAgreementFilters } from "@/server/agreements";

/** The Rent Agreements list as Excel, with the page's filters. Managers get their own branches only. */
export async function GET(request: Request) {
  await connection();
  try {
    const user = await requireActionUser(ROLES.reviewers);
    if (!canUseModule(user, "rent")) return new Response("You do not handle Rent.", { status: 403 });
    const filters = parseAgreementFilters(Object.fromEntries(new URL(request.url).searchParams));
    const { buffer, count } = await buildAgreementsWorkbook(user, filters);
    await audit({ actor: user, action: "report.exported", details: { module: "rent", agreement: true, rows: count } });
    return new Response(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="crm_portal_rent_agreements_${todayKey()}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (e) {
    if (e instanceof AuthError) return new Response(e.message, { status: 403 });
    console.error(e);
    return new Response("Could not build the Excel file.", { status: 500 });
  }
}
