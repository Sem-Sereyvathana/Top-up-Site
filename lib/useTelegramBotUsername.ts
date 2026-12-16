"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

// Shared client hooks for site sign-in settings served by /api/settings.
// - telegramBotUsername: needed by the Telegram login widget; null when not set up.
// - demoMode: when true, the app is in demo/simulation mode and a demo sign-in
//   is available (for local testing without registering a domain with BotFather).

type SiteSettings = { telegramBotUsername: string | null; demoMode: boolean };
let cached: SiteSettings | undefined;

function loadSettings(): Promise<SiteSettings> {
  if (cached) return Promise.resolve(cached);
  return fetch("/api/settings")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      const name = data?.telegramBotUsername
        ? String(data.telegramBotUsername).replace(/^@/, "")
        : null;
      cached = { telegramBotUsername: name, demoMode: !!data?.demoMode };
      return cached;
    })
    .catch(() => {
      cached = { telegramBotUsername: null, demoMode: false };
      return cached;
    });
}

export function useTelegramBotUsername(): string | null {
  // Re-render whenever the route changes: the Telegram login widget renders
  // its button in an iframe only for the page that was loaded when it was
  // created, so the header must rebuild it after client-side navigation.
  const pathname = usePathname();
  const env = process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ?? "";
  const [username, setUsername] = useState<string | null>(
    env ? env.replace(/^@/, "") : (cached?.telegramBotUsername ?? null)
  );

  useEffect(() => {
    if (cached) {
      setUsername(cached.telegramBotUsername);
      return;
    }
    let cancelled = false;
    loadSettings().then((s) => {
      if (!cancelled) setUsername(s.telegramBotUsername);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  void pathname;
  return username;
}

export function useDemoMode(): boolean {
  const [demoMode, setDemoMode] = useState<boolean>(cached?.demoMode ?? false);
  useEffect(() => {
    if (cached) {
      setDemoMode(cached.demoMode);
      return;
    }
    let cancelled = false;
    loadSettings().then((s) => {
      if (!cancelled) setDemoMode(s.demoMode);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return demoMode;
}
