import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PettyCashArt } from "@/components/page-art";
import { Alert, Card, CardHeader, EmptyState, PageHeader, PageSkeleton } from "@/components/ui";
import { canUseModule } from "@/lib/access";
import { PETTY_CASH_GROUPS, ROLE_LABEL } from "@/lib/constants";
import { requireUser, ROLES } from "@/lib/dal";
import { formatDateTime, formatINR } from "@/lib/format";
import { DEFAULT_LIMIT_KEY, itemKey } from "@/lib/review";
import { areaManagersWithoutRm, getLimitHistory, getLimits } from "@/server/limits";
import { LimitsForm } from "./limits-form";

export const metadata: Metadata = { title: "Item limits" };

export default function LimitsPage() {
  return (
    <Suspense fallback={<PageSkeleton label="Loading limits" />}>
      <Content />
    </Suspense>
  );
}

const show = (n: number | null) => (n === null ? "No limit" : formatINR(n));
const itemName = (key: string) => (key === DEFAULT_LIMIT_KEY ? "All other items" : key.slice(key.indexOf("|") + 1));

async function Content() {
  const user = await requireUser(ROLES.managers);
  if (!canUseModule(user, "petty_cash")) redirect("/dashboard");
  const [limits, history, noRm] = await Promise.all([getLimits(), getLimitHistory(), areaManagersWithoutRm()]);
  const groups = PETTY_CASH_GROUPS.map((g) => ({ slNo: g.slNo, head: g.head, items: g.subHeads.map((s) => ({ key: itemKey(g.head, s), name: s })) }));

  return (
    <>
      <PageHeader
        art={<PettyCashArt />}
        title="Petty Cash item limits"
        description="When any one item on a claim is above its limit, the whole claim goes to the Regional Manager instead of the Area Manager. Exactly the limit still goes to the Area Manager."
      />
      {limits.size && noRm ? (
        <Alert tone="warning" className="mb-6">
          {noRm} Area {noRm === 1 ? "Manager has" : "Managers have"} no Regional Manager yet. Claims over a limit from their branches will wait until you map them on{" "}
          <Link href="/admin/mapping?view=rm" className="font-semibold underline underline-offset-2">
            Branch Mapping
          </Link>
          .
        </Alert>
      ) : null}
      <LimitsForm groups={groups} saved={Object.fromEntries(limits)} />

      <Card className="mt-8">
        <CardHeader title="Change log" description="Who changed a limit, when, and the old and new amount. The last 50 saves." />
        {history.length ? (
          <ul className="divide-y divide-stone-100">
            {history.map((h) => (
              <li key={h.id} className="grid gap-2 px-4 py-4 sm:grid-cols-[14rem_1fr] sm:px-6">
                <div>
                  <p className="text-sm font-semibold text-ink">{h.by ?? "Unknown"}</p>
                  <p className="text-xs text-stone-500">{h.role && h.role in ROLE_LABEL ? ROLE_LABEL[h.role as keyof typeof ROLE_LABEL] : ""}</p>
                  <p className="text-xs tabular text-stone-400">{formatDateTime(h.at)}</p>
                </div>
                <ul className="space-y-1 text-sm">
                  {h.changes.map((c) => (
                    <li key={c.key} className="flex flex-wrap items-baseline justify-between gap-x-4">
                      <span className="text-stone-700">{itemName(c.key)}</span>
                      <span className="tabular text-stone-500">
                        {show(c.from)} → <b className="font-semibold text-ink">{show(c.to)}</b>
                      </span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="No changes yet" description="Every change to a limit will be listed here." />
        )}
      </Card>
    </>
  );
}
