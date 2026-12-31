import { Suspense } from "react";
import { Credit, SidebarCredit } from "@/components/credit";
import { navFor } from "@/components/nav";
import { MobileDock } from "@/components/mobile-dock";
import { PopoverScrollGuard } from "@/components/popover-scroll-guard";
import { Brandmark, SidebarToggle, Topbar } from "@/components/shell";
import { SidebarNav } from "@/components/sidebar-nav";
import { ROLE_LABEL } from "@/lib/constants";
import { getCurrentUser } from "@/lib/dal";
import { getPendingBadges } from "@/server/submissions";
import { getMissingThisMonth } from "@/server/dashboard";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-dvh lg:pl-[var(--sidebar-w)] lg:transition-[padding] lg:duration-300 lg:ease-out">
      <PopoverScrollGuard />
      {/* Desktop sidebar */}
      <aside
        data-rail
        className="sidebar-surface no-print fixed inset-y-0 left-0 z-40 hidden w-[var(--sidebar-w)] flex-col text-white transition-[width] duration-300 ease-out lg:flex"
      >
        <div className="relative shrink-0 px-4 py-4 collapsed:px-0">
          <Brandmark />
          <span aria-hidden className="absolute inset-x-4 bottom-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
        </div>
        <div className="rail-scroll flex-1 px-3 pb-4 pt-5">
          <Suspense fallback={<NavSkeleton />}>
            <UserNav />
          </Suspense>
        </div>
        <div className="shrink-0 border-t border-white/10 p-3">
          <SidebarCredit />
          <SidebarToggle />
        </div>
      </aside>

      <Suspense fallback={<TopbarSkeleton />}>
        <TopbarWithData />
      </Suspense>

      <div className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-7xl flex-col px-4 sm:px-6 lg:px-8">
        <main className="flex-1 py-5 sm:py-6 lg:py-8">{children}</main>
        <Credit sidebarOnDesktop className="border-t border-stone-200/70 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-6 lg:pb-6" />
      </div>

      {/* Phone and tablet navigation */}
      <Suspense fallback={null}>
        <DockWithData />
      </Suspense>
    </div>
  );
}

async function UserNav() {
  const user = await getCurrentUser();
  if (!user) return null;
  const items = navFor(user);
  const badges = await navBadges(user);
  return <SidebarNav items={items} badges={badges} />;
}

async function TopbarWithData() {
  const user = await getCurrentUser();
  const badges = user ? await getPendingBadges(user) : {};
  const alerts = Object.entries(badges)
    .filter(([, n]) => n > 0)
    .map(([href, count]) => ({ href, count }));
  return (
    <Topbar
      user={user ? { username: user.username, roleLabel: ROLE_LABEL[user.role] } : null}
      alerts={alerts}
      nav={user ? navFor(user).map(({ href, label, icon, section }) => ({ href, label, icon, section })) : []}
      canSearchUsers={user?.role === "head_office" || user?.role === "admin"}
    />
  );
}

async function DockWithData() {
  const user = await getCurrentUser();
  if (!user) return null;
  const badges = await navBadges(user);
  return (
    <MobileDock
      items={navFor(user).map(({ href, label, icon, section }) => ({ href, label, icon, section }))}
      badges={badges}
      user={{ username: user.username, roleLabel: ROLE_LABEL[user.role] }}
    />
  );
}

function NavSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-xl bg-stone-100 motion-reduce:animate-none" />
      ))}
    </div>
  );
}

function TopbarSkeleton() {
  return <div className="sticky top-0 z-30 h-16 border-b border-stone-200/80 bg-white/85 backdrop-blur-xl" />;
}

/** Sidebar counts, plus on Home the branches still to submit this month once the month end is near. */
async function navBadges(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>) {
  const [badges, missing] = await Promise.all([getPendingBadges(user), getMissingThisMonth(user)]);
  if (missing && missing.rows.length && missing.daysLeft <= HOME_BADGE_DAYS) return { ...badges, "/dashboard": missing.rows.length };
  return badges;
}
/** Early in the month nearly every branch is still to submit, so the Home count only shows in the last days. */
const HOME_BADGE_DAYS = 10;
