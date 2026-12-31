import { NextResponse } from "next/server";
import * as XLSX from "xlsx";

declare function getSessionUser(req: Request): Promise<{ role?: string } | null>;
declare function fetchExportRowsFromUrl(params: URLSearchParams): Promise<
  Array<{
    collection_date: string;
    branch_name: string;
    area: string;
    status: string;
    total_amount: number;
    d500?: number;
    d100?: number;
    d50?: number;
    d20?: number;
    d10?: number;
    d5?: number;
    d2?: number;
    d1?: number;
    receipt_count?: number;
    approved_at?: string | null;
  }>
>;

export async function GET(req: Request) {
  const session = await getSessionUser(req);
  if (!session || session.role !== "HEAD_OFFICE") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rows = await fetchExportRowsFromUrl(new URL(req.url).searchParams);

  const sheetData = rows.map((r) => ({
    Date: r.collection_date,
    "Branch Name": r.branch_name,
    Area: r.area,
    Status: r.status,
    "Total Amount (INR)": r.total_amount,
    "₹500": r.d500 ?? 0,
    "₹100": r.d100 ?? 0,
    "₹50": r.d50 ?? 0,
    "₹20": r.d20 ?? 0,
    "₹10": r.d10 ?? 0,
    "₹5": r.d5 ?? 0,
    "₹2": r.d2 ?? 0,
    "₹1": r.d1 ?? 0,
    "Receipt Count": r.receipt_count ?? 0,
    "Approved At": r.approved_at ?? "",
  }));

  const workbook = XLSX.utils.book_new();
  const worksheet = XLSX.utils.json_to_sheet(sheetData);
  XLSX.utils.book_append_sheet(workbook, worksheet, "Daily Collections");

  const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

  return new NextResponse(buffer, {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="collection-one-report.xlsx"',
    },
  });
}
