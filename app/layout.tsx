import type { Metadata } from "next";
import "./globals.css";
import { getPublicSettings } from "@/lib/publicSettings";
import { CurrencyProvider } from "@/lib/currency";
import { ShopCartProvider } from "@/lib/shopCart";
import RouteProgress from "@/components/RouteProgress";
import AnnouncementBar from "@/components/AnnouncementBar";
import WelcomePopup from "@/components/WelcomePopup";
import SignInPopup from "@/components/SignInPopup";
import TelegramChatButton from "@/components/TelegramChatButton";
import MobileBottomNav from "@/components/MobileBottomNav";
import { PublicSettingsProvider } from "@/components/PublicSettingsProvider";
import { DEFAULT_SITE_NAME } from "@/lib/siteBrand";
import { LanguageProvider } from "@/components/LanguageProvider";

// The middleware CSP nonce is per-request, so NO route in this app may be
// served from a full-route cache: cached HTML carries the nonce from whenever
// it was prerendered while the header always has a fresh one, the two never
// match, and the browser blocks every script (dead buttons, no hydration).
// Root-level switch: every page renders per-request and gets a matching
// nonce. The unstable_cache() inside getPublicSettings() still caches the
// settings *data* for 30s, so this does not add a DB query per request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SHARUSTORE — Fast & Secure Game Top Up",
  // app/icon.png and public/apple-touch-icon.png are picked up automatically
  // by the Next.js file convention — no favicon.ico needed.
  icons: {
    apple: "/apple-touch-icon.png",
  },
  description:
    "Top up Mobile Legends, Free Fire, PUBG, and more. Instant delivery, secure KHQR payment. 24/7 service in Cambodia.",
  keywords: [
    "top up",
    "mobile legends diamonds",
    "free fire diamonds",
    "pubg uc",
    "genshin impact",
    "ABA Pay",  
    "KHQR",
    "Cambodia top up",
  ],
  openGraph: {
    title: "SHARUSTORE — Fast & Secure Game Top Up",
    description: "Instant game top-ups with KHQR · ABA Pay · Wing · ACLEDA",
    type: "website",
  },
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const settings = await getPublicSettings();
  const settingsValue = {
    logoUrl: settings?.logoUrl ?? null,
    siteName: settings?.siteName || DEFAULT_SITE_NAME,
    supportTelegram: settings?.supportTelegram ?? null,
    supportChannel: settings?.supportChannel ?? null,
    announcement: settings?.announcement ?? null,
    announcementTone: settings?.announcementTone ?? null,
  };

  return (
    <html lang="en">
      <body>
        <RouteProgress />
        <PublicSettingsProvider value={settingsValue}>
          <LanguageProvider>
          <CurrencyProvider>
          <ShopCartProvider>
            <AnnouncementBar />
            <div className="site-shell flex min-h-screen flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">{children}</div>
            <WelcomePopup />
            <SignInPopup />
            <TelegramChatButton />
            <MobileBottomNav />
          </ShopCartProvider>
          </CurrencyProvider>
          </LanguageProvider>
        </PublicSettingsProvider>
      </body>
    </html>
  );
}
