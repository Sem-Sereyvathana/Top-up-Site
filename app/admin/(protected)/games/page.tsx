"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { isGiftcardGame, isManualTopupGame } from "@/lib/utils";

export default function AdminGamesPage() {
  const [games, setGames] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);

  async function load() {
    setLoading(true);
    const response = await fetch("/api/admin/games", { credentials: "same-origin" });
    if (response.status === 401) {
      window.location.assign("/admin/login?next=/admin/games");
      return;
    }
    const res = await response.json();
    if (!response.ok || !Array.isArray(res)) {
      throw new Error(res?.error || "Failed to load games");
    }
    const telegramPremium = res.find((g: any) => g.slug === "telegram-premium");
    const telegramStars = res.find((g: any) => g.slug === "telegram-stars");
    const otherGames = res.filter(
      (g: any) => g.slug !== "telegram-premium" && g.slug !== "telegram-stars"
    );

    // Telegram is one storefront page, but remains two database records so
    // Premium and Stars can retain separate supplier/product catalogs.
    const telegram = telegramPremium || telegramStars
      ? {
          ...(telegramPremium || telegramStars),
          id: telegramPremium?.id || telegramStars?.id,
          slug: "telegram",
          name: "Telegram Premium & Stars",
          publisher: "Telegram",
          currencyName: "Premium & Stars",
          imageUrl: telegramPremium?.imageUrl || telegramStars?.imageUrl,
          active: !!telegramPremium?.active && !!telegramStars?.active,
          featured: !!telegramPremium?.featured || !!telegramStars?.featured,
          _count: {
            products: (telegramPremium?._count?.products || 0) + (telegramStars?._count?.products || 0),
            orders: (telegramPremium?._count?.orders || 0) + (telegramStars?._count?.orders || 0),
          },
          _telegramIds: [telegramPremium?.id, telegramStars?.id].filter(Boolean),
          _editGame: telegramPremium || telegramStars,
          _isTelegramCombined: true,
        }
      : null;

    setGames(telegram ? [...otherGames, telegram] : otherGames);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  async function toggleActive(game: any) {
    const ids = game._telegramIds || [game.id];
    await Promise.all(ids.map((id: string) => fetch(`/api/admin/games/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !game.active }),
    })));
    await load();
  }

  async function toggleFeatured(game: any) {
    const ids = game._telegramIds || [game.id];
    await Promise.all(ids.map((id: string) => fetch(`/api/admin/games/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ featured: !game.featured }),
    })));
    await load();
  }

  async function deleteGame(game: any) {
    if (!confirm(`Delete "${game.name}" and all its products/orders? This cannot be undone.`)) return;
    const ids = game._telegramIds || [game.id];
    await Promise.all(ids.map((id: string) => fetch(`/api/admin/games/${id}`, { method: "DELETE" })));
    await load();
  }

  async function reorder(id: string, direction: "up" | "down") {
    await fetch("/api/admin/games/reorder", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, direction }),
    });
    await load();
  }

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold">Games</h1>
          <p className="text-fox-muted">Manage the games you sell top-ups for.</p>
          <p className="mt-1 text-xs text-fox-muted/70">New games are added through the configured catalog workflow.</p>
        </div>
      </div>

      {(editing) && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? "Edit game" : "Add game"}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setEditing(null);
            }
          }}
        >
          <GameForm
            initial={editing}
            onCancel={() => {
              setEditing(null);
            }}
            onSaved={async () => {
              setEditing(null);
              await load();
            }}
          />
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-fox-surface text-fox-muted text-xs uppercase tracking-wider">
              <tr>
                <th className="text-left px-5 py-3">Game</th>
                <th className="text-left px-5 py-3">Slug</th>
                <th className="text-left px-5 py-3">Publisher</th>
                <th className="text-right px-5 py-3">Products</th>
                <th className="text-right px-5 py-3">Orders</th>
                <th className="text-center px-5 py-3">Featured</th>
                <th className="text-center px-5 py-3">Active</th>
                <th className="text-right px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fox-border">
              {loading ? (
                <tr><td colSpan={8} className="px-5 py-12 text-center text-fox-muted">Loading...</td></tr>
              ) : games.length === 0 ? (
                <tr><td colSpan={8} className="px-5 py-16 text-center">
                    <div className="text-4xl mb-3">🎮</div>
                    <p className="text-fox-muted mb-1">No games yet</p>
                    <p className="text-xs text-fox-muted/60 mb-3">Add your first game to start selling top-ups.</p>
                  </td></tr>
              ) : (
                games.map((g, idx) => (
                  <tr key={g.id} className="hover:bg-fox-surface/50">
                    <td className="px-5 py-3 font-medium">
                      <div className="flex items-center gap-3">
                        <div className="flex flex-col gap-0.5">
                          <button
                            onClick={() => reorder(g.id, "up")}
                            disabled={idx === 0}
                            className="text-xs text-fox-muted hover:text-fox-primary disabled:opacity-20"
                            title="Move up"
                          >
                            ▲
                          </button>
                          <button
                            onClick={() => reorder(g.id, "down")}
                            disabled={idx === games.length - 1}
                            className="text-xs text-fox-muted hover:text-fox-primary disabled:opacity-20"
                            title="Move down"
                          >
                            ▼
                          </button>
                        </div>
                        {g.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={g.imageUrl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-10 w-10 shrink-0 rounded-lg border border-fox-border object-cover"
                          />
                        ) : (
                          <div
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-dashed border-red-400/60 bg-red-500/10 text-[9px] font-semibold uppercase leading-tight text-red-300"
                            title="Missing game cover"
                          >
                            No image
                          </div>
                        )}
                        <span>{g.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-fox-muted">{g.slug}</td>
                    <td className="px-5 py-3 text-fox-muted">{g.publisher || "—"}</td>
                    <td className="px-5 py-3 text-right font-mono">{g._count.products}</td>
                    <td className="px-5 py-3 text-right font-mono">{g._count.orders}</td>
                    <td className="px-5 py-3 text-center">
                      <button onClick={() => toggleFeatured(g)} className={g.featured ? "text-fox-accent" : "text-fox-muted"}>
                        {g.featured ? "★" : "☆"}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-center">
                      <button onClick={() => toggleActive(g)}>
                        <span className={`inline-block h-5 w-9 rounded-full relative transition-colors ${g.active ? "bg-green-500" : "bg-fox-border"}`}>
                          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${g.active ? "translate-x-4" : "translate-x-0.5"}`} />
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right space-x-2">
                      <Link href={`/admin/products?gameId=${g.id}`} className="text-fox-primary text-xs hover:underline">Products</Link>
                      <button onClick={() => setEditing(g._editGame || g)} className="text-fox-accent text-xs hover:underline">Edit</button>
                      <button onClick={() => deleteGame(g)} className="text-red-400 text-xs hover:underline">Delete</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function GameForm({ initial, onCancel, onSaved }: { initial: any; onCancel: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    slug: initial?.slug || "",
    name: initial?.name || "",
    publisher: initial?.publisher || "",
    description: initial?.description || "",
    imageUrl: initial?.imageUrl || "",
    bannerUrl: initial?.bannerUrl || "",
    currencyName: initial?.currencyName || "",
    uidLabel: initial?.uidLabel || "Player ID",
    uidExample: initial?.uidExample || "",
    featured: initial?.featured || false,
    active: initial?.active ?? true,
    sortOrder: initial?.sortOrder || 0,
    supplierSlug: initial?.supplierSlug || "",
    giftcardTutorialUrl: initial?.giftcardTutorialUrl || "",
    allowGuestCheckout: initial?.allowGuestCheckout || false,
    // Only matters for the Accounts marketplace — see app/accounts.
    deliveryMode: initial?.deliveryMode || "DIRECT",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ticketLines, setTicketLines] = useState<Record<string, { quantity: number; priceUsd: string }>>({});
  const [ticketProducts] = useState<any[]>([]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = {
      ...form,
      ...(initial?.slug === "full-ticket" ? {} : {}),
      bannerUrl: form.bannerUrl || undefined,
      description: form.description || undefined,
      publisher: form.publisher || undefined,
      uidExample: form.uidExample || undefined,
    };
    const url = initial ? `/api/admin/games/${initial.id}` : "/api/admin/games";
    const method = initial ? "PATCH" : "POST";
    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = await res.json();
      const fieldErrors = data?.details?.fieldErrors;
      const detail = fieldErrors
        ? Object.entries(fieldErrors)
            .flatMap(([field, messages]) => `${field}: ${(messages as string[]).join(", ")}`)
            .join("; ")
        : "";
      setError([data.error, detail].filter(Boolean).join(" — ") || "Failed to save");
      setSaving(false);
      return;
    }
    onSaved();
  }

  return (
    <form onSubmit={save} className="card relative w-full max-w-4xl p-6 shadow-2xl">
      <h3 className="font-semibold text-lg mb-4">{initial ? "Edit Game" : "Add New Game"}</h3>

      <div className="grid md:grid-cols-2 gap-4 mb-4">
        {initial?.slug === "full-ticket" && false && (
          <div className="md:col-span-2 rounded-xl border border-fox-primary/40 bg-fox-primary/5 p-4">
            <h4 className="font-semibold mb-1">Full “Ticket” event packages</h4>
            <p className="text-xs text-fox-muted mb-3">Choose Mobile Legends Global packages and set the fixed event quantity and price. Customers cannot change the quantity.</p>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {ticketProducts.map((product: any) => {
                const line = ticketLines[product.id];
                return <div key={product.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-fox-border p-2">
                  <label className="flex min-w-[220px] flex-1 items-center gap-2 text-sm"><input type="checkbox" checked={!!line} onChange={(e) => setTicketLines((old) => e.target.checked ? { ...old, [product.id]: { quantity: 1, priceUsd: String(product.priceUsd) } } : Object.fromEntries(Object.entries(old).filter(([id]) => id !== product.id)))} />{product.name}</label>
                  {line && <><input className="input w-20" type="number" min="1" max="10" value={line.quantity} onChange={(e) => setTicketLines((old) => ({ ...old, [product.id]: { ...old[product.id], quantity: Math.max(1, Math.min(10, Number(e.target.value) || 1)) } }))} /><input className="input w-28" type="number" min="0.01" step="0.01" value={line.priceUsd} onChange={(e) => setTicketLines((old) => ({ ...old, [product.id]: { ...old[product.id], priceUsd: e.target.value } }))} /></>}
                </div>;
              })}
            </div>
          </div>
        )}
        <div>
          <label className="label">Name</label>
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div>
          <label className="label">Slug (URL-safe)</label>
          <input
            className="input font-mono"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })}
            required
          />
        </div>
        <div>
          <label className="label">Publisher <span className="text-fox-muted/60 font-normal">(optional)</span></label>
          <input className="input" value={form.publisher} onChange={(e) => setForm({ ...form, publisher: e.target.value })} />
        </div>
        <div>
          <label className="label">Currency Name (e.g. Diamonds)</label>
          <input className="input" value={form.currencyName} onChange={(e) => setForm({ ...form, currencyName: e.target.value })} required />
        </div>
        <div>
          <label className="label">Image (cover)</label>
          <ImageField
            value={form.imageUrl}
            onChange={(v) => setForm({ ...form, imageUrl: v })}
            required
          />
        </div>
        <div>
          <label className="label">Banner (optional, wide)</label>
          <ImageField
            value={form.bannerUrl}
            onChange={(v) => setForm({ ...form, bannerUrl: v })}
          />
        </div>
        <div>
          <label className="label">UID Label</label>
          <input className="input" value={form.uidLabel} onChange={(e) => setForm({ ...form, uidLabel: e.target.value })} />
        </div>
        <div>
          <label className="label">UID Example</label>
          <input className="input" value={form.uidExample} onChange={(e) => setForm({ ...form, uidExample: e.target.value })} />
        </div>
        <div className="md:col-span-2">
          <label className="label">Description</label>
          <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div>
          <label className="label">Sort Order</label>
          <input className="input" type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })} />
        </div>
        <div>
          {isManualTopupGame(initial) ? (
            <div className="rounded-lg border border-fox-primary/30 bg-fox-primary/10 p-3 text-sm">
              <div className="font-semibold text-fox-primary">Manual Robux product</div>
              <p className="mt-1 text-xs text-fox-muted">Delivered by you. FazerCards is disabled for this game.</p>
            </div>
          ) : (
            <>
              <label className="label">FazerCards category <span className="text-fox-muted/60 font-normal">(required for automatic top-up)</span></label>
              <input
                className="input font-mono"
                value={form.supplierSlug}
                onChange={(e) => setForm({ ...form, supplierSlug: e.target.value })}
                placeholder="e.g. mobile_legends_global"
              />
              <p className="mt-1 text-xs text-fox-muted/70">Use the supplier category that matches the product offer IDs. Leave blank only for manual fulfillment.</p>
            </>
          )}
        </div>
        <div>
          <select
            className="input"
            value={form.deliveryMode}
            onChange={(e) => setForm({ ...form, deliveryMode: e.target.value })}
          >
            <option value="DIRECT">Direct (admin hands over login right away)</option>
            <option value="MANUAL">Manual (buyer messages Telegram first)</option>
          </select>
          <p className="mt-1 text-xs text-fox-muted/70">Only affects Accounts listed under this game.</p>
        </div>
        {isGiftcardGame(initial) && (
          <div className="md:col-span-2">
            <label className="label">Gift-card tutorial video <span className="text-fox-muted/60 font-normal">(optional)</span></label>
            <div className="flex items-center gap-3">
              <input
                className="input flex-1"
                value={form.giftcardTutorialUrl}
                onChange={(e) => setForm({ ...form, giftcardTutorialUrl: e.target.value })}
                placeholder="https://..."
              />
              <label className="btn-ghost cursor-pointer whitespace-nowrap">
                Upload video
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const fd = new FormData();
                    fd.append("file", file);
                    const res = await fetch("/api/admin/upload?kind=video", { method: "POST", body: fd });
                    const data = await res.json().catch(() => null);
                    if (res.ok && data?.url) setForm((old: any) => ({ ...old, giftcardTutorialUrl: data.url }));
                    else setError(data?.error || "Video upload failed");
                    e.currentTarget.value = "";
                  }}
                />
              </label>
            </div>
            <p className="mt-1 text-xs text-fox-muted/70">Only shown for gift-card games. Leave blank to show the written redemption guide.</p>
          </div>
        )}
      </div>

      <div className="flex gap-6 mb-6">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} />
          Featured
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
          Active
        </label>
        <label className="flex items-center gap-2 text-sm" title="Guests can buy this game's top-ups without an account. Only for instant auto-delivery games — gift cards, Robux Send and Telegram stay login-only.">
          <input type="checkbox" checked={form.allowGuestCheckout} onChange={(e) => setForm({ ...form, allowGuestCheckout: e.target.checked })} />
          Allow guest checkout
        </label>
      </div>

      {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300 mb-4">{error}</div>}

      <div className="flex gap-3">
        <button type="submit" disabled={saving} className="btn-primary">
          {saving ? "Saving..." : initial ? "Save Changes" : "Create Game"}
        </button>
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
      </div>
    </form>
  );
}

function ImageField({
  value,
  onChange,
  required,
}: {
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleFile(file: File) {
    setErr(null);
    if (file.size > 4 * 1024 * 1024) {
      setErr("Max 4MB.");
      return;
    }
    setUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload failed");
      onChange(data.url);
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        {value ? (
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-fox-border bg-fox-bg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          </div>
        ) : (
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-fox-border bg-fox-bg text-xs text-fox-muted">
            No image
          </div>
        )}
        <label className="btn-ghost cursor-pointer text-sm">
          {uploading ? "Uploading..." : value ? "Replace" : "Upload"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
              e.target.value = "";
            }}
          />
        </label>
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="text-xs text-red-400 hover:underline"
          >
            Clear
          </button>
        )}
      </div>
      <input
        className="input font-mono text-xs"
        placeholder="or paste an image URL"
        value={value}
        required={required}
        onChange={(e) => onChange(e.target.value)}
      />
      {err && <div className="text-xs text-red-400">{err}</div>}
    </div>
  );
}
