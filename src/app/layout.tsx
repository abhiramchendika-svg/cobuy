import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";
import { env } from "@/server/env";
import { flags } from "@/server/flags";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${APP_NAME} · ${APP_TAGLINE}`, template: `%s · ${APP_NAME}` },
  description: "Plan a home purchase together with family and friends: shared scenarios, private goals, a joint ledger and lender and lawyer checklists.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0f1f",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Reading request headers makes every page render per request, which the nonce-based
  // Content-Security-Policy set in proxy.ts needs: Next.js adds the nonce to its scripts.
  await headers();
  const isTestSite = env().APP_STAGE === "staging";
  return (
    <html lang="en-IN" className={jakarta.variable}>
      <body className="min-h-dvh antialiased">
        {isTestSite ? (
          <p role="note" className="bg-night px-4 py-1.5 text-center text-xs font-medium text-night-muted print:hidden">
            <span className="mr-2 inline-block rounded-full bg-mint/15 px-2 py-0.5 font-semibold text-mint">Test site</span>
            Don&apos;t enter real personal or financial details.{flags().emailSignIn ? " Sign-in links are not emailed." : ""}
          </p>
        ) : null}
        {children}
      </body>
    </html>
  );
}
