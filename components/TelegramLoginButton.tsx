"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

// Telegram Login Widget button.
//
// Renders Telegram's official login widget in an iframe. Uses data-auth-url
// (redirect flow) instead of data-onauth: the widget script builds its
// onauth callback with eval(), which the site's CSP (correctly) forbids —
// without 'unsafe-eval' the script dies mid-init and the button renders as
// blank. data-auth-url needs no eval: Telegram redirects the browser to
// /api/auth/telegram/callback with the signed payload as query params, which
// the server verifies the same way and sets the session cookie. Telegram
// only renders the widget for the domain it's configured for — add the site
// domain via /setdomain in @BotFather.
//
// Env needed:
//   NEXT_PUBLIC_TELEGRAM_BOT_USERNAME — bot username WITHOUT the @, e.g.
//   "sharustore_bot" (read at build/runtime via next.config inline; passed
//   in as a prop so this component stays server-agnostic).

declare global {
  interface Window {
    // Kept optional: no longer set by this component (data-auth-url flow),
    // but old cached bundles may still reference it briefly.
    OnTelegramAuth?: (user: Record<string, unknown>) => void;
  }
}

export default function TelegramLoginButton({
  botUsername,
  next = "/account",
  size = "large",
  label = "Continue with Telegram",
}: {
  botUsername: string;
  next?: string;
  size?: "small" | "medium" | "large";
  label?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [widgetFailed, setWidgetFailed] = useState(false);

  // Telegram's widget renders its button only on domains the bot owner has
  // registered via BotFather (/setdomain). On an unregistered domain it
  // renders NOTHING — no iframe, no error — which used to leave the header
  // with an invisible sign-in button. Watch the container: if Telegram hasn't
  // injected its iframe within a few seconds, fall back to a plain /login
  // link so guests always have a way to sign in.
  const pathname = usePathname();
  useEffect(() => {
    setWidgetFailed(false);
    const host = containerRef.current;
    if (!host) return;
    const timer = setTimeout(() => {
      const drew = host.querySelector("iframe") !== null;
      if (!drew) setWidgetFailed(true);
    }, 4000);
    return () => clearTimeout(timer);
  }, [pathname, botUsername]);

  useEffect(() => {
    const host = containerRef.current;

    // The auth URL Telegram redirects back to after the user approves. The
    // callback route verifies the signed payload server-side, creates the
    // session, links guest orders and returns to `next`.
    const authUrl = `/api/auth/telegram/callback?next=${encodeURIComponent(next)}`;

    // Telegram's widget script (only loaded once).
    if (!document.getElementById("telegram-login-script")) {
      const script = document.createElement("script");
      script.id = "telegram-login-script";
      script.src = "https://telegram.org/js/telegram-widget.js?22";
      script.async = true;
      document.head.appendChild(script);
    }

    // Render the widget button into our container. data-auth-url instead of
    // data-onauth — onauth needs eval() which CSP blocks (see file header).
    const el = containerRef.current;
    // Captured for the cleanup below (Telegram writes its iframe straight
    // into this element, so React can't remove it for us).
    if (el) {
      el.innerHTML = "";
      const sizePx = size === "large" ? "large" : size === "medium" ? "medium" : "small";
      const widget = document.createElement("script");
      widget.src = "https://telegram.org/js/telegram-widget.js?22";
      widget.setAttribute("data-telegram-login", botUsername);
      widget.setAttribute("data-size", sizePx);
      widget.setAttribute("data-radius", "8");
      widget.setAttribute("data-auth-url", authUrl);
      widget.setAttribute("data-request-access", "write");
      el.appendChild(widget);
    }

    return () => {
      // Drop the iframe Telegram rendered. React never managed this DOM
      // (we wrote it imperatively), so without this the button lingers when
      // the header unmounts/rebuilds it — e.g. after navigating pages.
      if (host) host.innerHTML = "";
    };
  }, [botUsername, next, size]);

  return (
    <div>
      <div ref={containerRef} className="flex justify-center min-h-[40px]" />
      {widgetFailed && (
        <div className="flex flex-col items-center gap-2">
          <a
            href={`/login?next=${encodeURIComponent(next)}`}
            className="btn-primary inline-flex items-center justify-center px-5 py-2.5 text-sm whitespace-nowrap"
          >
            Sign in with Telegram
          </a>
          <p className="text-[11px] text-fox-muted text-center">
            The Telegram button can&apos;t load here — the bot&apos;s /setdomain in @BotFather must
            include this domain.
          </p>
        </div>
      )}
      {!botUsername && (
        <p className="text-xs text-red-400 text-center mt-2">
          Telegram login is not configured (missing bot username).
        </p>
      )}
      <noscript>Enable JavaScript to sign in with Telegram.</noscript>
    </div>
  );
}
