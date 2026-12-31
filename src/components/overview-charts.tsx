"use client";

import { ErrorBoundary } from "./error-boundary";

export interface MonthlyCollectionPoint {
  key: string;
  label: string;
  totalAmount: number;
  entryCount: number;
}

interface MonthlyCollectionsChartProps {
  months?: MonthlyCollectionPoint[] | null;
  loading?: boolean;
}

function MonthlyCollectionsChartInner({
  months,
  loading = false,
}: MonthlyCollectionsChartProps) {
  if (loading) {
    return <div className="h-64 animate-pulse rounded-xl bg-slate-100" />;
  }

  if (!months?.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-300 text-sm text-slate-500">
        No collection data available for the selected period.
      </div>
    );
  }

  const firstKey = months[0]?.key ?? "N/A";
  const lastKey = months.at(-1)?.key ?? "N/A";
  const maxAmount = Math.max(
    1,
    ...months.map((m) => (Number.isFinite(m?.totalAmount) ? m.totalAmount : 0))
  );

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between text-xs text-slate-500">
        <span>Range: {firstKey} – {lastKey}</span>
        <span>Peak: ₹{maxAmount.toLocaleString("en-IN")}</span>
      </div>
      <div className="grid grid-cols-6 gap-2 items-end h-44">
        {months.map((m) => {
          const safeAmount = Math.max(0, Number(m?.totalAmount ?? 0));
          const heightPct = Math.round((safeAmount / maxAmount) * 100);
          return (
            <div key={m.key} className="flex flex-col items-center gap-1 h-full justify-end">
              <div
                className="w-full rounded-t bg-slate-900 transition-all"
                style={{ height: `${heightPct}%` }}
                title={`${m.label}: ₹${safeAmount.toLocaleString("en-IN")}`}
              />
              <span className="text-[11px] text-slate-600 truncate w-full text-center">
                {m.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function MonthlyCollectionsChart(props: MonthlyCollectionsChartProps) {
  return (
    <ErrorBoundary>
      <MonthlyCollectionsChartInner {...props} />
    </ErrorBoundary>
  );
}
