import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { APP_NAME } from "@/lib/brand";
import { env } from "@/server/env";

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: "Plan a home purchase together with people you already trust.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0f5c55",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // Reading request headers makes every page render per request, which the nonce-based
  // Content-Security-Policy set in proxy.ts needs: Next.js adds the nonce to its scripts.
  await headers();
  const isTestSite = env().APP_STAGE === "staging";
  return (
    <html lang="en-IN">
      <body className="min-h-dvh">
        {isTestSite ? (
          <p role="note" className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-950">
            Private test site. Don&apos;t enter real personal or financial details. Sign-in links are not emailed.
          </p>
        ) : null}
        {children}
      </body>
    </html>
  );
}
