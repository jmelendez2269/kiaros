import type { Metadata, Viewport } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Analytics } from "@vercel/analytics/react";
import { Cinzel, Figtree, Fraunces } from "next/font/google";
import { cookies } from "next/headers";
import { MetaPixel } from "@/components/analytics/MetaPixel";
import { ServiceWorkerRegister } from "@/components/pwa/ServiceWorkerRegister";
import {
  HOME_MARKETING_DESCRIPTION,
  HOME_MARKETING_TITLE,
} from "@/lib/marketing/public-page-metadata";
import { MARKETING_SITE_ORIGIN } from "@/lib/marketing/public-site";
import "./globals.css";

// Two typefaces for the whole product: Fraunces for headings and Figtree for
// everything else (body, labels, buttons, numbers). Cinzel is kept only for
// the STELLOQUY wordmark. The almanac font variables used across the app all
// resolve to these two (see components/almanac/tokens.ts, tailwind.config.ts).
const fraunces = Fraunces({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-display",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["500", "600"],
  variable: "--font-almanac-display",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(MARKETING_SITE_ORIGIN),
  title: HOME_MARKETING_TITLE,
  description: HOME_MARKETING_DESCRIPTION,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  // Home-screen app on iPhone: full screen, its own name, and an opaque
  // status bar so content starts below it (no top inset to pad for).
  appleWebApp: {
    capable: true,
    title: "Kairos",
    statusBarStyle: "black",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the page reach under the home indicator, so the
  // env(safe-area-inset-*) padding used across the app takes effect.
  viewportFit: "cover",
  themeColor: "#0A0A0E",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const cookieStore = await cookies();
  const theme = cookieStore.get("kiaros-theme")?.value ?? "obsidian";

  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/today"
      signUpFallbackRedirectUrl="/onboarding"
    >
      <html
        lang="en"
        data-theme={theme}
        suppressHydrationWarning
        className={`${fraunces.variable} ${figtree.variable} ${cinzel.variable}`}
      >
        <head>
          <meta charSet="utf-8" />
        </head>
        <body className="bg-stone-950 text-bone antialiased">
          {children}
          <SpeedInsights />
          <Analytics />
          <MetaPixel />
          <ServiceWorkerRegister />
        </body>
      </html>
    </ClerkProvider>
  );
}
