import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Archivo, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { SIDEBAR_BOOT_SCRIPT } from "@/components/sidebar-boot";
import { BusyOverlay } from "@/components/busy";
import { FlashToasts, Toaster } from "@/components/toast";
import { TopLoader } from "@/components/top-loader";
import "./globals.css";

// Display: wide, heavy grotesque, echoing the bold extended wordmark in the Arman logo.
const display = Archivo({ variable: "--font-display-face", subsets: ["latin"], axes: ["wdth"] });
const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"] });

const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000";
const TITLE = "Collection One · Branch Expense Portal";
const DESCRIPTION =
  "Secure Petty Cash and Rent claims for Collection One branches. Submit monthly expenses with bills, route approvals from Area Manager to Head Office, and track every claim to payment.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: TITLE, template: "%s · Collection One" },
  description: DESCRIPTION,
  applicationName: "Collection One Branch Expense Portal",
  keywords: ["Collection One", "Collection One Services", "branch expense portal", "petty cash", "rent claims", "expense approvals"],
  authors: [{ name: "Rushil Panchal" }],
  creator: "Rushil Panchal",
  publisher: "Collection One",
  alternates: { canonical: "/" },
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: "Collection One",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  // Staff-only portal: pages behind sign-in stay out of search. The sign-in page opts in.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#007bc8",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${display.variable} ${body.variable} ${mono.variable} h-full`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: SIDEBAR_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full font-sans">
        <Suspense fallback={null}>
          <TopLoader />
        </Suspense>
        {children}
        <Toaster />
        <Suspense fallback={null}>
          <FlashToasts />
        </Suspense>
        <BusyOverlay />
      </body>
    </html>
  );
}
