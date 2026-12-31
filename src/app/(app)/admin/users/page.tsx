import { Suspense } from "react";
import { TeamArt } from "@/components/page-art";
import type { Metadata } from "next";
import { CountUp } from "@/components/count-up";
import { FilterBar } from "@/components/filter-bar";
import {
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
import type { Role } from "@/db/schema";
import { parseDateRange } from "@/lib/filters";
import { UserStatusBadge } from "@/components/status-badge";
import { ROLE_LABEL, USER_STATUS_LABEL } from "@/lib/constants";
import { requireUser, ROLES } from "@/lib/dal";
import { formatDateTime } from "@/lib/format";
import { listUsers } from "@/server/admin";
import { AddUser } from "./add-user";
import { ImportUsers } from "./import-users";
import { ModuleAccess } from "./module-access";
import { UserRowActions } from "./user-row-actions";

// Server actions on this page (bulk CSV import) may take a few seconds.
export const maxDuration = 60;

export const metadata: Metadata = { title: "Users & roles" };

export default function UsersPage(props: PageProps<"/admin/users">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content {...props} />
    </Suspense>
  );
}

const ROLE_PILL: Record<Role, string> = {
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  branch: "bg-stone-100 text-stone-700 ring-stone-200",
  area_manager: "bg-sky-50 text-sky-800 ring-sky-200",
  regional_manager: "bg-violet-50 text-violet-800 ring-violet-200",
  head_office: "bg-brand-50 text-brand-800 ring-brand-200",
  admin: "bg-ink text-white ring-ink",
};
const dayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

async function Content({ searchParams }: PageProps<"/admin/users">) {
  const [me, sp, all] = await Promise.all([
    requireUser(ROLES.managers),
    searchParams,
    listUsers(),
  ]);
  const one = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v[0] : v;
  const q = one(sp.q)?.trim().toLowerCase();
  const role = one(sp.role);
  const status = one(sp.status);
  const { from, to } = parseDateRange(sp);
  const list = all.filter((u) => {
    if (
      q &&
      !u.username.toLowerCase().includes(q) &&
      !u.email.toLowerCase().includes(q)
    )
      return false;
    if (role && u.role !== role) return false;
    if (status && u.status !== status) return false;
    const joined = dayKey.format(u.createdAt);
    if (from && joined < from) return false;
    if (to && joined > to) return false;
    return true;
  });
  const pending = all.filter((u) => u.status === "pending").length;
  const counts = [
    { label: "Total users", n: all.length, tone: "bg-brand-600" },
    { label: "Waiting for approval", n: pending, tone: "bg-amber-500" },
    {
      label: "Area Managers",
      n: all.filter((u) => u.role === "area_manager").length,
      tone: "bg-sky-600",
    },
    {
      label: "Branch",
      all: "All branches",
      n: all.filter((u) => u.role === "branch").length,
      tone: "bg-stone-500",
    },
  ];

  return (
    <>
      <PageHeader
        art={<TeamArt />}
        title="Users & roles"
        description="Add people, assign roles, disable accounts and reset passwords."
        actions={
          <div className="flex flex-wrap gap-2">
            <ImportUsers />
            <AddUser canGrantAdmin={me.role === "admin"} />
          </div>
        }
      />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 stagger">
        {counts.map((c) => (
          <Card key={c.label} className="relative overflow-hidden p-4">
            <span
              aria-hidden
              className={cn("absolute inset-y-0 left-0 w-1", c.tone)}
            />
            <p className="text-sm font-medium text-stone-500">{c.label}</p>
            <p className="mt-1 font-display text-3xl font-extrabold text-ink">
              <CountUp value={c.n} />
            </p>
          </Card>
        ))}
      </div>
      <FilterBar
        dates
        className="mb-5"
        search="Search username or email"
        selects={[
          {
            param: "role",
            label: "Role",
            options: Object.entries(ROLE_LABEL).map(([value, label]) => ({
              value,
              label,
            })),
          },
          {
            param: "status",
            label: "Status",
            all: "All statuses",
            options: Object.entries(USER_STATUS_LABEL).map(
              ([value, label]) => ({ value, label }),
            ),
          },
        ]}
        total={list.length}
        noun={list.length === 1 ? "user" : "users"}
      />
      <Card>
        <CardHeader
          title={`${list.length} ${list.length === 1 ? "user" : "users"}`}
          description={
            pending
              ? `${pending} request${pending > 1 ? "s" : ""} waiting for approval`
              : "No pending requests"
          }
        />
        <ul className="divide-y divide-stone-100 md:hidden">
          {list.map((u) => (
            <li
              key={u.id}
              className={cn(
                "space-y-3 px-4 py-4",
                u.status === "pending" && "bg-amber-50/40",
              )}
            >
              <div className="flex items-center gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-800 text-xs font-bold text-white shadow-[0_4px_10px_-4px_rgb(43_134_191/0.7)]">
                  {u.username.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-stone-900">
                    {u.username}
                  </p>
                  <p className="truncate text-xs text-stone-500">{u.email}</p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    "rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
                    ROLE_PILL[u.role],
                  )}
                >
                  {ROLE_LABEL[u.role]}
                </span>
                <UserStatusBadge status={u.status} />
                {u.lockedUntil && u.lockedUntil > new Date() ? (
                  <span className="text-xs font-medium text-rose-600">
                    Locked
                  </span>
                ) : null}
                <span className="ml-auto text-xs text-stone-500">
                  {u.lastLoginAt
                    ? formatDateTime(u.lastLoginAt)
                    : "Never signed in"}
                </span>
              </div>
              {u.role === "head_office" ? (
                <ModuleAccess
                  userId={u.id}
                  username={u.username}
                  modules={u.modules}
                  editable={me.role === "admin"}
                />
              ) : null}
              {u.id === me.id ? (
                <p className="text-xs text-stone-400">This is you</p>
              ) : (
                <div className="rounded-xl bg-stone-50 p-3 ring-1 ring-stone-200/70">
                  <UserRowActions
                    user={{
                      id: u.id,
                      username: u.username,
                      email: u.email,
                      role: u.role,
                      status: u.status,
                      claims: u.claims,
                    }}
                    canGrantAdmin={me.role === "admin"}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
        <Table className="hidden md:block">
          <thead>
            <tr>
              <Th>User</Th>
              <Th>Current</Th>
              <Th>Last sign-in</Th>
              <Th className="w-[1%]">Change role / status</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {list.map((u) => (
              <tr
                key={u.id}
                className={
                  u.status === "pending" ? "bg-amber-50/40" : undefined
                }
              >
                <Td>
                  <div className="flex items-center gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-500 to-brand-800 text-xs font-bold text-white shadow-[0_4px_10px_-4px_rgb(43_134_191/0.7)]">
                      {u.username.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-stone-900">{u.username}</p>
                      <p className="truncate text-xs text-stone-500">
                        {u.email}
                      </p>
                    </div>
                  </div>
                </Td>
                <Td>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset",
                        ROLE_PILL[u.role],
                      )}
                    >
                      {ROLE_LABEL[u.role]}
                    </span>
                    <UserStatusBadge status={u.status} />
                    {u.lockedUntil && u.lockedUntil > new Date() ? (
                      <span className="text-xs font-medium text-rose-600">
                        Locked
                      </span>
                    ) : null}
                  </div>
                  {u.role === "head_office" ? (
                    <div className="mt-2">
                      <ModuleAccess
                        userId={u.id}
                        username={u.username}
                        modules={u.modules}
                        editable={me.role === "admin"}
                      />
                    </div>
                  ) : null}
                </Td>
                <Td className="text-xs text-stone-500">
                  {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "Never"}
                </Td>
                <Td>
                  {u.id === me.id ? (
                    <span className="text-xs text-stone-400">This is you</span>
                  ) : (
                    <UserRowActions
                      user={{
                        id: u.id,
                        username: u.username,
                        email: u.email,
                        role: u.role,
                        status: u.status,
                        claims: u.claims,
                      }}
                      canGrantAdmin={me.role === "admin"}
                    />
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        {list.length === 0 ? (
          <EmptyState
            title="No users match"
            description="Clear a filter to see everyone."
          />
        ) : null}
      </Card>
    </>
  );
}
