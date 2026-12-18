"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";

// Bot-primary sign-in button (Telegram blue, "Connect").
//
// Click → asks the server to mint a one-time login token → opens the bot at
// t.me/<bot>?start=<token> (Telegram app on mobile, t.me page on desktop) →
// customer presses Start → webhook consumes the token → this page polls
// /api/auth/telegram/bot-status and completes the sign-in with a session
// cookie when the token flips to consumed.
//
// Visual: Telegram brand blue (#229ED9, matching the other Telegram CTAs in
// the storefront), a solid full-width block on phones and inline width on
// sm+ — readable at both sizes, never tiny.
//
// onConsumed fires after the session cookie is set (the parent decides where
// to navigate); onFallback renders when the bot isn't configured, so the
// parent can show the widget/other UI instead.

const POLL_INTERVAL_MS = 2000;
const MAX_WAIT_MS = 5 * 60 * 1000; // same as the token TTL

export default function TelegramBotLoginButton({
  next = "/account",
  onConsumed,
  onFallback,
  variant = "full",
  className = "",
}: {
  next?: string;
  onConsumed?: () => void;
  onFallback?: () => void;
  // "full" — the /login + popup version (block on mobile, roomy on desktop).
  // "header" — compact pill sized for the tight top bar on all screens.
  variant?: "full" | "header";
  className?: string;
}) {
  const [phase, setPhase] = useState<"idle" | "opening" | "waiting" | "expired" | "error">("idle");
  const [token, setToken] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const giveUpTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (pollTimer.current) clearTimeout(pollTimer.current);
      if (giveUpTimer.current) clearTimeout(giveUpTimer.current);
    },
    []
  );

  const start = useCallback(async () => {
    setPhase("opening");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/telegram/bot-start", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not start Telegram sign-in");
      if (data.configured === false) {
        // Bot webhook isn't set up — let the parent fall back to the widget.
        onFallback?.();
        setPhase("idle");
        return;
      }
      // The bot-start route returns the deep link; its ?start=<token> tail is
      // what the waiting page polls against.
      const url: string = data.url || "";
      const m = /[?&]start=([A-Za-z0-9]+)/.exec(url);
      const t = m ? m[1] : null;
      setToken(t);
      setPhase("waiting");
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      setPhase("error");
      setErrorMsg(err instanceof Error ? err.message : "Could not start Telegram sign-in");
    }
  }, [onFallback]);

  // Poll while waiting. Stop when consumed/expired or after 5 minutes.
  useEffect(() => {
    if (phase !== "waiting" || !token) return;
    let stopped = false;
    const startedAt = Date.now();

    const poll = async () => {
      if (stopped) return;
      if (Date.now() - startedAt > MAX_WAIT_MS) {
        setPhase("expired");
        return;
      }
      try {
        const res = await fetch(`/api/auth/telegram/bot-status?token=${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        const data = await res.json().catch(() => ({}));
        if (data.state === "consumed") {
          setPhase("idle");
          setToken(null);
          onConsumed?.();
          return;
        }
        if (data.state === "expired") {
          setPhase("expired");
          return;
        }
        // pending → keep polling
      } catch {
        // network hiccup — keep polling
      }
      pollTimer.current = setTimeout(poll, POLL_INTERVAL_MS);
    };
    poll();

    return () => {
      stopped = true;
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, [phase, token, onConsumed]);

  const label =
    phase === "opening"
      ? "Connecting…"
      : phase === "waiting"
        ? "Waiting for Telegram…"
        : "Connect";

  const buttonClass =
    variant === "header"
      ? "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#229ED9] px-3 py-2 text-xs font-semibold text-white shadow-md shadow-[#229ED9]/25 transition-all duration-300 hover:bg-[#1E8FC4] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:px-4 sm:text-sm"
      : "flex w-full items-center justify-center gap-2.5 rounded-xl bg-[#229ED9] px-6 py-4 text-base font-semibold text-white shadow-lg shadow-[#229ED9]/25 transition-all duration-300 hover:bg-[#1E8FC4] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:px-10 sm:py-3.5 sm:text-base";

  return (
    <div className={variant === "header" ? "relative inline-block" : className}>
      <button
        type="button"
        onClick={start}
        disabled={phase === "opening" || phase === "waiting"}
        className={buttonClass}
      >
        <Send className={variant === "header" ? "h-3.5 w-3.5 shrink-0" : "h-5 w-5 shrink-0"} strokeWidth={2.2} />
        <span className="truncate">{label}</span>
      </button>
      {variant === "full" && phase === "waiting" && (
        <p className="mt-3 text-center text-xs text-fox-muted">
          Press <span className="font-semibold text-fox-text">Start</span> in the Telegram window,
          then come back here — this page signs you in automatically.
        </p>
      )}
      {variant === "header" && phase === "waiting" && (
        <p className="absolute right-0 top-full z-50 mt-2 w-56 rounded-lg border border-fox-border bg-fox-bg/95 p-3 text-left text-xs text-fox-muted shadow-xl">
          Press <span className="font-semibold text-fox-text">Start</span> in the Telegram window
          that just opened.
        </p>
      )}
      {phase === "expired" && (
        <p className="mt-3 text-center text-xs text-red-400">
          That sign-in link expired. Press Connect again for a fresh one.
        </p>
      )}
      {phase === "error" && errorMsg && (
        <p className="mt-3 text-center text-xs text-red-400">{errorMsg}</p>
      )}
    </div>
  );
}
