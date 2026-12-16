"use client";

import { useEffect, useState } from "react";
import AdminCopyButton from "@/components/admin/AdminCopyButton";
import OrderTelegramButton from "@/components/admin/OrderTelegramButton";

const DELIVERY_FILTERS = [
  { value: "ALL", label: "ALL PROCESSING" },
  { value: "DIRECT", label: "DIRECT" },
  { value: "MANUAL", label: "MANUAL" },
];

const PILL_COLORS: Record<string, string> = {
  PENDING: "bg-yellow-400/10 text-yellow-400 border-yellow-400/30",
  PAID: "bg-blue-400/10 text-blue-400 border-blue-400/30",
  DELIVERED: "bg-green-400/10 text-green-400 border-green-400/30",
  FAILED: "bg-red-400/10 text-red-400 border-red-400/30",
  REFUNDED: "bg-fox-muted/10 text-fox-muted border-fox-border",
  CANCELLED: "bg-fox-muted/10 text-fox-muted border-fox-border",
};

interface OrderRow {
  id: string;
  orderNumber: string;
  buyerUsername: string;
  customerContact: string | null;
  deliveryMode: string;
  amountUsd: number;
  status: string;
  createdAt: string;
  items: { name: string; quantity: number }[];
}

// Everything the admin needs to hand over a MANUAL item in one paste-able
// block: order, what was bought, who to send it to, and how much was paid.
function orderInfoText(o: OrderRow): string {
  const lines = o.items
    .map((it) => `• ${it.name}${it.quantity > 1 ? ` x${it.quantity}` : ""}`)
    .join("\n");
  return [
    "SHARU STORE",
    "────────────────────",
    "សួស្តី! ខ្ញុំនឹងបំពេញការបញ្ជាទិញរបស់អ្នកឥឡូវនេះ៖",
    `• ភ្ញៀវ : ${o.customerContact || "—"}`,
    `• In-game Username : ${o.buyerUsername}`,
    lines,
    `• តម្លៃ : $${o.amountUsd.toFixed(2)}`,
    "────────────────────",
    "សូមជួយធ្វើការសហការជាមួយខ្ញុំ។",
  ].join("\n");
}

export default function AdminGameItemOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [deliveryFilter, setDeliveryFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    const params = new URLSearchParams({ status: "PROCESSING", delivery: deliveryFilter, page: String(page) });
    const res = await fetch(`/api/admin/game-item-orders?${params}`);
    const data = await res.json();
    setOrders(data.orders);
    setTotalPages(data.totalPages);
    setLoading(false);

    try {
      const countRes = await fetch(`/api/admin/game-item-orders?status=PROCESSING&delivery=${deliveryFilter}&page=1`);
      const countData = await countRes.json();
      setPendingCount(countData.total ?? 0);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deliveryFilter, page]);

  async function markDelivered(order: OrderRow) {
    setUpdatingId(order.id);
    await fetch(`/api/admin/game-item-orders/${order.orderNumber}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "DELIVERED" }),
    });
    setUpdatingId(null);
    await load();
  }

  async function refundOrder(order: OrderRow) {
    if (!window.confirm(`Refund ${order.orderNumber}? Reserved stock will be released.`)) return;
    setUpdatingId(order.id);
    await fetch(`/api/admin/game-item-orders/${order.orderNumber}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "REFUNDED" }),
    });
    setUpdatingId(null);
    await load();
  }

  return (
    <div className="p-8">
      <h1 className="font-display text-3xl font-bold mb-2">Game Item Orders</h1>
      <p className="text-fox-muted mb-6">
        Paid game-item orders waiting for manual delivery. Completed and refunded items are kept in Orders.
      </p>

      {pendingCount > 0 && (
        <button
          onClick={() => {
            setDeliveryFilter("ALL");
            setPage(1);
          }}
          className="mb-6 flex w-full items-center justify-between rounded-2xl border border-fox-primary/50 bg-fox-primary/10 px-5 py-4 text-left transition-colors hover:bg-fox-primary/20"
        >
          <div className="flex items-center gap-3">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-fox-primary opacity-75" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-fox-primary" />
            </span>
            <div>
              <div className="font-display text-base font-bold text-fox-text">
                {pendingCount} order{pendingCount === 1 ? "" : "s"} waiting for delivery
              </div>
              <div className="text-xs text-fox-muted">Item Orders only shows paid orders waiting for manual delivery.</div>
            </div>
          </div>
          <span className="text-fox-primary">→</span>
        </button>
      )}

      <div className="card p-4 mb-6 flex gap-3">
        <div className="flex gap-1 flex-wrap">
          {DELIVERY_FILTERS.map((filter) => (
            <button
              key={filter.value}
              onClick={() => {
                setDeliveryFilter(filter.value);
                setPage(1);
              }}
              className={`px-3 py-1.5 text-xs rounded-lg font-semibold transition-colors ${
                deliveryFilter === filter.value ? "bg-fox-primary text-black" : "bg-fox-surface text-fox-muted hover:text-fox-text"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-fox-surface text-fox-muted text-xs uppercase tracking-wider">
              <tr>
                <th className="text-left px-5 py-3">Order #</th>
                <th className="text-left px-5 py-3">Items</th>
                <th className="text-left px-5 py-3">Username</th>
                <th className="text-left px-5 py-3">Contact</th>
                <th className="text-center px-5 py-3">Delivery</th>
                <th className="text-right px-5 py-3">Amount</th>
                <th className="text-left px-5 py-3">Status</th>
                <th className="text-left px-5 py-3">Created</th>
                <th className="text-right px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fox-border">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-5 py-12 text-center text-fox-muted">
                    Loading...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-16 text-center">
                    <div className="text-4xl mb-3">🎁</div>
                    <p className="text-fox-muted mb-1">No orders match these filters</p>
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className={`hover:bg-fox-surface/50 ${o.status === "PAID" ? "bg-fox-primary/5" : ""}`}>
                    <td className="px-5 py-3 font-mono text-fox-primary">{o.orderNumber}</td>
                    <td className="px-5 py-3 text-fox-muted text-xs">
                      {o.items.map((it, i) => (
                        <div key={i}>
                          {it.name}
                          {it.quantity > 1 ? ` ×${it.quantity}` : ""}
                        </div>
                      ))}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs">{o.buyerUsername}</td>
                    <td className="px-5 py-3 text-xs text-fox-muted">{o.customerContact || "—"}</td>
                    <td className="px-5 py-3 text-center">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          o.deliveryMode === "DIRECT" ? "bg-green-400/10 text-green-400" : "bg-yellow-400/10 text-yellow-400"
                        }`}
                      >
                        {o.deliveryMode}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right font-mono">${o.amountUsd.toFixed(2)}</td>
                    <td className="px-5 py-3">
                      <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${PILL_COLORS[o.status]}`}>
                        {o.status === "PAID" ? "PROCESSING" : o.status}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-fox-muted text-xs">{new Date(o.createdAt).toLocaleString()}</td>
                    <td className="px-5 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {o.deliveryMode === "DIRECT" ? (
                          // DIRECT: the admin delivers this alone using the
                          // buyer's username — nothing to discuss, so the
                          // only helpers needed are the username and the
                          // "done" button.
                          <>
                            <AdminCopyButton
                              value={o.buyerUsername}
                              label="Copy username"
                              title="Copy the buyer's in-game username"
                            />
                            {o.status === "PAID" && (
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => refundOrder(o)}
                                  disabled={updatingId === o.id}
                                  className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                                >
                                  Refund
                                </button>
                                <button
                                  onClick={() => markDelivered(o)}
                                  disabled={updatingId === o.id}
                                  className="rounded-lg border border-green-500/40 bg-green-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-green-300 transition-colors hover:bg-green-500/20 disabled:opacity-50"
                                >
                                  {updatingId === o.id ? "Saving…" : "Mark Delivered"}
                                </button>
                              </div>
                            )}
                          </>
                        ) : (
                          // MANUAL: the admin has to talk to the buyer first.
                          // Open their Telegram, or copy the order details to
                          // paste into the chat.
                          <>
                            <OrderTelegramButton
                              buyerTelegramUsername={o.customerContact}
                              orderNumber={o.orderNumber}
                            />
                            <AdminCopyButton
                              value={orderInfoText(o)}
                              label="Copy info"
                              title="Copy the Telegram-ready order information"
                            />
                            <span className="w-full text-right text-[10px] text-fox-muted">
                              1. Copy info · 2. Contact buyer · 3. Confirm every item · 4. Mark delivered
                            </span>
                            {o.status === "PAID" && (
                              <div className="flex gap-1.5">
                                <button
                                  onClick={() => refundOrder(o)}
                                  disabled={updatingId === o.id}
                                  className="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-red-300 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                                >
                                  Refund
                                </button>
                                <button
                                  onClick={() => markDelivered(o)}
                                  disabled={updatingId === o.id}
                                  className="rounded-lg border border-green-500/40 bg-green-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-green-300 transition-colors hover:bg-green-500/20 disabled:opacity-50"
                                >
                                  {updatingId === o.id ? "Saving…" : "Mark Delivered"}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="p-4 border-t border-fox-border flex justify-between items-center text-sm">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="btn-ghost disabled:opacity-40 text-xs py-1 px-3"
            >
              ← Prev
            </button>
            <span className="text-fox-muted">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="btn-ghost disabled:opacity-40 text-xs py-1 px-3"
            >
              Next →
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
