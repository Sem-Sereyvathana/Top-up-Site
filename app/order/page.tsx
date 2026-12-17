"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import GiftCodesCard from "@/components/GiftCodesCard";
import Link from "next/link";
import { Package, CheckCircle2, XCircle, Truck, CreditCard, History, PlayCircle, X } from "lucide-react";
import { isGiftcardGame, isQuickLoginGame } from "@/lib/utils";
import { isNonCurrencyPackage } from "@/lib/productDisplay";
import { usePublicSettings } from "@/components/PublicSettingsProvider";

// Per-request rendering: see the CSP nonce note in app/admin/login/page.tsx.
export const dynamic = "force-dynamic";
import { toTelegramUrlWithText } from "@/lib/telegramLink";
import T from "@/components/LocalizedText";

interface OrderInfo {
  orderNumber: string;
  status: string;
  gameName: string;
  gameSlug?: string;
  currencyName?: string;
  giftcardTutorialUrl?: string | null;
  productName: string;
  items?: { name: string; amount: number; bonus: number; supplierOfferId?: string | null; quantity: number; unitPriceUsd: number }[];
  playerUid: string;
  amountUsd: number;
  amountKhr?: number | null;
  paymentMethod: string;
  createdAt: string;
  paidAt: string | null;
  deliveredAt: string | null;
  giftCode?: string | null;
  // Same codes grouped per pack (e.g. "279 Robux" -> [code, code]).
  giftCodes?: { label: string; codes: string[] }[];
  // The supplier refused the pack because the account's region doesn't match.
  // The money was already returned to the buyer's wallet.
  regionMismatch?: boolean;
}

const TIMELINE_STEPS = [
  { key: "PENDING", label: "Order Created", Icon: Package },
  // PAID is retained internally, but is presented as Processing to the buyer.
  { key: "PAID", label: "Processing", Icon: CreditCard },
  { key: "DELIVERED", label: "Delivered", Icon: Truck },
];

const STATUS_ORDER: Record<string, number> = {
  PENDING: 0,
  PAID: 1,
  PROCESSING: 1,
  DELIVERED: 2,
  FAILED: -1,
  REFUNDED: -1,
  CANCELLED: -1,
};

const STATUS_META: Record<string, { label: string; color: string; desc: string }> = {
  PENDING: { label: "Awaiting Payment", color: "text-yellow-400 border-yellow-400/40 bg-yellow-400/10", desc: "Waiting for your payment" },
  // PAID is an internal payment state; the customer-facing state is Processing.
  PAID: { label: "Processing", color: "text-blue-400 border-blue-400/40 bg-blue-400/10", desc: "Processing your top-up" },
  PROCESSING: { label: "Processing", color: "text-blue-400 border-blue-400/40 bg-blue-400/10", desc: "Delivering credits to your account" },
  DELIVERED: { label: "Delivered", color: "text-green-400 border-green-400/40 bg-green-400/10", desc: "Credits sent to your account!" },
  FAILED: { label: "Failed", color: "text-red-400 border-red-400/40 bg-red-400/10", desc: "Something went wrong — contact support" },
  REFUNDED: { label: "Refunded", color: "text-fox-muted border-fox-border bg-fox-card", desc: "Order refunded" },
  CANCELLED: { label: "Cancelled", color: "text-fox-muted border-fox-border bg-fox-card", desc: "Order was cancelled" },
};

export default function OrderPage() {
  const searchParams = useSearchParams();
  const { supportTelegram } = usePublicSettings();
  const [order, setOrder] = useState<OrderInfo | null>(null);
  const [loading, setLoading] = useState(false);
  // Gift-card tutorial is configured per game in Admin → Games.
  const [redeemVideoUrl, setRedeemVideoUrl] = useState<string | null>(null);
  const [showRedeemVideo, setShowRedeemVideo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const TERMINAL_STATUSES = new Set(["DELIVERED", "FAILED", "REFUNDED", "CANCELLED"]);

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  const startPolling = useCallback(
    (orderNum: string) => {
      stopPolling();
      pollRef.current = setInterval(async () => {
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(orderNum)}`);
          if (!res.ok) return;
          const data: OrderInfo = await res.json();
          setOrder(data);
          if (TERMINAL_STATUSES.has(data.status)) stopPolling();
        } catch {
          /* silent */
        }
      }, 3000);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stopPolling]
  );

  useEffect(() => stopPolling, [stopPolling]);

  useEffect(() => {
    if (order?.giftcardTutorialUrl !== undefined) setRedeemVideoUrl(order.giftcardTutorialUrl || null);
  }, [order?.giftcardTutorialUrl]);

  // Auto-lookup when returning from KHPay payment with ?number=RT-XXXX
  useEffect(() => {
    const num = searchParams?.get("number");
    if (num && !order && !loading) {
      const upperNum = num.trim().toUpperCase();
      setLoading(true);
      setError(null);
      (async () => {
        try {
          const res = await fetch(`/api/orders/${encodeURIComponent(upperNum)}`);
          if (!res.ok) {
            const d = await res.json().catch(() => ({}));
            throw new Error(d.error || "Order not found");
          }
          const data: OrderInfo = await res.json();
          setOrder(data);
          if (!TERMINAL_STATUSES.has(data.status)) startPolling(data.orderNumber);
        } catch (err: any) {
          setError(err.message);
        } finally {
          setLoading(false);
        }
      })();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const meta = order ? STATUS_META[order.status] : null;
  const currentStep = order ? STATUS_ORDER[order.status] ?? -1 : -1;
  const isFailed = order ? currentStep === -1 : false;
  const isPolling = order ? !TERMINAL_STATUSES.has(order.status) : false;

  const cartCurrencyTotal = order?.items && order.items.length > 0 && order.items.every((item) => !isNonCurrencyPackage(item))
    ? order.items.reduce((sum, item) => sum + (Math.max(0, item.amount) + Math.max(0, item.bonus)) * item.quantity, 0)
    : 0;

  const adminTelegramUrl = order
    ? toTelegramUrlWithText(
        supportTelegram,
        `Hello Admin, I need help with order ${order.orderNumber}.`,
      )
    : null;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16 sm:px-6 lg:px-8">
        {loading && !order && (
          <div className="card h-40 animate-pulse mb-8" />
        )}

        {error && (
          <div className="card p-6 mb-8 text-center">
            <p className="text-sm text-red-400 flex items-center justify-center gap-2 mb-4">
              <XCircle className="h-4 w-4 shrink-0" strokeWidth={2} />
              {error}
            </p>
            <Link href="/history" className="btn-ghost inline-flex items-center gap-2">
              <History className="h-4 w-4" strokeWidth={2} />
              View order history
            </Link>
          </div>
        )}

        {!loading && !order && !error && (
          <div className="card p-8 mb-8 text-center">
            <p className="text-sm text-fox-muted mb-4">
              We couldn&apos;t find an order number in this link. You can view all your past orders in History.
            </p>
            <Link href="/history" className="btn-primary inline-flex items-center gap-2">
              <History className="h-4 w-4" strokeWidth={2} />
              Go to History
            </Link>
          </div>
        )}

        {order && meta && (
          <div className="card overflow-hidden fade-up">
            <div className="p-5 sm:p-6 border-b border-fox-border">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-widest text-fox-muted mb-1">Order</p>
                  <p className="font-mono font-bold text-lg sm:text-xl">{order.orderNumber}</p>
                </div>
                <div className={`rounded-full border px-3 py-1 text-xs font-semibold ${meta.color}`}>{meta.label}</div>
              </div>
              {isPolling && (
                <div className="flex items-center gap-2 mt-2 text-xs text-fox-muted">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-green-400" />
                  </span>
                  Auto-updating every 3 seconds
                </div>
              )}
            </div>

            {!isFailed && (
              <div className="px-5 sm:px-6 py-6 border-b border-fox-border">
                <div className="flex items-center justify-between">
                  {TIMELINE_STEPS.map((step, i) => {
                    const isReached = currentStep >= i;
                    const isCurrent = currentStep === i;
                    return (
                      <div key={step.key} className="flex flex-1 items-center">
                        <div className="flex flex-col items-center gap-2">
                          <div
                            className={`relative flex h-10 w-10 sm:h-12 sm:w-12 items-center justify-center rounded-full border-2 transition-all duration-700 ${
                              isReached
                                ? "border-green-400 bg-green-400/20 text-green-400"
                                : "border-fox-border bg-fox-card text-fox-muted"
                            }`}
                          >
                            {isReached ? (
                              <CheckCircle2 className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2.5} />
                            ) : (
                              <step.Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={2} />
                            )}
                            {isCurrent && (
                              <span className="absolute inset-0 rounded-full border-2 border-green-400 animate-ping opacity-30" />
                            )}
                          </div>
                          <span
                            className={`text-[10px] sm:text-xs font-medium text-center ${
                              isReached ? "text-green-400" : "text-fox-muted"
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>

                        {i < TIMELINE_STEPS.length - 1 && (
                          <div className="flex-1 mx-2 sm:mx-3">
                            <div className="relative h-1 rounded-full bg-fox-border overflow-hidden">
                              <div
                                className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-green-400 to-green-500 transition-all duration-1000 ease-out ${
                                  currentStep > i ? "w-full" : "w-0"
                                }`}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {isFailed && (
              <div className="px-5 sm:px-6 py-5 border-b border-fox-border">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-red-400/60 bg-red-400/10 text-red-400">
                    <XCircle className="h-5 w-5" strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="font-semibold text-red-400">{meta.label}</p>
                    <p className="text-sm text-fox-muted">{meta.desc}</p>
                  </div>
                </div>
              </div>
            )}

            <div className="p-5 sm:p-6 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-fox-muted">Game</span>
                <span className="font-medium">{order.gameName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-fox-muted">Package</span>
                <span className="font-medium">
                  {order.items && order.items.length > 0
                    ? `${order.items.reduce((sum, it) => sum + it.quantity, 0)} package${order.items.length > 1 ? "s" : ""}`
                    : order.productName}
                </span>
              </div>
              {order.items && order.items.length > 0 && (
                <>
                  <div className="flex justify-between">
                    <span className="text-fox-muted">Breakdown</span>
                    <span className="text-right text-xs text-fox-muted space-y-0.5">
                      {order.items.map((it, i) => (
                        <div key={i}>
                          {it.name}{it.quantity > 1 ? ` ×${it.quantity}` : ""}
                        </div>
                      ))}
                    </span>
                  </div>
                  {cartCurrencyTotal > 0 && (
                    <div className="flex justify-between text-xs text-fox-muted">
                      <span>Total {order.currencyName || "currency"}</span>
                      <span className="font-semibold">{cartCurrencyTotal.toLocaleString()}</span>
                    </div>
                  )}
                </>
              )}
              {order.gameSlug !== "robux-giftcard" && (
                <div className="flex justify-between">
                  <span className="text-fox-muted">Player UID</span>
                  <span className="font-mono">{order.playerUid}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-fox-muted">Payment</span>
                <span className="font-medium">{order.paymentMethod.replace("_", " ")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-fox-muted">Amount</span>
                <span className="font-bold text-fox-primary">${order.amountUsd.toFixed(2)}</span>
              </div>
              <div className="border-t border-fox-border pt-3 space-y-3">
                <div className="flex justify-between text-xs">
                  <span className="text-fox-muted">Created</span>
                  <span>{new Date(order.createdAt).toLocaleString()}</span>
                </div>
                {order.paidAt && (
                  <div className="flex justify-between text-xs">
                    <span className="text-fox-muted">Paid</span>
                    <span>{new Date(order.paidAt).toLocaleString()}</span>
                  </div>
                )}
                {order.deliveredAt && (
                  <div className="flex justify-between text-xs">
                    <span className="text-fox-muted">Delivered</span>
                    <span className="text-green-400">{new Date(order.deliveredAt).toLocaleString()}</span>
                  </div>
                )}
              </div>
            </div>

            {order.regionMismatch && (
              <div className="mx-5 sm:mx-6 mb-5 sm:mb-6 rounded-lg border border-yellow-500/40 bg-yellow-500/10 p-4 text-sm text-yellow-200">
                <p className="font-semibold mb-1">This pack isn&apos;t for your account&apos;s region</p>
                <p>
                  Your account is in a region this pack doesn&apos;t cover, so the top-up couldn&apos;t be
                  delivered. <strong>Your money has been refunded to your wallet</strong> — you can use it
                  on the right page for your region, or on any other order.
                </p>
                <Link
                  href="/"
                  className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl border border-fox-primary/40 bg-fox-primary/10 px-4 py-2 text-sm font-semibold text-fox-primary transition-colors hover:bg-fox-primary/20"
                >
                  Browse games
                </Link>
              </div>
            )}

            {order.status === "FAILED" && (
              <div className="mx-5 sm:mx-6 mb-5 sm:mb-6 rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
                Something went wrong. Please contact <strong>@sharustore</strong> on Telegram with your order number.
              </div>
            )}

            {order.status === "DELIVERED" && (
              <div className="mx-5 sm:mx-6 mb-5 sm:mb-6 space-y-3">
                <div className="rounded-lg border border-green-500/40 bg-green-500/10 p-4 text-sm text-green-300 flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 shrink-0" strokeWidth={2} />
                  {isGiftcardGame({ slug: order.gameSlug || "" })
                    ? "Your gift card is ready! Your code is below."
                    : "Your credits have been delivered! Check your in-game account."}
                </div>
                {order.giftCodes && order.giftCodes.length > 0 && (
                  <GiftCodesCard groups={order.giftCodes} />
                )}
                {isGiftcardGame({ slug: order.gameSlug || "" }) ? (
                  // Gift cards need a code redeemed — point the buyer at the
                  // admin's how-to video instead of a share link.
                  <button
                    type="button"
                    onClick={() => setShowRedeemVideo(true)}
                    className="flex items-center justify-center gap-2 w-full rounded-xl border border-fox-primary/40 bg-fox-primary/10 hover:bg-fox-primary/20 text-fox-primary py-3 text-sm font-semibold transition-colors"
                  >
                    <PlayCircle className="h-4 w-4" strokeWidth={2} />
                    <T en="Tap here to see how to redeem your code" km="ចុចទីនេះដើម្បីមើលរបៀបប្រើកូដ" />
                  </button>
                ) : null}
              </div>
            )}

            {order.gameSlug &&
              isQuickLoginGame({ slug: order.gameSlug }) &&
              ["PAID", "PROCESSING"].includes(order.status) &&
              (() => {
                return (
                  <div className="mx-5 sm:mx-6 mb-5 sm:mb-6 space-y-2">
                    <p className="text-sm text-fox-muted text-center">
                      <T en="Send your order number to the Admin on Telegram so they can process it right away." km="សូមផ្ញើលេខការបញ្ជាទិញរបស់អ្នកទៅ Admin តាម Telegram ដើម្បីដំណើរការភ្លាមៗ។" />
                    </p>
                    {adminTelegramUrl ? (
                      <a
                        href={adminTelegramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 w-full rounded-xl bg-fox-primary hover:brightness-110 text-black py-3.5 text-sm font-bold transition"
                      >
                        <T en="Continue with Admin" km="បន្តជាមួយ Admin" />
                      </a>
                    ) : (
                      <p className="rounded-xl border border-yellow-400/40 bg-yellow-400/10 px-4 py-3 text-center text-sm text-yellow-200">
                        <T en="Admin Telegram is currently unavailable. Please try again later." km="Admin Telegram មិនទាន់អាចប្រើបានទេ។ សូមព្យាយាមម្តងទៀតពេលក្រោយ។" />
                      </p>
                    )}
                  </div>
                );
              })()}

            <div className="mx-5 sm:mx-6 mb-5 sm:mb-6">
              <Link
                href="/"
                className="flex w-full items-center justify-center rounded-xl bg-fox-primary px-4 py-3.5 text-sm font-bold text-black transition hover:brightness-110"
              >
                <T en="Back" km="ត្រឡប់ក្រោយ" />
              </Link>
            </div>
          </div>
        )}
      </main>
      <Footer />

      {/* "How to redeem" popup — content is the admin-managed clip. An empty
          setting falls back to a short written hint, so the button never
          opens a dead box. */}
      {showRedeemVideo && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="How to redeem your code"
        >
          <div
            aria-hidden
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            onClick={() => setShowRedeemVideo(false)}
          />
          <div className="relative w-full max-w-2xl rounded-2xl border border-fox-border bg-fox-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-fox-border px-5 py-3">
              <h2 className="font-display font-bold"><T en="How to redeem your code" km="របៀបប្រើកូដ" /></h2>
              <button
                type="button"
                onClick={() => setShowRedeemVideo(false)}
                aria-label="Close"
                className="rounded-lg p-1.5 text-fox-muted hover:bg-fox-surface hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4 p-4 sm:p-5">
              {/* Video always sits above the written steps — the steps stay
                  visible whether or not a clip is configured. */}
              {redeemVideoUrl && (
                <div className="space-y-2">
                  {/youtube\.com|youtu\.be|vimeo\.com|facebook\.com/i.test(redeemVideoUrl) ? (
                    <iframe
                      src={redeemVideoUrl}
                      title="How to redeem your code"
                      className="aspect-video w-full rounded-lg border border-fox-border"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      src={redeemVideoUrl}
                      controls
                      autoPlay
                      playsInline
                      className="w-full rounded-lg border border-fox-border bg-black"
                    />
                  )}
                  <p className="text-center text-[11px] text-fox-muted">
                    <T en="If the video doesn't play, read the steps below." km="ប្រសិនបើវីដេអូមិនដំណើរការ សូមអានការណែនាំខាងក្រោម។" />
                  </p>
                </div>
              )}

              <ol className="list-decimal space-y-2 pl-5 text-sm text-fox-text/90">
                <li>Go to <span className="font-mono text-fox-primary">roblox.com/redeem</span> and sign in.</li>
                <li>Enter the gift card code shown on this page.</li>
                <li>Confirm — the Robux (or credit) is added to your account.</li>
              </ol>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

