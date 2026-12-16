"use client";

import Link from "next/link";
import { DEFAULT_SUPPORT_TELEGRAM, splitBrandName } from "@/lib/siteBrand";
import { toTelegramUrl } from "@/lib/telegramLink";
import { usePublicSettings } from "./PublicSettingsProvider";

import { useLocalizedText } from "./LanguageProvider";

export default function Footer() {
  // Admin-configured brand (Settings) — same source as the header.
  const { logoUrl, siteName, supportTelegram: configuredTelegram } = usePublicSettings();
  const telegram = configuredTelegram || DEFAULT_SUPPORT_TELEGRAM;

  const [brandMain, brandAccent] = splitBrandName(siteName);
  const telegramUrl = toTelegramUrl(telegram);
  const text = useLocalizedText();

  return (
    <footer className="mt-auto hidden md:block border-t border-fox-border/60 bg-fox-bg/80 text-fox-muted text-xs">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row justify-between items-start gap-8">
          
          {/* Brand Info */}
          <div className="max-w-xs space-y-3">
            <Link href="/" className="flex items-center gap-2">
              {logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt={siteName}
                  loading="lazy"
                  decoding="async"
                  className="h-8 w-8 rounded-lg object-contain"
                />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-fox-primary to-fox-accent text-white font-display font-bold text-sm">
                  {siteName.charAt(0).toUpperCase()}
                </div>
              )}
              <span className="font-display font-extrabold text-base tracking-tight text-fox-text uppercase">
                {brandMain}
                {brandAccent && <span className="text-fox-primary">{brandAccent}</span>}
              </span>
            </Link>
            <p className="text-fox-muted leading-relaxed">
              {text("Cambodia's fastest game top-up. Instant delivery, secure payment.", "សេវា game top-up លឿនបំផុតនៅកម្ពុជា។ ដឹកជញ្ជូនភ្លាមៗ និងការទូទាត់មានសុវត្ថិភាព។")}
            </p>
          </div>

          {/* Support Column */}
          <div>
            <h4 className="font-display text-xs font-bold uppercase tracking-wider text-fox-text mb-3">
              {text("Support", "ជំនួយ")}
            </h4>
            <ul className="space-y-2">
              <li>
                {text("Telegram", "Telegram")}: {" "}
                {telegramUrl ? (
                  <a
                    href={telegramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fox-text hover:text-fox-primary underline underline-offset-2"
                  >
                    {telegram}
                  </a>
                ) : (
                  telegram
                )}
              </li>
              <li>{text("24/7 Service", "សេវាកម្ម 24/7")}</li>
            </ul>
          </div>

        </div>
      </div>
    </footer>
  );
}
