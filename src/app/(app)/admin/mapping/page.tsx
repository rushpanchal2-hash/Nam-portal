import { Suspense } from "react";
import { MappingArt } from "@/components/page-art";
import type { Metadata } from "next";
import Link from "next/link";
import {
  Alert,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  PageSkeleton,
  Table,
  Td,
  Th,
  cn,
} from "@/components/ui";
import { requireUser, ROLES } from "@/lib/dal";
import { formatDateTime } from "@/lib/format";
import { getMappingData } from "@/server/admin";
import { MappingForm, RemoveMappingButton, RemoveRmMappingButton, RmMappingForm } from "./mapping-form";

export const metadata: Metadata = { title: "Branch mapping" };

export default function MappingPage(props: PageProps<"/admin/mapping">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: PageProps<"/admin/mapping">) {
  const [sp] = await Promise.all([searchParams, requireUser(ROLES.managers)]);
  const rmTab = sp.view === "rm";
  const { branches, areaManagers, regionalManagers, mappings, rmMappings } = await getMappingData();
  const rmOf = new Map(rmMappings.map((m) => [m.areaManagerId, m.regionalManagerName]));
  const noRm = areaManagers.filter((a) => !rmOf.has(a.id));
  const mapped = new Set(mappings.map((m) => m.branchUserId));
  const unmapped = branches.filter((b) => !mapped.has(b.id));
  const branchCount = (amId: string) => {
    const n = mappings.filter((m) => m.areaManagerId === amId).length;
    return `${n} ${n === 1 ? "branch" : "branches"}`;
  };

  return (
    <>
      <PageHeader
        art={<MappingArt />}
        title="Branch mapping"
        description="Branches report to an Area Manager, and Area Managers to a Regional Manager. A Regional Manager sees every branch of their Area Managers."
      />
      <nav aria-label="Mapping type" className="mb-6 grid gap-1 rounded-xl bg-white p-1 shadow-sm ring-1 ring-stone-900/[0.06] sm:inline-grid sm:grid-cols-2">
        {[
          { href: "/admin/mapping" as const, label: "AM mapping", left: unmapped.length, on: !rmTab },
          { href: "/admin/mapping?view=rm" as const, label: "RM mapping", left: noRm.length, on: rmTab },
        ].map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.on ? "page" : undefined}
            className={cn("flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors", t.on ? "bg-ink text-white" : "text-stone-600 hover:bg-stone-100")}
          >
            {t.label}
            {t.left ? <span className="whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">{t.left} not mapped</span> : null}
          </Link>
        ))}
      </nav>
      {rmTab ? (
        <>
          {!regionalManagers.length ? (
            <Alert tone="warning" className="mb-6">
              No Regional Manager added yet. Add one on{" "}
              <Link href="/admin/users" className="font-semibold underline underline-offset-2">
                Users &amp; Roles
              </Link>{" "}
              with the Regional Manager role, then map Area Managers here.
            </Alert>
          ) : null}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <Card className="h-fit p-5">
              <h3 className="mb-4 text-base font-semibold">Assign or change</h3>
              <RmMappingForm areaManagers={areaManagers} regionalManagers={regionalManagers} current={Object.fromEntries(rmMappings.map((m) => [m.areaManagerId, m.regionalManagerId]))} />
              {regionalManagers.length && noRm.length ? (
                <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">Not mapped yet: {noRm.map((a) => a.username).join(", ")}</p>
              ) : null}
              <p className="mt-4 text-xs text-stone-500">Moving an Area Manager also moves their waiting claims to the new Regional Manager. Past decisions keep the name of who made them.</p>
            </Card>
            <Card>
              <CardHeader title="Current mappings" description={`${rmMappings.length} of ${areaManagers.length} ${areaManagers.length === 1 ? "Area Manager" : "Area Managers"} mapped`} />
              {rmMappings.length ? (
                <ul className="divide-y divide-stone-100">
                  {rmMappings.map((m) => (
                    <li key={m.areaManagerId} className="flex items-center gap-3 px-4 py-3.5 sm:px-6">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-stone-900">{m.areaManagerName}</p>
                        <p className="truncate text-sm text-stone-600">
                          <span className="text-stone-400">RM</span> {m.regionalManagerName}
                          <span className="text-stone-400">
                            {" · "}
                            {branchCount(m.areaManagerId)}
                          </span>
                        </p>
                        <p className="mt-0.5 truncate text-xs text-stone-400">
                          {formatDateTime(m.updatedAt)}
                          {m.updatedBy ? ` · ${m.updatedBy}` : ""}
                        </p>
                      </div>
                      <RemoveRmMappingButton areaManagerId={m.areaManagerId} areaManagerName={m.areaManagerName} />
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="No mappings yet" description="Add users with the Regional Manager role first, then put Area Managers under them here." />
              )}
            </Card>
          </div>
        </>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
          <Card className="h-fit p-5">
            <h2 className="mb-4 text-base font-semibold">Assign or change</h2>
            <MappingForm
              branches={branches}
              areaManagers={areaManagers}
              current={Object.fromEntries(
                mappings.map((m) => [m.branchUserId, m.areaManagerId]),
              )}
            />
            {unmapped.length ? (
              <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
                Not mapped yet: {unmapped.map((b) => b.username).join(", ")}
              </p>
            ) : null}
          </Card>
          <Card>
            <CardHeader
              title="Current mappings"
              description={`${mappings.length} of ${branches.length} ${branches.length === 1 ? "branch" : "branches"} mapped`}
            />
            {mappings.length ? (
              <>
                <ul className="divide-y divide-stone-100 md:hidden">
                  {mappings.map((m) => (
                    <li
                      key={m.branchUserId}
                      className="flex items-center gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-stone-900">
                          {m.branchName}
                        </p>
                        <p className="truncate text-sm text-stone-600">
                          <span className="text-stone-400">AM</span>{" "}
                          {m.areaManagerName}
                          {rmOf.has(m.areaManagerId) ? (
                            <>
                              {" · "}
                              <span className="text-stone-400">RM</span> {rmOf.get(m.areaManagerId)}
                            </>
                          ) : null}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-stone-400">
                          {formatDateTime(m.updatedAt)}
                          {m.updatedBy ? ` · ${m.updatedBy}` : ""}
                        </p>
                      </div>
                      <RemoveMappingButton
                        branchUserId={m.branchUserId}
                        branchName={m.branchName}
                      />
                    </li>
                  ))}
                </ul>
                <Table className="hidden md:block">
                  <thead>
                    <tr>
                      <Th>Branch</Th>
                      <Th>Area Manager</Th>
                      <Th>Updated</Th>
                      <Th className="w-[1%]" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {mappings.map((m) => (
                      <tr key={m.branchUserId}>
                        <Td className="font-medium text-stone-900">
                          {m.branchName}
                        </Td>
                        <Td>
                          {m.areaManagerName}
                          {rmOf.has(m.areaManagerId) ? <span className="block text-xs text-stone-500">RM {rmOf.get(m.areaManagerId)}</span> : null}
                        </Td>
                        <Td className="text-xs text-stone-500">
                          {formatDateTime(m.updatedAt)}
                          {m.updatedBy ? ` · ${m.updatedBy}` : ""}
                        </Td>
                        <Td>
                          <RemoveMappingButton
                            branchUserId={m.branchUserId}
                            branchName={m.branchName}
                          />
                        </Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </>
            ) : (
              <EmptyState
                title="No mappings yet"
                description="Approve users with the Branch and Area Manager roles first, then map them here."
              />
            )}
          </Card>
        </div>
      )}
    </>
  );
}
