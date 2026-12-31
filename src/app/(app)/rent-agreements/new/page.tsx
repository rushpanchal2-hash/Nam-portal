import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AgreementArt } from "@/components/page-art";
import { buttonClass, PageHeader, PageSkeleton } from "@/components/ui";
import { canUseModule } from "@/lib/access";
import { requireUser, ROLES } from "@/lib/dal";
import { branchesForUpload } from "@/server/agreements";
import { AgreementForm } from "../agreement-form";

export const metadata: Metadata = { title: "Upload a rent agreement" };

export default function NewAgreementPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}

/** Head Office uploads an agreement for a branch. */
async function Content() {
  const user = await requireUser(ROLES.managers);
  if (!canUseModule(user, "rent")) redirect("/dashboard");
  const branches = await branchesForUpload();
  return (
    <>
      <PageHeader
        art={<AgreementArt />}
        title="Upload a rent agreement"
        description="For a branch that can't upload its own. It is saved as approved."
        actions={
          <Link href="/rent-agreements" className={buttonClass("secondary")}>
            <ArrowLeft className="size-4" aria-hidden /> Rent agreements
          </Link>
        }
      />
      <AgreementForm title="Agreement details" description="One upload per branch per month, unless you allowed the branch one more." branches={branches} />
    </>
  );
}
