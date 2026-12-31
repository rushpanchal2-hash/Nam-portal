import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FileSpreadsheet, Upload } from "lucide-react";
import { FilterBar } from "@/components/filter-bar";
import { LockBanner } from "@/components/lock-banner";
import { AgreementArt } from "@/components/page-art";
import { Pager } from "@/components/pager";
import { Alert, buttonClass, Card, CardHeader, PageHeader, PageSkeleton } from "@/components/ui";
import { canUseModule } from "@/lib/access";
import { AGREEMENT_STATE_LABEL } from "@/lib/constants";
import { requireUser } from "@/lib/dal";
import { hasAnyFilter, type SearchParams } from "@/lib/filters";
import { formatDate, formatMonthKey, monthKeyOf } from "@/lib/format";
import { isFieldRole } from "@/lib/review";
import type { SessionUser } from "@/lib/session";
import { AGREEMENT_PAGE_SIZE, getAgreementLock, getAgreementQueue, getAgreements, parseAgreementFilters } from "@/server/agreements";
import { branchFilterSelects } from "@/server/submissions";
import { AgreementForm } from "./agreement-form";
import { AgreementTable } from "./agreement-table";

export const metadata: Metadata = { title: "Rent Agreements" };

export default function RentAgreementsPage(props: PageProps<"/rent-agreements">) {
  return (
    <Suspense fallback={<PageSkeleton label="Loading rent agreements" />}>
      <Content {...props} />
    </Suspense>
  );
}

async function Content({ searchParams }: PageProps<"/rent-agreements">) {
  const [user, sp] = await Promise.all([requireUser(), searchParams]);
  if (!canUseModule(user, "rent")) redirect("/dashboard");
  return user.role === "branch" ? <BranchView user={user} /> : <ReviewerView user={user} sp={sp} />;
}

/** A branch: where its agreement stands, the upload form, and everything it uploaded before. */
async function BranchView({ user }: { user: SessionUser }) {
  const [{ rows }, lock] = await Promise.all([getAgreements(user, {}), getAgreementLock(user.id)]);
  const latest = rows[0];
  const current = rows.find((a) => a.state === "active" || a.state === "expiring" || a.state === "expired");
  const monthKey = monthKeyOf(new Date());

  return (
    <>
      <PageHeader art={<AgreementArt />} title="Rent agreement" description="Upload it once, then again only when it is renewed or changed. Head Office approves each upload." />
      {latest?.state === "rejected" ? (
        <Alert tone="error" title="Head Office rejected your last upload" className="mb-6">
          {latest.remarks ? `“${latest.remarks}” ` : ""}Upload the corrected agreement below.
        </Alert>
      ) : latest?.state === "pending" ? (
        <Alert tone="info" className="mb-6">
          Your agreement is with Head Office for approval. Only one upload is allowed per month, so if this one is wrong, ask them to reject it and you can upload the right one.
        </Alert>
      ) : lock.permissionId ? (
        <Alert tone="success" className="mb-6">
          Head Office allowed one more upload in {formatMonthKey(monthKey)}.
        </Alert>
      ) : current?.state === "expiring" || current?.state === "expired" ? (
        <Alert tone={current.state === "expired" ? "error" : "warning"} className="mb-6">
          Your rent agreement {current.state === "expired" ? "expired" : "expires"} on <b className="font-semibold">{formatDate(current.expiresOn)}</b>. Upload the renewed one once you have it.
        </Alert>
      ) : null}
      {lock.canUpload ? (
        <AgreementForm
          title={rows.length ? "Upload a new agreement" : "Upload your agreement"}
          description={current ? "Only when it is renewed or something in it changed." : "The signed agreement as one PDF, with its period and expiry date."}
        />
      ) : lock.waiting ? null : (
        <LockBanner agreement module="rent" monthKey={monthKey} permission={lock.permission} remarks={lock.remarks} />
      )}
      <Card className="mt-6">
        <CardHeader title="Your agreements" />
        <AgreementTable rows={rows} showBranch={false} empty={{ title: "Nothing uploaded yet" }} />
      </Card>
    </>
  );
}

/** Head Office decides and can upload; Area and Regional Managers only see their own branches. */
async function ReviewerView({ user, sp }: { user: SessionUser; sp: SearchParams }) {
  const field = isFieldRole(user.role);
  const f = parseAgreementFilters(sp);
  const wanted = Number.parseInt(String(sp.page ?? "1"), 10);
  const [queue, { rows, count, page, pages }, placeSelects] = await Promise.all([
    field ? [] : getAgreementQueue(user),
    getAgreements(user, f, Number.isFinite(wanted) ? wanted : 1),
    branchFilterSelects(user),
  ]);
  const exportQuery = new URLSearchParams(Object.entries({ q: f.q, state: f.state, branch: f.branchId, cluster: f.clusterId }).filter((e): e is [string, string] => !!e[1]));

  return (
    <>
      <PageHeader
        art={<AgreementArt />}
        title="Rent agreements"
        description={field ? "The rent agreements of your branches and when they expire." : "Approve what branches upload, and see which agreements are about to expire."}
        actions={
          <>
            {field ? null : (
              <Link href="/rent-agreements/new" className={buttonClass("primary")}>
                <Upload className="size-4" aria-hidden /> Upload for a branch
              </Link>
            )}
            <a href={`/api/reports/rent-agreements?${exportQuery}`} download className={buttonClass("secondary")} title="Follows the filters below">
              <FileSpreadsheet className="size-4 text-emerald-700" aria-hidden /> Download Excel
            </a>
          </>
        }
      />
      {field ? null : (
        <Card className="mb-6">
          <CardHeader title={`${queue.length} waiting for approval`} description="Open the PDF and check the period and expiry date before you approve." />
          <AgreementTable rows={queue} reviewable empty={{ title: "All caught up", description: "No rent agreements are waiting for you." }} />
        </Card>
      )}
      <FilterBar
        className="mb-5"
        search="Search branch"
        selects={[
          { param: "state", label: "Status", all: "All statuses", options: Object.entries(AGREEMENT_STATE_LABEL).map(([value, label]) => ({ value, label })), width: "min-w-44" },
          ...placeSelects,
        ]}
        total={count}
        noun={count === 1 ? "agreement" : "agreements"}
      />
      <Card>
        <AgreementTable
          rows={rows}
          empty={hasAnyFilter(f) ? { title: "Nothing matches these filters", description: "Clear a filter to see every agreement." } : { title: "No agreements yet", description: "Agreements appear here once they are uploaded." }}
        />
        <Pager path="/rent-agreements" sp={sp} page={page} pages={pages} count={count} size={AGREEMENT_PAGE_SIZE} />
      </Card>
    </>
  );
}
