import { Suspense } from "react";
import { KeyArt } from "@/components/page-art";
import type { Metadata } from "next";
import { Alert, Card, PageHeader, PageSkeleton } from "@/components/ui";
import { requireUser } from "@/lib/dal";
import { PasswordForm } from "./password-form";

export const metadata: Metadata = { title: "Change password" };

export default function PasswordPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Content />
    </Suspense>
  );
}

async function Content() {
  const user = await requireUser(undefined, { allowPasswordChange: true });
  return (
    <div className="max-w-lg">
      <PageHeader art={<KeyArt />} title="Change password" description="Changing your password signs you out on every other device." />
      {user.mustChangePassword ? (
        <Alert tone="warning" className="mb-4">
          You are using a temporary password. Set your own password to continue.
        </Alert>
      ) : null}
      <Card className="p-6">
        <PasswordForm />
      </Card>
    </div>
  );
}
