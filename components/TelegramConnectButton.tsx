"use client";

import { useState } from "react";
import { ExternalLink, Loader2, CheckCircle2 } from "lucide-react";

export default function TelegramConnectButton({ botUsername }: { botUsername: string }) {
  const [checking, setChecking] = useState(false);
  const [connected, setConnected] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  function openBot() {
    window.open(`https://t.me/${encodeURIComponent(botUsername)}?start=connect`, "_blank", "noopener,noreferrer");
    setMessage("Press Start in Telegram, then return here and check the connection.");
  }

  async function checkConnection() {
    setChecking(true);
    setMessage(null);
    try {
      const res = await fetch("/api/auth/telegram/status", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not check Telegram connection.");
      setConnected(Boolean(data.connected));
      setMessage(data.connected ? "Telegram is connected. You can receive order updates." : "Telegram is not connected yet. Press Start in the bot first.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not check Telegram connection.");
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="rounded-xl border border-fox-primary/25 bg-fox-primary/5 p-4 text-left">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Telegram notifications</p>
          <p className="mt-1 text-xs text-fox-muted">Connect the bot so we can notify you about completed orders and refunds.</p>
        </div>
        {connected && <CheckCircle2 className="h-5 w-5 shrink-0 text-green-400" />}
      </div>
      {!connected && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={openBot} className="btn-primary justify-center text-sm"><ExternalLink className="h-4 w-4" /> Connect Telegram</button>
          <button type="button" onClick={checkConnection} disabled={checking} className="btn-ghost justify-center text-sm">{checking && <Loader2 className="h-4 w-4 animate-spin" />} I pressed Start</button>
        </div>
      )}
      {message && <p className={`mt-3 text-xs ${connected ? "text-green-300" : "text-fox-muted"}`}>{message}</p>}
    </div>
  );
}
