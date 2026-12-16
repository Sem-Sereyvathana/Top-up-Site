"use client";

import { useCallback, useEffect, useState } from "react";

interface UserRow {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  telegramId: string | null;
  telegramUsername: string | null;
  avatarUrl: string | null;
  points: number;
  active: boolean;
  isReseller: boolean;
  walletCents: number;
  createdAt: string;
  lastLoginAt: string | null;
  _count: { orders: number };
}

const fmtUsd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function AccountCell({ u }: { u: UserRow }) {
  const primary =
    u.name || u.email || u.phone || (u.telegramUsername ? `@${u.telegramUsername}` : null) || u.id;
  const subBits = [u.email, u.phone].filter(Boolean) as string[];
  if (u.telegramUsername) subBits.push(`@${u.telegramUsername}`);
  if (u.telegramId) subBits.push(`TG ${u.telegramId}`);
  return (
    <div className="flex items-center gap-3 min-w-0">
      {u.avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={u.avatarUrl} alt="" className="h-8 w-8 rounded-full object-cover shrink-0" />
      ) : (
        <div className="h-8 w-8 rounded-full bg-fox-primary/15 text-fox-primary flex items-center justify-center text-sm font-bold shrink-0">
          {(primary || "?").charAt(0).toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <div className="font-medium truncate">
          {primary}
          {!u.active && (
            <span className="ml-2 rounded-full bg-red-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-red-300">
              Banned
            </span>
          )}
        </div>
        <div className="text-xs text-fox-muted truncate">{subBits.join(" · ") || "No contact info"}</div>
      </div>
    </div>
  );
}

function UserTable({
  users,
  busyId,
  onToggleReseller,
  onWallet,
  onPoints,
  emptyText,
}: {
  users: UserRow[];
  busyId: string | null;
  onToggleReseller: (u: UserRow) => void;
  onWallet: (u: UserRow) => void;
  onPoints: (u: UserRow) => void;
  emptyText: string;
}) {
  if (users.length === 0) {
    return <div className="card p-8 text-center text-fox-muted text-sm">{emptyText}</div>;
  }
  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wider text-fox-muted border-b border-fox-border">
          <tr>
            <th className="py-3 px-4">Account</th>
            <th className="py-3 px-4 text-right">Wallet</th>
            <th className="py-3 px-4 text-right">Points</th>
            <th className="py-3 px-4 text-right">Orders</th>
            <th className="py-3 px-4">Last login</th>
            <th className="py-3 px-4 text-right"></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-fox-border/60">
          {users.map((u) => (
            <tr key={u.id} className="hover:bg-fox-surface/40">
              <td className="py-2 px-4">
                <AccountCell u={u} />
              </td>
              <td className="py-2 px-4 text-right font-medium">{fmtUsd(u.walletCents)}</td>
              <td className="py-2 px-4 text-right">{u.points.toLocaleString()}</td>
              <td className="py-2 px-4 text-right">{u._count.orders}</td>
              <td className="py-2 px-4 text-xs text-fox-muted whitespace-nowrap">
                {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : "Never"}
              </td>
              <td className="py-2 px-4 text-right">
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    disabled={busyId === u.id}
                    onClick={() => onToggleReseller(u)}
                    className={
                      u.isReseller
                        ? "text-xs rounded-lg px-3 py-1.5 font-semibold border border-red-400/40 text-red-300 hover:bg-red-500/10"
                        : "btn-primary !px-3 !py-1.5 text-xs"
                    }
                  >
                    {u.isReseller ? "Remove reseller" : "Make reseller"}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost text-xs disabled:opacity-50"
                    disabled={busyId === u.id}
                    onClick={() => onWallet(u)}
                  >
                    Wallet ±
                  </button>
                  <button
                    type="button"
                    className="btn-ghost text-xs disabled:opacity-50"
                    disabled={busyId === u.id}
                    onClick={() => onPoints(u)}
                  >
                    Points
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Admin: Resellers only. Normal registered customers are managed under Customers.
// Search accepts Telegram ID or @username (plus legacy contact fields for convenience).
export default function AdminUsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [search, setSearch] = useState(""); // committed search (Enter / debounce)

  const load = useCallback(async (query: string) => {
    setLoading(true);
    const res = await fetch(`/api/admin/users${query ? `?q=${encodeURIComponent(query)}` : ""}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok) setUsers(data.users ?? []);
    setLoading(false);
  }, []);

  // Debounced live search.
  useEffect(() => {
    const t = setTimeout(() => setSearch(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    load(search);
  }, [search, load]);

  function fail(data: any, fallback: string) {
    setError(data?.error || fallback);
  }

  async function toggleReseller(u: UserRow) {
    const next = !u.isReseller;
    if (
      !window.confirm(
        next
          ? `Grant RESELLER prices to ${u.name || u.email || u.phone || u.id}?`
          : `Revoke reseller prices from ${u.name || u.email || u.phone || u.id}?`
      )
    )
      return;
    setBusyId(u.id);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id, isReseller: next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to update reseller status");
      await load(search);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function adjustWallet(u: UserRow) {
    const label = u.name || u.email || u.phone || u.id;
    const input = window.prompt(
      `Wallet adjustment for ${label} (current: ${fmtUsd(u.walletCents)})\nEnter amount in USD, negative to deduct:`
    );
    if (!input) return;
    const usd = parseFloat(input);
    if (!Number.isFinite(usd) || usd === 0) return;
    const note = window.prompt("Reason (required — goes to the audit log):");
    if (!note || !note.trim()) {
      alert("A note is required for wallet adjustments.");
      return;
    }
    setBusyId(u.id);
    setError(null);
    try {
      const res = await fetch("/api/admin/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id, deltaCents: Math.round(usd * 100), note: note.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to adjust wallet");
      await load(search);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function adjustPoints(u: UserRow) {
    const label = u.name || u.email || u.phone || u.id;
    const input = window.prompt(`Points to add for ${label} (use a negative number to deduct):`);
    if (!input) return;
    const delta = parseInt(input, 10);
    if (!Number.isFinite(delta) || delta === 0) return;
    const note = window.prompt("Note for this adjustment (optional):") || undefined;

    setBusyId(u.id);
    setError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: u.id, delta, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to adjust points");
      await load(search);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  // Add a reseller by pasting a raw Telegram ID / @username / t.me link.
  async function addByRef() {
    const ref = window.prompt(
      "Add reseller — paste their Telegram ID (e.g. 123456789), @username, or a t.me/username link.\n" +
        "Tip: customers can get their ID from your bot with /myid."
    );
    if (!ref || !ref.trim()) return;
    setBusyId("add-ref");
    setError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ref: ref.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to add reseller");
      setQ(data.user?.telegramId || data.user?.name || "");
      await load(q);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  const resellers = users;

  return (
    <div className="p-4 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Resellers</h1>
          <p className="text-fox-muted text-sm mt-1">
            Reseller accounts only — search by Telegram ID or @username. Manage reseller access, rates, wallet and points.
          </p>
        </div>
        <button type="button" className="btn-primary text-sm" disabled={busyId === "add-ref"} onClick={addByRef}>
          {busyId === "add-ref" ? "Adding…" : "＋ Add by Telegram ID"}
        </button>
      </div>

      <input
        className="input mb-6 max-w-xl"
        placeholder="Search Telegram ID or @username…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      {error && (
        <div className="mb-4 rounded-lg border border-red-400/40 bg-red-400/10 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-fox-muted text-sm">Loading…</div>
      ) : (
        <div className="space-y-8">
          <section>
            <h2 className="font-display text-lg font-bold mb-2">
              Resellers{" "}
              <span className="text-sm font-normal text-fox-muted">({resellers.length})</span>
            </h2>
            <UserTable
              users={resellers}
              busyId={busyId}
              onToggleReseller={toggleReseller}
              onWallet={adjustWallet}
              onPoints={adjustPoints}
              emptyText={
                search
                  ? "No resellers match this search."
                  : "No resellers yet — search for an account and press Make reseller, or use ＋ Add by Telegram ID."
              }
            />
          </section>
        </div>
      )}
    </div>
  );
}
