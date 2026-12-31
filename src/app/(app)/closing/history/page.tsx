import Link from "next/link";
import { listClosingHistory } from "@/server/closing-actions";

const STATUS_BADGE: Record<string, string> = {
  pending_area_manager: "bg-amber-100 text-amber-900",
  approved: "bg-emerald-100 text-emerald-900",
  rejected: "bg-rose-100 text-rose-900",
};

export default async function ClosingHistoryPage() {
  const rows = await listClosingHistory();

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Branch Accounting Closing History</h1>
          <p className="text-sm text-stone-600">
            Scoped to your branch mapping. Approved entries are permanently locked.
          </p>
        </div>
        <Link
          href="/closing"
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          New Closing Entry
        </Link>
      </div>

      <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
        <table className="min-w-full divide-y divide-stone-200 text-sm">
          <thead className="bg-stone-50 text-left font-semibold text-stone-700">
            <tr>
              <th className="px-4 py-3">Date</th>
              <th className="px-4 py-3">Entry #</th>
              <th className="px-4 py-3 text-right">Collection (₹)</th>
              <th className="px-4 py-3 text-right">Denomination Total (₹)</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Remarks</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                  No daily closing entries found for your mapped branches.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td className="px-4 py-3 font-medium">{row.closingDate}</td>
                  <td className="px-4 py-3">{row.entrySeq}</td>
                  <td className="px-4 py-3 text-right tabular">
                    ₹{Number(row.collectionAmount).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3 text-right tabular">
                    ₹{Number(row.denomTotal).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_BADGE[row.status] ?? "bg-stone-100 text-stone-800"
                      }`}
                    >
                      {row.status === "approved"
                        ? "Approved (Locked)"
                        : row.status === "rejected"
                          ? "Rejected"
                          : "Pending Area Manager"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-stone-600">{row.remarks ?? "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
