import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in",
  alternates: { canonical: "/login" },
  robots: { index: true, follow: false },
};

export default function LoginPage() {
  return (
    <div>
      <h2 className="text-2xl font-bold tracking-tight text-ink">Sign in</h2>
      <p className="mt-1 text-sm text-stone-500">Use the User ID approved by Head Office.</p>
      <div className="mt-8">
        <LoginForm />
      </div>
      <p className="mt-8 text-center text-sm text-stone-500">Need an account? Ask Head Office to add you.</p>
    </div>
  );
}
