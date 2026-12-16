"use client";

import QRCode from "qrcode";
import { useEffect, useRef, useState, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ArrowDownLeft, ArrowRight, ArrowUpRight, CheckCircle2, Clock3, Copy, Loader2, Plus, ShieldCheck, Wallet, XCircle } from "lucide-react";
import { useCurrency } from "@/lib/currency";
import { useCurrentUser } from "@/lib/useCurrentUser";

interface WalletTx {
  id: string;
  type: string;
  amountCents: number;
  balanceAfterCents: number;
  note: string | null;
  createdAt: string;
}

const QUICK_AMOUNTS = [1, 5, 10, 20, 50, 100];
const TYPE_LABEL: Record<string, string> = {
  TOPUP: "Wallet top-up",
  PURCHASE: "Order paid",
  REFUND: "Refund",
  ADMIN_ADJUST: "Admin adjustment",
};

type PendingTopUp = {
  orderNumber: string;
  amountUsd: number;
  paymentUrl: string | null;
  qrString: string | null;
  paymentExpiresAt: string | null;
};

export default function WalletTopUpCard() {
  const { user, loading: userLoading, refresh: refreshUser } = useCurrentUser();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { format } = useCurrency();
  const [transactions, setTransactions] = useState<WalletTx[]>([]);
  const [loadingTransactions, setLoadingTransactions] = useState(false);
  const [amount, setAmount] = useState("5");
  const [starting, setStarting] = useState(false);
  const [pending, setPending] = useState<PendingTopUp | null>(null);
  const [status, setStatus] = useState<"idle" | "paid" | "failed" | "expired">("idle");
  const [error, setError] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const qrPanelRef = useRef<HTMLDivElement | null>(null);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollInFlight = useRef(false);

  const loadTransactions = useCallback(async () => {
    if (!user?.id) return;
    setLoadingTransactions(true);
    try {
      const res = await fetch("/api/wallet", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setTransactions(data.transactions ?? []);
      }
    } finally {
      setLoadingTransactions(false);
    }
  }, [user?.id]);

  useEffect(() => {
    const topup = searchParams.get("topup");
    if (!topup || !user || pending) return;
    fetch(`/api/wallet/${encodeURIComponent(topup)}`, { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Top-up not found");
        return res.json();
      })
      .then((data) => {
        if (data.status === "PAID") {
          setStatus("paid");
          void Promise.all([loadTransactions(), refreshUser()]);
        } else if (data.status === "PENDING") {
          setPending({ orderNumber: data.orderNumber, amountUsd: data.amountUsd, paymentUrl: data.paymentUrl, qrString: data.qrString, paymentExpiresAt: data.paymentExpiresAt });
          setStatus("idle");
        } else {
          setStatus("failed");
        }
        router.replace("/account");
      })
      .catch(() => router.replace("/account"));
  }, [searchParams, user, pending, refreshUser, router, loadTransactions]);

  useEffect(() => {
    if (user?.id) void loadTransactions();
    else setTransactions([]);
    // loadTransactions is memoized against the current user ID.
  }, [user?.id, loadTransactions]);


  useEffect(() => {
    let cancelled = false;
    if (!pending?.qrString) {
      setQrDataUrl(null);
      return;
    }
    QRCode.toDataURL(pending.qrString, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#111827", light: "#ffffff" },
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    }).catch(() => {
      if (!cancelled) setQrDataUrl(null);
    });
    return () => { cancelled = true; };
  }, [pending?.qrString]);

  useEffect(() => {
    if (!pending?.paymentExpiresAt) {
      setRemainingMs(null);
      return;
    }
    const expiry = new Date(pending.paymentExpiresAt).getTime();
    const tick = () => setRemainingMs(Math.max(0, expiry - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [pending?.paymentExpiresAt]);

  useEffect(() => {
    if (!pending || status !== "idle") return;
    const clearPoll = () => {
      if (pollTimer.current) {
        clearTimeout(pollTimer.current);
        pollTimer.current = null;
      }
    };
    const poll = async () => {
      if (document.visibilityState === "hidden") {
        pollTimer.current = setTimeout(poll, 5000);
        return;
      }
      if (pollInFlight.current) {
        pollTimer.current = setTimeout(poll, 3000);
        return;
      }
      pollInFlight.current = true;
      try {
        const res = await fetch(`/api/wallet/${encodeURIComponent(pending.orderNumber)}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data.status === "PAID") {
            setStatus("paid");
            await Promise.all([loadTransactions(), refreshUser()]);
            return;
          }
          if (data.status === "FAILED") {
            setStatus("failed");
            return;
          }
        }
      } finally {
        pollInFlight.current = false;
      }
      const expiresAt = pending.paymentExpiresAt
        ? new Date(pending.paymentExpiresAt).getTime()
        : null;
      if (expiresAt !== null && expiresAt <= Date.now()) {
        setStatus("expired");
        return;
      }
      pollTimer.current = setTimeout(poll, 3000);
    };
    const visible = () => {
      if (document.visibilityState === "visible") {
        clearPoll();
        void poll();
      }
    };
    document.addEventListener("visibilitychange", visible);
    void poll();
    return () => {
      clearPoll();
      document.removeEventListener("visibilitychange", visible);
    };
  }, [pending, status, refreshUser, loadTransactions]);

  async function createQr(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1 || value > 1000) {
      setError("Enter an amount between $1.00 and $1,000.00.");
      return;
    }
    setStarting(true);
    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountUsd: value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create the payment QR.");
      setPending({
        orderNumber: data.orderNumber,
        amountUsd: value,
        paymentUrl: data.paymentUrl ?? null,
        qrString: data.qrString ?? null,
        paymentExpiresAt: data.paymentExpiresAt ?? null,
      });
      setStatus("idle");
      requestAnimationFrame(() => {
        qrPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the payment QR.");
    } finally {
      setStarting(false);
    }
  }

  function resetTopUp() {
    setPending(null);
    setStatus("idle");
    setQrDataUrl(null);
    setError(null);
  }

  async function copyOrder() {
    if (!pending) return;
    try {
      await navigator.clipboard.writeText(pending.orderNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard is optional */ }
  }

  if (userLoading) return <div className="card h-96 animate-pulse" />;
  if (!user) {
    return (
      <div className="card p-8 text-center">
        <Wallet className="mx-auto mb-3 h-8 w-8 text-fox-primary" />
        <p className="text-fox-muted mb-4">Sign in with Telegram to use your wallet.</p>
        <a href="/login" className="btn-primary text-sm">Sign in</a>
      </div>
    );
  }

  const selectedAmount = Number(amount) || 0;
  const terminal = status !== "idle";

  return (
    <section id="wallet" className="space-y-5">
      <div className="card-glow overflow-hidden border border-fox-primary/20">
        <div className="flex items-center justify-between gap-4 border-b border-fox-border/60 p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-fox-primary to-fox-accent text-black shadow-lg shadow-fox-primary/20">
              <Wallet className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-fox-muted">Wallet balance</p>
              <p className="font-display text-3xl font-bold text-fox-primary">{format(user.walletUsd)}</p>
            </div>
          </div>
          <span className="rounded-lg border border-fox-primary/30 bg-fox-primary/10 px-3 py-2 text-xs font-bold text-fox-primary">KHQR</span>
        </div>

        <div className="p-5 sm:p-6">
          <div className="mb-6 flex items-center gap-3 rounded-xl border border-green-400/30 bg-green-400/10 px-4 py-3 text-sm">
            <ShieldCheck className="h-5 w-5 shrink-0 text-green-400" />
            <span><b className="text-green-300">Verified payments.</b> Your wallet is credited after payment is confirmed.</span>
          </div>

          {!pending ? (
            <form onSubmit={createQr} className="space-y-5">
              <div>
                <label className="label">Amount in USD</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-3xl font-bold text-fox-primary">$</span>
                  <input type="number" min="1" max="1000" step="0.25" value={amount} onChange={(e) => setAmount(e.target.value)} className="input pl-11 pr-16 text-3xl font-bold" />
                  <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rounded-md border border-fox-border px-2 py-1 text-xs text-fox-muted">USD</span>
                </div>
                <p className="mt-2 text-xs text-fox-muted">Minimum $1.00 · Maximum $1000.00 per top-up</p>
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold">Quick pick</p>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {QUICK_AMOUNTS.map((value) => (
                    <button key={value} type="button" onClick={() => setAmount(String(value))} className={`rounded-xl border px-2 py-3 text-sm font-bold transition-colors ${Number(amount) === value ? "border-fox-primary bg-fox-primary/20 text-fox-primary" : "border-fox-border bg-fox-card/60 hover:border-fox-primary/60"}`}>
                      ${value}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-dashed border-fox-primary/50 bg-fox-primary/5 p-4 text-sm">
                <div className="flex justify-between text-fox-muted"><span>You pay</span><b className="text-fox-text">{format(selectedAmount)}</b></div>
                <div className="mt-3 flex justify-between border-t border-fox-primary/20 pt-3"><span className="flex items-center gap-2"><Wallet className="h-4 w-4 text-fox-primary" />You receive</span><b className="text-xl text-fox-primary">{format(selectedAmount)}</b></div>
              </div>

              {error && <p className="text-sm text-red-400">{error}</p>}
              <button type="submit" disabled={starting || selectedAmount < 1} className="btn-primary flex w-full items-center justify-center gap-2 py-3 disabled:opacity-50">
                {starting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
                {starting ? "Creating QR…" : "Create payment QR"}
                {!starting && <ArrowRight className="h-4 w-4" />}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              {status === "paid" ? (
                <div className="rounded-xl border border-green-400/30 bg-green-400/10 p-6 text-center"><CheckCircle2 className="mx-auto mb-3 h-10 w-10 text-green-400" /><h3 className="font-display text-xl font-bold">Wallet credited</h3><p className="mt-1 text-sm text-fox-muted">{format(pending.amountUsd)} has been added to your wallet.</p></div>
              ) : status === "failed" || status === "expired" ? (
                <div className="rounded-xl border border-red-400/30 bg-red-400/10 p-6 text-center"><XCircle className="mx-auto mb-3 h-10 w-10 text-red-400" /><h3 className="font-display text-xl font-bold">{status === "expired" ? "QR expired" : "Payment failed"}</h3><p className="mt-1 text-sm text-fox-muted">You can create a new payment QR.</p></div>
              ) : (
                <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <div ref={qrPanelRef} className="rounded-2xl bg-white p-4 text-center"><p className="mb-3 text-sm font-bold text-gray-900">Scan to pay {format(pending.amountUsd)}</p>{qrDataUrl ? (
                    // Locally generated QR data URL is intentionally unoptimized.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrDataUrl} alt="Wallet payment QR code" width={320} height={320} className="mx-auto w-full max-w-[320px]" />
                  ) : <div className="flex aspect-square items-center justify-center text-sm text-gray-500">Preparing QR…</div>}</div>
                  <div className="space-y-3"><div className="rounded-xl border border-fox-primary/30 bg-fox-primary/5 p-4"><div className="flex items-center gap-2 text-sm font-semibold"><Clock3 className="h-4 w-4 text-fox-primary" />Waiting for payment</div><p className="mt-2 text-xs text-fox-muted">Your wallet will update automatically after KHPay confirms the payment.</p>{remainingMs !== null && <p className="mt-2 font-mono text-lg text-fox-primary">{Math.floor(remainingMs / 60000)}:{String(Math.floor((remainingMs % 60000) / 1000)).padStart(2, "0")}</p>}</div><button type="button" onClick={copyOrder} className="btn-ghost flex w-full items-center justify-center gap-2 text-sm"><Copy className="h-4 w-4" />{copied ? "Copied" : `Order ${pending.orderNumber}`}</button>{pending.paymentUrl && <a href={pending.paymentUrl} target="_blank" rel="noreferrer" className="btn-primary flex w-full items-center justify-center gap-2 text-sm">Open payment page <ArrowRight className="h-4 w-4" /></a>}</div>
                </div>
              )}
              {terminal && <button type="button" onClick={resetTopUp} className="btn-ghost w-full text-sm">Create another QR</button>}
            </div>
          )}
        </div>
      </div>

      <div className="card p-5 sm:p-6">
        <h2 className="mb-4 font-display font-bold">Wallet transactions</h2>
        {loadingTransactions ? <div className="py-4 text-sm text-fox-muted">Loading…</div> : transactions.length === 0 ? <p className="py-4 text-sm text-fox-muted">No transactions yet.</p> : <div className="divide-y divide-fox-border/50">{transactions.map((tx) => { const positive = tx.amountCents > 0; return <div key={tx.id} className="flex items-center justify-between gap-3 py-3"><div className="flex min-w-0 items-center gap-3"><div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${positive ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>{positive ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</div><div className="min-w-0"><p className="truncate text-sm font-medium">{TYPE_LABEL[tx.type] ?? tx.type}</p><p className="truncate text-xs text-fox-muted">{tx.note || "—"} · {new Date(tx.createdAt).toLocaleString()}</p></div></div><div className="shrink-0 text-right"><p className={`text-sm font-bold ${positive ? "text-green-400" : "text-red-400"}`}>{positive ? "+" : ""}${(tx.amountCents / 100).toFixed(2)}</p><p className="text-xs text-fox-muted">bal ${(tx.balanceAfterCents / 100).toFixed(2)}</p></div></div>; })}</div>}
      </div>
    </section>
  );
}
