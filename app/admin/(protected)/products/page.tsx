"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Image as ImageIcon, X } from "lucide-react";

export default function AdminProductsPage() {
  const searchParams = useSearchParams();
  const gameIdFilter = searchParams.get("gameId") || "";

  const [games, setGames] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [selectedGame, setSelectedGame] = useState(gameIdFilter);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [creating, setCreating] = useState(false);

  async function loadAll() {
    setLoading(true);
    const [gRes, pRes] = await Promise.all([
      fetch("/api/admin/games").then((r) => r.json()),
      fetch(`/api/admin/products${selectedGame ? `?gameId=${selectedGame}` : ""}`).then((r) => r.json()),
    ]);
    setGames(gRes);
    setProducts(pRes);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedGame]);

  async function toggleActive(p: any) {
    await fetch(`/api/admin/products/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !p.active }),
    });
    await loadAll();
  }

  async function deleteProduct(p: any) {
    if (!confirm(`Delete "${p.name}"?`)) return;
    await fetch(`/api/admin/products/${p.id}`, { method: "DELETE" });
    await loadAll();
  }

  // Quick restock: ask for a delta (e.g. 50, or -5 to correct downward)
  // and PATCH the new absolute total. Works for any product that already
  // has a numeric stock set; products left at "unlimited" (null) are
  // prompted to set an initial count first.
  async function adjustStock(p: any) {
    const current = p.stock === null || p.stock === undefined ? null : p.stock;
    const promptLabel = current === null
      ? `"${p.name}" is currently unlimited. Enter a starting stock count:`
      : `"${p.name}" has ${current} in stock. Enter amount to add (use a negative number to subtract):`;
    const input = window.prompt(promptLabel, current === null ? "0" : "");
    if (input === null || input.trim() === "") return;

    const delta = Number(input);
    if (!Number.isFinite(delta) || !Number.isInteger(delta)) {
      alert("Please enter a whole number.");
      return;
    }

    const next = current === null ? delta : current + delta;
    if (next < 0) {
      alert(`That would bring stock below 0 (currently ${current}).`);
      return;
    }

    await fetch(`/api/admin/products/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stock: next }),
    });
    await loadAll();
  }

  // Alphabetical, numeric-aware: all variants of the same game land together
  // (Free Fire KH/MY/SG → PH → VN, Mobile Legends INDO → KH → PH → SG)
  // instead of following the storefront's scattered sortOrder.
  const sortedGames = [...games].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" })
  );

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="font-display text-3xl font-bold">Products</h1>
          <p className="text-fox-muted">Top-up packages for sale.</p>
        </div>
        <button onClick={() => setCreating(true)} className="btn-primary">+ Add Product</button>
      </div>

      <div className="card p-4 mb-6">
        <label className="label">Filter by game</label>
        <select
          className="input max-w-sm"
          value={selectedGame}
          onChange={(e) => setSelectedGame(e.target.value)}
        >
          <option value="">All games</option>
          {sortedGames.map((g) => (
            <option key={g.id} value={g.id}>{g.name}</option>
          ))}
        </select>
      </div>

      {(creating || editing) && (
        <ProductForm
          games={games}
          defaultGameId={selectedGame}
          initial={editing}
          onCancel={() => { setCreating(false); setEditing(null); }}
          onSaved={async () => { setCreating(false); setEditing(null); await loadAll(); }}
        />
      )}

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-fox-surface text-fox-muted text-xs uppercase tracking-wider">
              <tr>
                <th className="text-left px-5 py-3">Game</th>
                <th className="text-left px-5 py-3">Name</th>
                <th className="text-right px-5 py-3">Amount</th>
                <th className="text-right px-5 py-3">Bonus</th>
                <th className="text-right px-5 py-3">Price USD</th>
                <th className="text-right px-5 py-3">Stock</th>
                <th className="text-left px-5 py-3">Badge</th>
                <th className="text-center px-5 py-3">Active</th>
                <th className="text-right px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-fox-border">
              {loading ? (
                <tr><td colSpan={9} className="px-5 py-12 text-center text-fox-muted">Loading...</td></tr>
              ) : products.length === 0 ? (
                <tr><td colSpan={9} className="px-5 py-16 text-center">
                    <div className="text-4xl mb-3">💎</div>
                    <p className="text-fox-muted mb-1">No products yet</p>
                    <p className="text-xs text-fox-muted/60 mb-3">Add packages for customers to purchase.</p>
                    <button onClick={() => setCreating(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-fox-primary px-4 py-2 text-sm font-semibold text-black hover:bg-fox-primary/90 transition-colors">+ Add Product</button>
                </td></tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id} className="hover:bg-fox-surface/50">
                    <td className="px-5 py-3 text-fox-muted">{p.game.name}</td>
                    <td className="px-5 py-3 font-medium">
                      <div className="flex items-center gap-3">
                        {p.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.imageUrl} alt="" loading="lazy" decoding="async" className="h-10 w-10 rounded-lg object-cover border border-fox-border" />
                        ) : (
                          <div className="h-10 w-10 rounded-lg bg-fox-bg/60 border border-fox-border" />
                        )}
                        <span>{p.name}</span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-right font-mono">{p.amount.toLocaleString()}</td>
                    <td className="px-5 py-3 text-right font-mono text-fox-accent">{p.bonus > 0 ? `+${p.bonus}` : "—"}</td>
                    <td className="px-5 py-3 text-right font-mono text-fox-primary">${p.priceUsd.toFixed(2)}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-2">
                        {p.stock === null || p.stock === undefined ? (
                          <span className="text-fox-muted font-mono">∞</span>
                        ) : p.stock <= 0 ? (
                          <span className="text-red-400 font-semibold font-mono">Out</span>
                        ) : (
                          <span className={`font-mono ${p.stock <= 5 ? "text-yellow-400" : ""}`}>{p.stock}</span>
                        )}
                        <button
                          onClick={() => adjustStock(p)}
                          title={p.stock === null || p.stock === undefined ? "Set starting stock" : "Add / remove stock"}
                          className="text-fox-accent text-xs hover:underline whitespace-nowrap"
                        >
                          {p.stock === null || p.stock === undefined ? "Set stock" : "+ Stock"}
                        </button>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-xs">{p.badge || "—"}</td>
                    <td className="px-5 py-3 text-center">
                      <button onClick={() => toggleActive(p)}>
                        <span className={`inline-block h-5 w-9 rounded-full relative transition-colors ${p.active ? "bg-green-500" : "bg-fox-border"}`}>
                          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${p.active ? "translate-x-4" : "translate-x-0.5"}`} />
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3 text-right space-x-2">
                      <button onClick={() => setEditing(p)} className="text-fox-accent text-xs hover:underline">Edit</button>
                      <button onClick={() => deleteProduct(p)} className="text-red-400 text-xs hover:underline">Delete</button>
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

function ProductForm({ games, defaultGameId, initial, onCancel, onSaved }: any) {
  const [form, setForm] = useState({
    gameId: initial?.gameId || defaultGameId || games[0]?.id || "",
    name: initial?.name || "",
    amount: initial?.amount ?? 0,
    bonus: initial?.bonus ?? 0,
    priceUsd: initial?.priceUsd ?? 0,
    badge: initial?.badge || "",
    imageUrl: initial?.imageUrl || "",
    active: initial?.active ?? true,
    stock: initial?.stock === null || initial?.stock === undefined ? "" : String(initial.stock),
    sortOrder: initial?.sortOrder ?? 0,
    fixedQuantity: initial?.supplierOfferId?.match(/^(\d+)x/)?.[1] || "1",
    sourceProductId: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [sourceProducts, setSourceProducts] = useState<any[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const game = games.find((g: any) => g.id === form.gameId);
    if (game?.slug !== "full-ticket" || initial) return;
    const source = games.find((g: any) => g.slug === "mobile-legends-global");
    if (!source) return;
    fetch(`/api/admin/products?gameId=${source.id}`).then((r) => r.json()).then(setSourceProducts).catch(() => setSourceProducts([]));
  }, [form.gameId, games, initial]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function uploadImage(file: File) {
    setUploading(true);
    setError(null);
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.url) {
        setError(`Upload failed${data?.error ? `: ${data.error}` : ` (${res.status})`}`);
      } else {
        setForm((f: typeof form) => ({ ...f, imageUrl: data.url }));
      }
    } catch (err: any) {
      setError(`Upload failed: ${err?.message || "network error"}`);
    } finally {
      setUploading(false);
      // Reset so picking the SAME file again still fires onChange.
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const payload = initial
      ? {
          name: form.name,
          amount: Number(form.amount),
          bonus: Number(form.bonus),
          priceUsd: Number(form.priceUsd),
          badge: form.badge || null,
          imageUrl: form.imageUrl || null,
          active: form.active,
          stock: form.stock.trim() === "" ? null : Number(form.stock),
          sortOrder: Number(form.sortOrder),
        }
      : {
          ...form,
          amount: Number(form.amount),
          bonus: Number(form.bonus),
          priceUsd: Number(form.priceUsd),
          sortOrder: Number(form.sortOrder),
          badge: form.badge || null,
          imageUrl: form.imageUrl || null,
          stock: form.stock.trim() === "" ? null : Number(form.stock),
          sourceProductId: form.sourceProductId || undefined,
          fixedQuantity: Number(form.fixedQuantity),
        };
    const url = initial ? `/api/admin/products/${initial.id}` : "/api/admin/products";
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
      setError([data.error, detail].filter(Boolean).join(" — ") || "Failed");
      setSaving(false);
      return;
    }
    onSaved();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
    <form onSubmit={save} className="card p-6 w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold text-lg">{initial ? "Edit Product" : "New Product"}</h3>
        <button type="button" onClick={onCancel} aria-label="Close" className="text-fox-muted hover:text-white">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="grid md:grid-cols-3 gap-4 mb-4">
        <div className="md:col-span-3">
          <label className="label">Game</label>
          <select
            className="input"
            value={form.gameId}
            onChange={(e) => setForm({ ...form, gameId: e.target.value })}
            disabled={!!initial}
            required
          >
            <option value="">— select —</option>
            {games.map((g: any) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="label">Product Name (e.g. &quot;86 Diamonds&quot;)</label>
          <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        </div>
        <div className="md:col-span-3">
          <label className="label">Icon <span className="text-fox-muted/60 font-normal">(optional — shown on this package&apos;s card, e.g. a diamond or treasure chest image)</span></label>
          <div className="flex items-center gap-3">
            {form.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.imageUrl} alt="" loading="lazy" decoding="async" className="h-12 w-12 rounded-lg border border-fox-border object-cover" />
            ) : (
              <div className="h-12 w-12 rounded-lg border border-dashed border-fox-border bg-fox-bg" />
            )}
            <label className={`btn-ghost cursor-pointer ${uploading ? "opacity-60 pointer-events-none" : ""}`}>
              <ImageIcon className="h-4 w-4" />
              {uploading ? "Uploading..." : "Upload"}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadImage(file);
                }}
              />
            </label>
            <input
              className="input flex-1"
              placeholder="or paste an image URL"
              value={form.imageUrl}
              onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            />
            {form.imageUrl && (
              <button type="button" onClick={() => setForm({ ...form, imageUrl: "" })} className="text-xs text-red-400 hover:underline">
                Clear
              </button>
            )}
          </div>
        </div>
        <div className="md:col-span-3">
          {games.find((g: any) => g.id === form.gameId)?.slug === "full-ticket" && !initial && (
            <>
              <label className="label">MLBB Global / KH source package</label>
              <select className="input" value={form.sourceProductId} onChange={(e) => { const p = sourceProducts.find((x: any) => x.id === e.target.value); setForm({ ...form, sourceProductId: e.target.value, name: p ? `1x ${p.name}` : form.name, amount: p?.amount ?? form.amount, bonus: p?.bonus ?? form.bonus, priceUsd: p?.priceUsd ?? form.priceUsd, imageUrl: p?.imageUrl || form.imageUrl }); }} required>
                <option value="">— select MLBB Global package —</option>
                {sourceProducts.map((p: any) => <option key={p.id} value={p.id}>{p.name} — ${p.priceUsd.toFixed(2)}</option>)}
              </select>
            </>
          )}
        </div>
        <div>
          <label className="label">Amount (0 for passes)</label>
          <input className="input" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
        </div>
        <div>
          <label className="label">Fixed event quantity</label>
          <input className="input" type="number" min={1} max={10} value={form.fixedQuantity} onChange={(e) => setForm({ ...form, fixedQuantity: e.target.value })} disabled={!!initial && games.find((g: any) => g.id === form.gameId)?.slug !== "full-ticket"} />
        </div>
        <div>
          <label className="label">Bonus</label>
          <input className="input" type="number" value={form.bonus} onChange={(e) => setForm({ ...form, bonus: e.target.value })} />
        </div>
        <div>
          <label className="label">Price (USD)</label>
          <input className="input" type="number" step="0.01" value={form.priceUsd} onChange={(e) => setForm({ ...form, priceUsd: e.target.value })} required />
        </div>
        <div>
          <label className="label">Badge (Hot / Best Value / Pass / custom)</label>
          <input className="input" value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} />
        </div>
        <div>
          <label className="label">Stock (leave blank for unlimited)</label>
          <input
            className="input"
            type="number"
            min={0}
            placeholder="Unlimited"
            value={form.stock}
            onChange={(e) => setForm({ ...form, stock: e.target.value })}
          />
        </div>
        <div>
          <label className="label">Sort Order</label>
          <input className="input" type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Active
          </label>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300 mb-4">{error}</div>}

      <div className="flex gap-3">
        <button type="submit" disabled={saving} className="btn-primary">{saving ? "Saving..." : initial ? "Save" : "Create"}</button>
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
      </div>
    </form>
    </div>
  );
}
