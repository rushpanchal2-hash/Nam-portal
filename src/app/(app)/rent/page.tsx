import { Suspense } from "react";
import type { Metadata } from "next";
import { ModulePage } from "@/components/module-page";
import { PageSkeleton } from "@/components/ui";
import { RentForm } from "./rent-form";

export const metadata: Metadata = { title: "Rent" };

export default function RentPage({ searchParams }: PageProps<"/rent">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ModulePage searchParams={searchParams} module="rent" form={<RentForm />} />
    </Suspense>
  );
}
