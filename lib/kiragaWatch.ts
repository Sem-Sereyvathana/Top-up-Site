import { prisma } from "./prisma";
import { notifyTelegram, escapeHtml } from "./telegram";
import { isFazerConfigured, readOffers } from "./fazercards";
import { isBay2GameConfigured, b2gProducts } from "./bay2game";
import { isBay2GameSupplier } from "./b2gFulfillment";

// Competitor price alert — "if something on Kiraga is cheaper than OUR
// SUPPLIER cost, tell me".
//
// Run from the same cron that drives the price watcher:
//   GET /api/cron/fazer-watch already calls runFazerWatch(); this runs right
//   after it, so one timer powers both. Alerting only (never reprices):
//
//   For every active supplier-backed, plain-currency package:
//     * fetch its live supplier cost (Bay2Game sell_price or FazerCards price)
//     * find the matching Kiraga offer (same units + currency, from the
//       kiraga-prices snapshot refreshed by the crawler)
//     * alert when  kiraga_price < supplier_cost  — Kiraga sells BELOW our
//       cost. We cannot follow that price and stay profitable; the pack needs
//       operator attention (find another supplier, raise price, or close it).
//
// One Telegram message per run, only when there is something to report.
// Cost reads are cached per category per run; failures skip silently
// (same policy as the watcher: an unreachable supplier never causes noise).

const BASE_URL = (process.env.KIRAGA_BASE_URL || "https://kiragamestore.com").replace(/\/+$/, "");
const SNAPSHOT_MAX_AGE_MS = 26 * 60 * 60 * 1000; // ~1 day

// Same special-package exclusion as the undercut script: passes, deals,
// bundles and other curated products are never Kiraga-matched.
const SPECIAL = /pass|membership|bundle|pack|subscription|monthly|weekly|premium|elite|prime|season|battle|lucky|special|gift|first|level|card|chest|ticket|material|cash|scratch|coda|operations|warfare|deal|silver/i;
const EXCLUDED_GAMES = /roblox|robux|minecraft/i;

// Our game slug -> key inside the kiraga-prices snapshot. Keep in sync with
// the crawler (scripts/collect-kiraga-prices.ts), which keys pages by OUR
// slug so this mapping stays trivial.
const SLUG_TO_KIRAGA: Record<string, string> = {
  "mobile-legends-kh": "mobile-legends-kh",
  "mobile-legends-indonesia": "mobile-legends-indonesia",
  "mobile-legends-singapore": "mobile-legends-singapore",
  "mobile-legends-philippines": "mobile-legends-philippines",
  "free-fire-kh": "free-fire-kh",
  "free-fire-indonesia": "free-fire-indonesia",
  "free-fire-vietnam": "free-fire-vietnam",
  "honor-of-kings": "honor-of-kings",
  "valorant-kh": "valorant-kh",
  "zepeto": "zepeto",
  "pubg-mobile-auto": "pubg-mobile-auto",
  "delta-force": "delta-force",
  "blood-strike": "blood-strike",
  "honkai-star-rail-global": "honkai-star-rail-global",
  "genshin-impact-global": "genshin-impact-global",
  "magic-chess-go-go-kh": "magic-chess-go-go-kh",
};

export interface KiragaAlertSummary {
  checked: number;
  underpriced: string[];
  staleSnapshot: boolean;
}

interface KiragaOffer { label: string; price: number }
interface Snapshot { generatedAt: string; games: Record<string, KiragaOffer[]> }

function unitsOf(name: string, amount: number, bonus: number): number {
  const m = name.match(/([0-9][0-9,]*)\s*(?:\+\s*([0-9][0-9,]*))?/);
  if (!m) return amount + bonus;
  return Number(m[1].replace(/,/g, "")) + (m[2] ? Number(m[2].replace(/,/g, "")) : 0);
}
function currencyLabel(name: string): string {
  return name.replace(/^[^A-Za-z]*(?:[0-9][0-9,]*)(?:\s*\+\s*[0-9][0-9,]*)?\s*/i, "").trim().toLowerCase();
}

/** Read the Kiraga snapshot uploaded by the crawler (data/kiraga-prices-latest.json). */
async function readSnapshot(): Promise<Snapshot | null> {
  // In serverless the file must be fetched; locally import is fine, so try
  // both: a same-repo fetch first, then a bare read for local runs.
  try {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const file = path.resolve(process.cwd(), "data", "kiraga-prices-latest.json");
    const raw = fs.readFileSync(file, "utf8");
    return JSON.parse(raw) as Snapshot;
  } catch {
    return null;
  }
}

export async function runKiragaWatch(): Promise<KiragaAlertSummary> {
  const summary: KiragaAlertSummary = { checked: 0, underpriced: [], staleSnapshot: false };
  const snapshot = await readSnapshot();
  if (!snapshot) return summary;
  const age = Date.now() - new Date(snapshot.generatedAt).getTime();
  summary.staleSnapshot = age > SNAPSHOT_MAX_AGE_MS;

  const products = await prisma.product.findMany({
    where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
    include: { game: { select: { name: true, slug: true, supplierSlug: true } } },
  });

  // Live supplier costs, cached per category for this run.
  const b2gCache = new Map<string, Map<string, { cost: number }> | null>();
  async function b2gCost(gameCode: string) {
    if (!b2gCache.has(gameCode)) {
      try {
        const list = await b2gProducts(gameCode);
        b2gCache.set(gameCode, new Map(list.map((x) => [x.product_code, { cost: x.sell_price }])));
      } catch {
        b2gCache.set(gameCode, null);
      }
    }
    return b2gCache.get(gameCode)!;
  }
  const fzCache = new Map<string, Map<string, { cost: number }> | null>();
  async function fzCost(category: string) {
    if (!fzCache.has(category)) {
      try {
        const map = await readOffers(category, "topup");
        fzCache.set(category, map);
      } catch {
        fzCache.set(category, null);
      }
    }
    return fzCache.get(category)!;
  }

  for (const p of products) {
    const label = `${p.game.name} — ${p.name}`;
    if (EXCLUDED_GAMES.test(`${p.game.slug} ${p.game.name} ${p.name}`)) continue;
    if (SPECIAL.test(`${p.name} ${p.supplierOfferId}`)) continue;

    const kiragaSlug = SLUG_TO_KIRAGA[p.game.slug];
    if (!kiragaSlug) continue;
    const offers = snapshot.games[kiragaSlug];
    if (!offers || !offers.length) continue;

    const units = unitsOf(p.name, p.amount, p.bonus);
    if (units <= 0) continue;
    const currency = currencyLabel(p.name);
    const match = offers
      .filter((o) => {
        const oUnits = unitsOf(o.label, 0, 0);
        const oCurrency = currencyLabel(o.label);
        return oUnits === units && (oCurrency === currency || oCurrency.includes(currency) || currency.includes(oCurrency));
      })
      .sort((a, b) => a.price - b.price)[0];
    if (!match) continue;

    // Live supplier cost
    let cost: number | null = null;
    if (isBay2GameSupplier(p.game.supplierSlug) && isBay2GameConfigured()) {
      const map = await b2gCost(p.game.supplierSlug!);
      if (p.supplierOfferId!.includes("+")) {
        // Combo spec ("CODE+CODE+2xCODE"): sum the parts.
        let sum = 0;
        let ok = true;
        for (const token of p.supplierOfferId!.split("+")) {
          const m = /^\s*(?:(\d+)\s*x\s+)?([A-Za-z0-9_&'(): .-]+)\s*$/.exec(token);
          const part = m ? map?.get(m[2].trim())?.cost : undefined;
          if (part == null || part <= 0) { ok = false; break; }
          sum += part * Number(m[1] || 1);
        }
        cost = ok ? sum : null;
      } else {
        cost = map?.get(p.supplierOfferId!)?.cost ?? null;
      }
    } else if (isFazerConfigured()) {
      const map = await fzCost(p.game.supplierSlug!);
      cost = map?.get(p.supplierOfferId!)?.cost ?? null;
    }
    if (cost == null || cost <= 0) continue;

    summary.checked++;
    if (match.price < cost) {
      summary.underpriced.push(
        `${label}: Kiraga $${match.price.toFixed(2)} < our cost $${cost.toFixed(2)} (${p.name.match(/[0-9][0-9,]*(?:\s*\+\s*[0-9][0-9,]*)?/)?.[0] ?? units})`
      );
    }
  }

  if (summary.underpriced.length) {
    const lines = [
      "⚠️ <b>Kiraga cheaper than our supplier</b>",
      `Snapshot age: ${Math.round(age / 60000)} min ago`,
      "",
      ...summary.underpriced.map((s) => `• ${escapeHtml(s)}`),
      "",
      "These packs cannot be price-matched profitably. Decide: new supplier, price up, or close.",
    ];
    if (summary.staleSnapshot) lines.push("⚠️ Snapshot is STALE (>24h) — refresh the crawler.");
    await notifyTelegram(lines.join("\n")).catch(() => {});
  }
  return summary;
}
