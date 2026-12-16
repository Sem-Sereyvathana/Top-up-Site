"use client";

import { useCallback, useEffect, useState } from "react";

interface Customer {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  telegramId: string | null;
  telegramUsername: string | null;
  avatarUrl: string | null;
  points: number;
  walletCents: number;
  active: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  _count: { orders: number };
}

const fmtUsd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function label(c: Customer) {
  return c.name || (c.telegramUsername ? `@${c.telegramUsername}` : null) || c.email || c.telegramId || c.id;
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/admin/users?scope=customers${q ? `&q=${encodeURIComponent(q)}` : ""}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok) setCustomers(data.users ?? []);
    else setError(data.error || "Failed to load customers");
    setLoading(false);
  }, [q]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function adjustWallet(c: Customer) {
    const input = window.prompt(`Wallet adjustment for ${label(c)} (current: ${fmtUsd(c.walletCents)})\nEnter USD, negative to deduct:`);
    if (!input) return;
    const usd = Number(input);
    if (!Number.isFinite(usd) || usd === 0) return;
    const note = window.prompt("Reason (required — goes to the audit log):");
    if (!note?.trim()) return alert("A note is required for wallet adjustments.");
    setBusyId(c.id); setError(null);
    try {
      const res = await fetch("/api/admin/wallet", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: c.id, deltaCents: Math.round(usd * 100), note: note.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to adjust wallet");
      await load();
    } catch (e: any) { setError(e.message); } finally { setBusyId(null); }
  }

  async function adjustPoints(c: Customer) {
    const input = window.prompt(`Points adjustment for ${label(c)} (current: ${c.points})\nEnter points, negative to deduct:`);
    if (!input) return;
    const delta = Number(input);
    if (!Number.isInteger(delta) || delta === 0) return;
    const note = window.prompt("Reason (optional):") || undefined;
    setBusyId(c.id); setError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: c.id, delta, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to adjust points");
      await load();
    } catch (e: any) { setError(e.message); } finally { setBusyId(null); }
  }

  return (
    <div className="p-4 sm:p-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3 mb-2">
        <div>
          <h1 className="font-display text-2xl font-bold">Customers</h1>
          <p className="text-fox-muted text-sm mt-1">Normal registered customers. Manage wallet balance and loyalty points here.</p>
        </div>
        <a href="/admin/users" className="text-xs text-fox-primary hover:underline">Manage resellers →</a>
      </div>
      <input
        className="input mb-4 max-w-xl"
        placeholder="Search Telegram ID or @username…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {error && <div className="mb-4 rounded-lg border border-red-400/40 bg-red-400/10 px-4 py-2 text-sm text-red-300">{error}</div>}
      {loading ? <div className="text-fox-muted text-sm">Loading…</div> : customers.length === 0 ? (
        <div className="card p-10 text-center text-fox-muted text-sm">No normal customers match this search.</div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase tracking-wider text-fox-muted border-b border-fox-border">
              <tr><th className="py-3 px-4">Customer</th><th className="py-3 px-4">Telegram</th><th className="py-3 px-4 text-right">Wallet</th><th className="py-3 px-4 text-right">Points</th><th className="py-3 px-4 text-right">Orders</th><th className="py-3 px-4">Last login</th><th className="py-3 px-4 text-right">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-fox-border/60">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-fox-surface/40">
                  <td className="py-2 px-4"><div className="font-medium">{label(c)}</div><div className="text-xs text-fox-muted">{c.email || c.phone || "No email/phone"}</div></td>
                  <td className="py-2 px-4 text-xs"><div>{c.telegramUsername ? `@${c.telegramUsername}` : "—"}</div><div className="text-fox-muted">{c.telegramId || "No ID"}</div></td>
                  <td className="py-2 px-4 text-right font-medium">{fmtUsd(c.walletCents)}</td>
                  <td className="py-2 px-4 text-right">{c.points.toLocaleString()}</td>
                  <td className="py-2 px-4 text-right">{c._count.orders}</td>
                  <td className="py-2 px-4 text-xs text-fox-muted whitespace-nowrap">{c.lastLoginAt ? new Date(c.lastLoginAt).toLocaleDateString() : "Never"}</td>
                  <td className="py-2 px-4"><div className="flex justify-end gap-2"><button type="button" className="btn-ghost text-xs" disabled={busyId === c.id} onClick={() => adjustWallet(c)}>Wallet ±</button><button type="button" className="btn-ghost text-xs" disabled={busyId === c.id} onClick={() => adjustPoints(c)}>Points ±</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
