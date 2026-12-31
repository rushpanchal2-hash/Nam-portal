import { Suspense } from "react";
import type { Metadata } from "next";
import { ModulePage } from "@/components/module-page";
import { PageSkeleton } from "@/components/ui";
import { PettyCashForm } from "./petty-cash-form";

export const metadata: Metadata = { title: "Petty Cash" };

export default function PettyCashPage({ searchParams }: PageProps<"/petty-cash">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ModulePage searchParams={searchParams} module="petty_cash" form={<PettyCashForm />} />
    </Suspense>
  );
}
