import { NextRequest, NextResponse } from "next/server";
import { getBranchClosingSummary } from "@/server/closing-summary";

export async function GET(req: NextRequest) {
  const fromDate = req.nextUrl.searchParams.get("fromDate") ?? undefined;
  const toDate = req.nextUrl.searchParams.get("toDate") ?? undefined;
  const summary = await getBranchClosingSummary({ fromDate, toDate });
  return NextResponse.json({
    module: "branch_accounting_closing",
    summary,
  });
}
