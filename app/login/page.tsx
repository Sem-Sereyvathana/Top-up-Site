"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import TelegramLoginButton from "@/components/TelegramLoginButton";
import TelegramBotLoginButton from "@/components/TelegramBotLoginButton";
import { useTelegramBotUsername, useDemoMode } from "@/lib/useTelegramBotUsername";
import { User } from "lucide-react";

// Per-request rendering: see the CSP nonce note in app/admin/login/page.tsx.
export const dynamic = "force-dynamic";

// Sign-in page. Telegram is the only customer login (the site gets the
// customer's telegram id/username for order handover), verified server-side
// against the configured bot token. The bot username is resolved server-side
// from the bot token (see lib/telegramLogin.ts) — the admin only has to paste
// the token in Admin → Settings.
export default function LoginPage() {
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/account";
  const error = searchParams.get("error");
  const botUsername = useTelegramBotUsername();
  const demoMode = useDemoMode();
  // Bot login is primary; when it isn't configured (webhook off) the page
  // falls back to the login widget.
  const [showWidgetFallback, setShowWidgetFallback] = useState(false);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-md px-4 py-16 sm:px-6">
        <div className="card p-6 sm:p-8 text-center">
          <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-fox-primary to-fox-accent text-black">
            <User className="h-5 w-5" strokeWidth={2.5} />
          </div>
          <h1 className="font-display text-xl font-bold mb-2">Sign in</h1>
          <p className="text-sm text-fox-muted mb-8">
            Sign in with Telegram to track orders, earn loyalty points and reach support
            instantly. First time here? Signing in creates your account automatically.
          </p>

          {error && (
            <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <div className="flex flex-col items-center gap-5">
            {botUsername && !showWidgetFallback ? (
              <>
                <TelegramBotLoginButton
                  next={next}
                  className="w-full sm:w-auto"
                  onConsumed={() => {
                    // Full reload so server components (header, account menu)
                    // re-render with the new session.
                    window.location.href = next.startsWith("/") ? next : "/account";
                  }}
                  onFallback={() => setShowWidgetFallback(true)}
                />
                <p className="text-xs text-fox-muted">
                  Opens your Telegram app — press <span className="text-fox-text">Start</span> there
                  and this page signs you in. Or{" "}
                  <button
                    type="button"
                    onClick={() => setShowWidgetFallback(true)}
                    className="text-fox-primary underline-offset-2 hover:underline"
                  >
                    use the Telegram widget
                  </button>{" "}
                  instead.
                </p>
              </>
            ) : botUsername ? (
              <TelegramLoginButton botUsername={botUsername} next={next} size="large" />
            ) : (
              <p className="text-sm text-fox-muted">
                Telegram sign-in isn&apos;t set up yet. Add your bot token in{" "}
                <span className="text-fox-text">Admin → Settings</span> to enable it.
              </p>
            )}
            {demoMode && (
              <div className="w-full rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-left">
                <p className="text-sm font-medium text-amber-200">Demo mode is on</p>
                <p className="mt-0.5 mb-3 text-xs text-amber-200/80">
                  Sign in as a demo user to test the full flow locally without Telegram domain setup.
                </p>
                <a
                  href={`/api/auth/demo?next=${encodeURIComponent(next)}`}
                  className="btn-primary inline-flex w-full justify-center text-sm px-5 py-2.5"
                >
                  Demo sign in
                </a>
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
