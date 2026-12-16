"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense } from "react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { useCurrentUser } from "@/lib/useCurrentUser";
import {
  User,
  Mail,
  Phone,
  Coins,
  History as HistoryIcon,
  LogOut,
  LogIn,
} from "lucide-react";
import WalletTopUpCard from "@/components/WalletTopUpCard";
import TelegramConnectButton from "@/components/TelegramConnectButton";
import { useTelegramBotUsername } from "@/lib/useTelegramBotUsername";
import { useLocalizedText } from "@/components/LanguageProvider";

// The real "My account" page for signed-in customers — linked from the
// AccountMenu dropdown in the Header ("My account"). Shows who they're
// signed in as and their loyalty points balance, with a link into their
// order history and a sign-out action. Intentionally simple/read-only:
// there's no profile-edit API yet, so this just surfaces what /api/auth/me
// already returns.
export default function AccountPage() {
  const router = useRouter();
  const { user, loading, refresh } = useCurrentUser();
  const botUsername = useTelegramBotUsername();
  const text = useLocalizedText();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    await refresh();
    router.push("/");
    router.refresh();
  }

  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16 sm:px-6 lg:px-8">
        <h1 className="font-display text-2xl sm:text-3xl font-bold mb-6">{text("My account", "គណនីរបស់ខ្ញុំ")}</h1>

        {loading ? (
          <div className="space-y-2.5">
            {[0, 1].map((i) => (
              <div key={i} className="card h-20 animate-pulse" />
            ))}
          </div>
        ) : !user ? (
          <div className="card p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-fox-border bg-fox-card text-fox-primary">
              <LogIn className="h-5 w-5" strokeWidth={2} />
            </div>
            <h2 className="font-semibold text-lg mb-1">{text("Sign in with Telegram to view your account", "ចូលជាមួយ Telegram ដើម្បីមើលគណនីរបស់អ្នក")}</h2>
            <p className="text-sm text-fox-muted mb-5">
              {text("Sign in with Telegram to see your profile, wallet, points balance, and order history.", "ចូលជាមួយ Telegram ដើម្បីមើលប្រវត្តិរូប កាបូបលុយ ពិន្ទុ និងប្រវត្តិការបញ្ជាទិញរបស់អ្នក។")}
            </p>
            <div className="flex items-center justify-center">
              <Link href="/login" className="btn-primary">{text("Sign in with Telegram", "ចូលជាមួយ Telegram")}</Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4 fade-up">
            {/* Profile summary */}
            <div className="card p-5 sm:p-6">
              <div className="flex items-center gap-3 mb-5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-fox-border bg-fox-card text-fox-primary">
                  <User className="h-5 w-5" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold truncate">{user.name || "Unnamed account"}</p>
                  <p className="text-xs text-fox-muted">{text("Signed in", "បានចូលប្រើ")}</p>
                </div>
              </div>

              <div className="space-y-2.5 text-sm">
                {user.email && (
                  <div className="flex items-center gap-2.5 text-fox-text/90">
                    <Mail className="h-4 w-4 text-fox-muted shrink-0" strokeWidth={2} />
                    <span className="truncate">{user.email}</span>
                  </div>
                )}
                {user.phone && (
                  <div className="flex items-center gap-2.5 text-fox-text/90">
                    <Phone className="h-4 w-4 text-fox-muted shrink-0" strokeWidth={2} />
                    <span>{user.phone}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Wallet balance */}
            <Link
              href="/account/wallet"
              className="card flex items-center justify-between gap-4 p-5 transition-all hover:border-fox-primary/60 sm:p-6"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-fox-border bg-fox-card text-green-400">
                  <span className="text-lg font-bold">$</span>
                </div>
                <div className="min-w-0">
                  <p className="font-semibold">{text("Wallet balance", "សមតុល្យកាបូបលុយ")}</p>
                  <p className="text-xs text-fox-muted">{text("Available for checkout", "អាចប្រើសម្រាប់ការទូទាត់")}</p>
                </div>
              </div>
              <span className="shrink-0 font-display text-xl font-bold text-green-400">
                ${user.walletUsd.toFixed(2)}
              </span>
            </Link>

            {/* Points balance */}
            <div className="card p-5 sm:p-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-fox-border bg-fox-card text-fox-primary">
                  <Coins className="h-5 w-5" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold">{user.points.toLocaleString()} {text("points", "ពិន្ទុ")}</p>
                  <p className="text-xs text-fox-muted">
                    ≈ ${user.pointsValueUsd.toFixed(2)} · {text("redeemable at checkout once you have", "អាចប្រើពេលទូទាត់នៅពេលមាន")} {user.minRedeemPoints.toLocaleString()}+
                  </p>
                </div>
              </div>
            </div>

            <Suspense fallback={<div className="card h-96 animate-pulse" />}>
              <WalletTopUpCard />
            </Suspense>
            {botUsername && <TelegramConnectButton botUsername={botUsername} />}

            {/* Actions */}
            <div className="card p-5 sm:p-6 space-y-2">
              <Link
                href="/history"
                className="flex items-center justify-between rounded-lg border border-fox-border bg-fox-card/60 px-4 py-3 text-sm font-medium hover:border-fox-primary/60 hover:text-fox-primary transition-all"
              >
                <span className="flex items-center gap-2.5">
                  <HistoryIcon className="h-4 w-4" strokeWidth={2} />
                  {text("Order history", "ប្រវត្តិការបញ្ជាទិញ")}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 rounded-lg border border-fox-border bg-fox-card/60 px-4 py-3 text-sm font-medium text-red-400 hover:border-red-400/60 transition-all"
              >
                <LogOut className="h-4 w-4" strokeWidth={2} />
                {text("Sign out", "ចាកចេញ")}
              </button>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
