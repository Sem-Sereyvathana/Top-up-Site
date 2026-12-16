"use client";

import { useEffect, useRef, useState } from "react";
import { Send, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { toTelegramUrl } from "@/lib/telegramLink";

// Floating support button. It asks before opening Telegram so an accidental
// tap never sends a customer away from the storefront. The position is
// draggable and remembered for this browser.
const BTN = 56;
const EDGE = 16;
const MOBILE_NAV = 72;
const HIDDEN_ON = [/^\/checkout/, /^\/order/, /^\/admin/];
const POSITION_KEY = "sharustore-telegram-button-position";

type Position = { left: number; top: number };

export default function TelegramChatButton() {
  const [telegram, setTelegram] = useState<string>("");
  const [position, setPosition] = useState<Position | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const pathname = usePathname();
  const dragStart = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const dragged = useRef(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.supportTelegram) setTelegram(data.supportTelegram);
      })
      .catch(() => {});

    try {
      const saved = JSON.parse(localStorage.getItem(POSITION_KEY) || "null");
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        // A position saved on desktop can be outside a smaller mobile viewport.
        setPosition({
          left: Math.max(EDGE, Math.min(saved.left, window.innerWidth - BTN - EDGE)),
          top: Math.max(EDGE, Math.min(saved.top, window.innerHeight - BTN - EDGE - MOBILE_NAV)),
        });
      }
    } catch {
      // Storage can be unavailable in private browsing; use the default spot.
    }
  }, []);

  useEffect(() => {
    const keepInViewport = () => {
      setPosition((current) => current ? {
        left: Math.max(EDGE, Math.min(current.left, window.innerWidth - BTN - EDGE)),
        top: Math.max(EDGE, Math.min(current.top, window.innerHeight - BTN - EDGE)),
      } : current);
    };
    window.addEventListener("resize", keepInViewport);
    return () => window.removeEventListener("resize", keepInViewport);
  }, []);

  useEffect(() => {
    if (!position) return;
    try {
      localStorage.setItem(POSITION_KEY, JSON.stringify(position));
    } catch {
      // Remembering the position is optional.
    }
  }, [position]);

  const clampPosition = (left: number, top: number): Position => ({
    left: Math.max(EDGE, Math.min(left, window.innerWidth - BTN - EDGE)),
    // Keep it above the mobile bottom navigation when dragged or resized.
    top: Math.max(EDGE, Math.min(top, window.innerHeight - BTN - EDGE - MOBILE_NAV)),
  });

  const handlePointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    dragStart.current = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    dragged.current = false;
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragStart.current) return;
    const dx = event.clientX - dragStart.current.x;
    const dy = event.clientY - dragStart.current.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) dragged.current = true;
    if (dragged.current) setPosition(clampPosition(dragStart.current.left + dx, dragStart.current.top + dy));
  };

  const handlePointerUp = () => {
    dragStart.current = null;
  };

  const handlePointerCancel = () => {
    dragStart.current = null;
    dragged.current = false;
  };

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    // A drag can also produce a click on some mobile browsers. Ignore only
    // that synthetic click; ordinary taps always open the confirmation.
    if (dragged.current) {
      event.preventDefault();
      dragged.current = false;
      return;
    }
    setConfirmOpen(true);
  };

  if (!telegram || HIDDEN_ON.some((re) => re.test(pathname))) return null;

  const url = toTelegramUrl(telegram);
  if (!url) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Contact us on Telegram"
        title="Drag to move, click to contact us on Telegram"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onClick={handleClick}
        className="fixed z-[60] flex cursor-grab touch-none items-center justify-center rounded-full bg-gradient-to-br from-fox-primary to-fox-accent text-black shadow-lg shadow-fox-primary/30 transition hover:scale-105 active:cursor-grabbing"
        style={position ? { width: BTN, height: BTN, left: position.left, top: position.top } : {
          width: BTN,
          height: BTN,
          right: EDGE,
          bottom: `calc(${EDGE + MOBILE_NAV}px + env(safe-area-inset-bottom))`,
        }}
      >
        <Send className="h-6 w-6" strokeWidth={2.2} />
      </button>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="presentation" onClick={() => setConfirmOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="telegram-dialog-title" className="w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-900 p-5 text-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="mb-4 flex items-start justify-between gap-4">
              <div>
                <h2 id="telegram-dialog-title" className="text-lg font-semibold">Open Telegram support?</h2>
                <p className="mt-1 text-sm text-zinc-300">You’ll leave the store and open a chat with our admin.</p>
              </div>
              <button type="button" aria-label="Close" onClick={() => setConfirmOpen(false)} className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"><X className="h-5 w-5" /></button>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={() => setConfirmOpen(false)} className="flex-1 rounded-xl border border-white/15 px-4 py-2.5 text-sm font-medium hover:bg-white/10">Stay here</button>
              <a href={url} target="_blank" rel="noopener noreferrer" onClick={() => setConfirmOpen(false)} className="flex-1 rounded-xl bg-fox-primary px-4 py-2.5 text-center text-sm font-semibold text-black hover:brightness-110">Open Telegram</a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
