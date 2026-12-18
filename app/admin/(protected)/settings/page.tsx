"use client";

import { useEffect, useState } from "react";
import TwoFactorSettings from "@/components/admin/TwoFactorSettings";
import ProductImage from "@/components/ProductImage";

export default function AdminSettingsPage() {
  const [form, setForm] = useState<any>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [logoUploading, setLogoUploading] = useState(false);
  const [redeemUploading, setRedeemUploading] = useState(false);
  const [botWebhook, setBotWebhook] = useState<any>(null);
  const [botBusy, setBotBusy] = useState(false);
  const [botMsg, setBotMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/settings")
      .then((r) => r.json())
      .then(setForm);
  }, []);

  // Telegram bot webhook status (only meaningful once a bot token is saved).
  function loadBotWebhook() {
    setBotMsg(null);
    fetch("/api/admin/telegram/webhook")
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) {
          setBotWebhook(null);
          setBotMsg(data.error || null);
          return;
        }
        setBotWebhook(data.webhook ?? null);
      })
      .catch(() => setBotWebhook(null));
  }
  // Poll it after the form loads (the token may have just been saved).
  useEffect(() => {
    if (form) loadBotWebhook();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!form]);

  function describeWebhook(w: any): { on: boolean; label: string } {
    // null = the status call failed (usually "no bot token saved yet"), so
    // show that instead of an eternal "Checking…".
    if (w === null) return { on: false, label: botMsg || "Not configured — save a bot token first." };
    if (!w) return { on: false, label: "Checking…" };
    if (w.url) return { on: true, label: w.url };
    return { on: false, label: "Not enabled — the bot does not answer commands yet." };
  }

  async function botWebhookAction(method: "POST" | "DELETE") {
    setBotBusy(true);
    setBotMsg(null);
    try {
      const res = await fetch("/api/admin/telegram/webhook", { method });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBotMsg(data.error || "Request failed");
      } else {
        setBotMsg(method === "POST" ? "Webhook enabled — try /start in your bot chat." : "Webhook removed.");
      }
    } finally {
      setBotBusy(false);
      loadBotWebhook();
    }
  }

  async function uploadLogo(file: File) {
    setLogoUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/admin/upload", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setForm((f: any) => ({ ...f, logoUrl: data.url }));
    } else {
      alert(data.error || "Logo upload failed");
    }
    setLogoUploading(false);
  }

  function setLogoFromUrl(value: string) {
    setForm((f: any) => ({ ...f, logoUrl: value }));
  }

  // The redeem clip goes through the same Cloudinary
  // endpoint with ?kind=video (60MB cap, mp4/webm/mov).
  async function uploadRedeemVideo(file: File) {
    setRedeemUploading(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/admin/upload?kind=video", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setForm((f: any) => ({ ...f, redeemVideoUrl: data.url }));
    } else {
      alert(data.error || "Upload failed");
    }
    setRedeemUploading(false);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    const res = await fetch("/api/admin/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siteName: form.siteName,
        logoUrl: form.logoUrl || null,
        supportTelegram: form.supportTelegram,
        supportChannel: form.supportChannel || null,
        supportEmail: form.supportEmail,
        maintenanceMode: form.maintenanceMode,
        maintenanceMessage: form.maintenanceMessage || null,
        announcement: form.announcement || null,
        announcementTone: form.announcementTone || "info",
        // Empty token = "leave the saved one unchanged" (the API never sends
        // the stored token back, so resending the old value is impossible).
        telegramBotToken: form.telegramBotToken || "",
        // "@username" is resolved to a numeric chat id server-side.
        telegramChatId: form.telegramChatId || null,
        receiptTelegramChatId: form.receiptTelegramChatId || null,
        redeemVideoUrl: form.redeemVideoUrl || null,
        pointsPerUsd: Number(form.pointsPerUsd),
        pointsRedeemRate: Number(form.pointsRedeemRate),
        minRedeemPoints: Number(form.minRedeemPoints),
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.error || "Could not save settings");
      setSaving(false);
      return;
    }
    // Re-read so the chat fields show whatever was actually stored (a
    // @username is replaced by the numeric id the bot resolved).
    const fresh = await res.json().catch(() => null);
    if (fresh) setForm(fresh);
    else setForm({ ...form, telegramBotToken: "" });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  if (!form) return <div className="p-8 text-fox-muted">Loading...</div>;

  return (
    <div className="p-8 max-w-2xl">
      <h1 className="font-display text-3xl font-bold mb-2">Settings</h1>
      <p className="text-fox-muted mb-6">Site-wide configuration.</p>

      <form onSubmit={save} className="card p-6 space-y-5">
        <div>
          <label className="label">Site Name</label>
          <input className="input" value={form.siteName || ""} onChange={(e) => setForm({ ...form, siteName: e.target.value })} />
        </div>

        <div>
          <label className="label">Site Logo</label>
          <div className="flex items-center gap-4">
            {form.logoUrl ? (
              <ProductImage
                src={form.logoUrl}
                alt="Logo"
                width={48}
                height={48}
                sizes="48px"
                className="h-12 w-12 rounded-lg object-contain bg-fox-surface border border-fox-border"
              />
            ) : (
              <div className="h-12 w-12 rounded-lg border border-dashed border-fox-border flex items-center justify-center text-[10px] text-fox-muted text-center">
                No logo
              </div>
            )}
            <label className="btn-ghost cursor-pointer">
              {logoUploading ? "Uploading..." : form.logoUrl ? "Replace" : "Upload"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && uploadLogo(e.target.files[0])}
              />
            </label>
            {form.logoUrl && (
              <button
                type="button"
                className="text-xs text-fox-muted hover:text-red-400"
                onClick={() => setForm({ ...form, logoUrl: null })}
              >
                Remove
              </button>
            )}
          </div>
          <input
            className="input mt-3"
            type="url"
            value={form.logoUrl || ""}
            onChange={(e) => setLogoFromUrl(e.target.value)}
            placeholder="https://example.com/logo.png"
            aria-label="Logo image URL"
          />
          <p className="text-xs text-fox-muted mt-1">Upload an image or paste a direct HTTPS image URL. Leave empty to use the default.</p>
        </div>

        <div>
          <label className="label">Support Telegram Handle</label>
          <input className="input" value={form.supportTelegram || ""} onChange={(e) => setForm({ ...form, supportTelegram: e.target.value })} placeholder="@yourhandle" />
          <p className="text-xs text-fox-muted mt-1">Your private chat with customers. Opens from the &quot;Open Telegram Chat&quot; button in the help widget.</p>
        </div>

        <div>
          <label className="label">Telegram Channel (optional)</label>
          <input className="input" value={form.supportChannel || ""} onChange={(e) => setForm({ ...form, supportChannel: e.target.value })} placeholder="@yourchannel" />
          <p className="text-xs text-fox-muted mt-1">Shown as a &#34;Join&#34; button in the help widget. Leave empty to hide the button.</p>
        </div>

        <div>
          <label className="label">Support Email</label>
          <input className="input" type="email" value={form.supportEmail || ""} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} />
        </div>

        <div className="rounded-xl border border-fox-border p-4 space-y-3">
          <div>
            <h2 className="font-semibold mb-1">Gift-card redeem guide</h2>
            <p className="text-xs text-fox-muted">
              The &laquo;how to redeem your code&raquo; clip. On delivered Robux Giftcard orders the
              buyer gets a button that opens this in a popup. MP4/WEBM/MOV up to 60MB, or paste a
              YouTube / Vimeo / Facebook embed URL.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="btn-ghost cursor-pointer text-sm">
              {redeemUploading ? "Uploading…" : "Upload video"}
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                className="hidden"
                disabled={redeemUploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadRedeemVideo(f);
                  e.target.value = "";
                }}
              />
            </label>
            {form.redeemVideoUrl && (
              <button
                type="button"
                className="text-sm text-red-400 hover:underline"
                onClick={() => setForm({ ...form, redeemVideoUrl: "" })}
              >
                Remove
              </button>
            )}
          </div>
          <input
            className="input font-mono text-xs"
            value={form.redeemVideoUrl || ""}
            onChange={(e) => setForm({ ...form, redeemVideoUrl: e.target.value })}
            placeholder="https://res.cloudinary.com/... .mp4"
          />
        </div>

        <div>
          <label className="label">Site-wide Announcement (optional)</label>
          <textarea
            className="input"
            rows={2}
            value={form.announcement || ""}
            onChange={(e) => setForm({ ...form, announcement: e.target.value })}
            placeholder="e.g. Special 10% bonus on Genshin top-ups this weekend!"
          />
          <div className="mt-2 flex gap-2">
            {(["info", "warning", "promo"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setForm({ ...form, announcementTone: t })}
                className={`text-xs px-3 py-1 rounded-full border ${
                  (form.announcementTone || "info") === t
                    ? "border-fox-primary bg-fox-primary/10 text-fox-primary"
                    : "border-fox-border text-fox-muted"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-3 p-4 rounded-lg border border-fox-border bg-fox-surface">
          <input
            type="checkbox"
            checked={form.maintenanceMode}
            onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })}
          />
          <div className="flex-1">
            <div className="font-medium">Maintenance Mode</div>
            <div className="text-xs text-fox-muted">Blocks all new orders. Existing orders still process.</div>
          </div>
        </label>

        {form.maintenanceMode && (
          <div>
            <label className="label">Maintenance message (shown to customers)</label>
            <input
              className="input"
              value={form.maintenanceMessage || ""}
              onChange={(e) => setForm({ ...form, maintenanceMessage: e.target.value })}
              placeholder="We'll be back in 30 minutes — scheduled maintenance."
            />
          </div>
        )}

        <div className="pt-4 border-t border-fox-border">
          <h2 className="font-semibold mb-1">Telegram Notifications</h2>
          <p className="text-xs text-fox-muted mb-3">Get a message when an order is paid or delivered. Leave empty to disable.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="label">Bot token</label>
              <input
                className="input font-mono text-xs"
                value={form.telegramBotToken || ""}
                onChange={(e) => setForm({ ...form, telegramBotToken: e.target.value })}
                placeholder={form.telegramBotTokenSet ? "••••• saved — type to replace" : "123456:ABC-DEF..."}
                autoComplete="off"
              />
              <p className="text-[11px] text-fox-muted mt-1">
                {form.telegramBotTokenSet
                  ? "A token is saved. It is never sent back to this page — type a new one only if you want to replace it."
                  : "No token saved yet. You can also set the TELEGRAM_BOT_TOKEN environment variable instead."}
              </p>
            </div>
            <div>
              <label className="label">Alert chat — @username or Chat ID</label>
              <input
                className="input font-mono text-xs"
                value={form.telegramChatId || ""}
                onChange={(e) => setForm({ ...form, telegramChatId: e.target.value })}
                placeholder="@myalertchannel or -1001234567890"
              />
              <p className="text-[11px] text-fox-muted mt-1">
                Type the channel/group username (e.g. <span className="font-mono">@sharu_alerts</span>) or your
                personal username — it is converted to a chat ID on save. The bot must already be a member (or
                admin) of that channel, or message you first if it is your own account.
              </p>
            </div>
          </div>
          <div className="mt-3">
            <label className="label">Receipt channel — @username or Chat ID (public proof channel)</label>
            <input
              className="input font-mono text-xs"
              value={form.receiptTelegramChatId || ""}
              onChange={(e) => setForm({ ...form, receiptTelegramChatId: e.target.value })}
              placeholder="@sharustore_proof or -1001234567890"
            />
            <p className="text-[11px] text-fox-muted mt-1">
              Completed orders post a receipt here (same bot token, silent mode, normal customer price
              only — never the reseller price). Type the channel username and it is resolved on save. Leave
              empty to disable receipts.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-fox-border">
          <h2 className="font-semibold mb-1">Bot commands &amp; buttons</h2>
          <p className="text-xs text-fox-muted mb-3">
            Let the bot answer customers in chat. When enabled, <span className="font-mono">/start</span> shows
            a welcome with <em>Visit site</em> and <em>Join channel</em> buttons (channel comes from the
            &#34;Telegram Channel&#34; field above), <span className="font-mono">/myid</span> shows a customer
            their Telegram ID. Uses the same bot token — nothing extra to configure.
          </p>

          <div className="rounded-xl border border-fox-border p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`inline-block h-2.5 w-2.5 rounded-full ${
                  botWebhook?.url
                    ? "bg-green-400"
                    : botWebhook === null
                      ? "bg-yellow-400/70"
                      : "bg-fox-muted/50"
                }`}
              />
              <span className="text-sm flex-1 min-w-0 truncate font-mono">
                {describeWebhook(botWebhook).label}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-primary text-sm"
                disabled={botBusy}
                onClick={() => botWebhookAction("POST")}
              >
                {botBusy ? "Working…" : botWebhook?.url ? "Re-register webhook" : "Enable bot"}
              </button>
              {botWebhook?.url && (
                <button
                  type="button"
                  className="btn-ghost text-sm"
                  disabled={botBusy}
                  onClick={() => botWebhookAction("DELETE")}
                >
                  Disable
                </button>
              )}
              <button type="button" className="btn-ghost text-sm" disabled={botBusy} onClick={loadBotWebhook}>
                Refresh
              </button>
            </div>
            {botMsg && <p className="text-xs text-fox-muted break-words">{botMsg}</p>}
            <p className="text-[11px] text-fox-muted">
              Requires a saved bot token and a public https site URL (your Render domain). The webhook is
              secured automatically with a key derived from JWT_SECRET — if you ever rotate that secret,
              press Enable again once.
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-fox-border">
          <h2 className="font-semibold mb-1">Loyalty Points</h2>
          <p className="text-xs text-fox-muted mb-3">Controls how customers earn and redeem points. Guest checkout is unaffected.</p>
          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="label">Points per $1 profit</label>
              <input
                className="input"
                type="number"
                step="0.1"
                min="0"
                value={form.pointsPerUsd ?? 20}
                onChange={(e) => setForm({ ...form, pointsPerUsd: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Points per $1 discount</label>
              <input
                className="input"
                type="number"
                step="1"
                min="1"
                value={form.pointsRedeemRate ?? 100}
                onChange={(e) => setForm({ ...form, pointsRedeemRate: e.target.value })}
              />
              <p className="text-xs text-fox-muted mt-1">e.g. 100 means 100 pts = $1 off.</p>
            </div>
            <div>
              <label className="label">Minimum points to redeem</label>
              <input
                className="input"
                type="number"
                step="1"
                min="0"
                value={form.minRedeemPoints ?? 100}
                onChange={(e) => setForm({ ...form, minRedeemPoints: e.target.value })}
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 pt-2">
          <button type="submit" disabled={saving} className="btn-primary">
            {saving ? "Saving..." : "Save Settings"}
          </button>
          {saved && <span className="text-sm text-green-400">✓ Saved</span>}
        </div>
      </form>

      <TwoFactorSettings />
    </div>
  );
}
