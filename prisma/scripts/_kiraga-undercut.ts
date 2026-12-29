// Compare our active products against fresh Kiraga prices.
// For every product, find the matching Kiraga offer (same units + same
// currency label). Report: cheaper / equal / more expensive, plus no-match.
// Read-only; --apply writes priceUsd = kiraga - 0.01 when profitable.
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

// The same exclusions as price-from-kiragamestore.ts: non-supplier games,
// and curated/SPECIAL packages are not Kiraga-matched.
const EXCLUDED_GAMES = /roblox|robux|minecraft/i;
const SPECIAL = /pass|membership|bundle|pack|subscription|monthly|weekly|premium|elite|prime|season|battle|lucky|special|gift|first|level|card|chest|ticket|material|cash|scratch|coda|operations|warfare|deal|silver/i;

function unitsOf(name: string, amount: number, bonus: number) {
  const m = name.match(/([0-9][0-9,]*)\s*(?:\+\s*([0-9][0-9,]*))?/);
  if (!m) return amount + bonus;
  return Number(m[1].replace(/,/g, "")) + (m[2] ? Number(m[2].replace(/,/g, "")) : 0);
}
function currencyLabel(name: string) {
  return name.replace(/^[^A-Za-z]*(?:[0-9][0-9,]*)(?:\s*\+\s*[0-9][0-9,]*)?\s*/i, "").trim().toLowerCase();
}

// Map our game slugs to the Kiraga extraction keys.
const SLUG_TO_KIRAGA: Record<string, string> = {
  "mobile-legends-kh": "mobile-legends-kh",
  "mobile-legends": "mobile-legends-kh",
  "mobile-legends-indonesia": "mobile-legends-indonesia",
  "mobile-legends-singapore": "mobile-legends-singapore",
  "mobile-legends-philippines": "mobile-legends-philippines",
  "free-fire-kh": "free-fire-kh",
  "free-fire-id": "free-fire-id",
  "honor-of-kings": "honor-of-kings",
  "valorant-kh": "valorant-kh",
  "zepeto": "zepeto",
  "pubg-mobile-auto": "pubg-mobile-auto",
  "delta-force": "delta-force",
  "blood-strike": "blood-strike",
  "honkai-star-rail-global": "honkai-star-rail-global",
  "magic-chess-go-go-kh": "magic-chess-go-go-kh",
};

async function main() {
  const date = new Date().toISOString().slice(0, 10);
  const data = JSON.parse(fs.readFileSync(`tmp-research/kiraga-prices-${date}.json`, "utf8"));
  const products = await prisma.product.findMany({
    where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
    select: { id: true, name: true, amount: true, bonus: true, priceUsd: true, costUsd: true, gameId: true, game: { select: { slug: true, name: true, supplierSlug: true } } },
  });

  const rows: any[] = [];
  for (const p of products) {
    const g = p.game;
    if (EXCLUDED_GAMES.test(`${g.slug} ${g.name} ${p.name}`) || SPECIAL.test(`${p.name} ${p.supplierOfferId}`)) continue;
    const kiragaGame = SLUG_TO_KIRAGA[g.slug];
    if (!kiragaGame) { rows.push({ status: "no-kiraga-game", game: g.slug, product: p.name }); continue; }
    const offers = data.games[kiragaGame] || [];
    const units = unitsOf(p.name, p.amount, p.bonus);
    const label = currencyLabel(p.name);
    const candidates = offers.filter((o) => {
      const oUnits = unitsOf(o.label, 0, 0);
      const oLabel = currencyLabel(o.label);
      return oUnits === units && (oLabel === label || oLabel.includes(label) || label.includes(oLabel));
    });
    if (!candidates.length) { rows.push({ status: "no-match", game: g.slug, product: p.name, priceUsd: p.priceUsd }); continue; }
    const best = candidates.sort((a, b) => a.price - b.price)[0];
    const target = r2(best.price - 0.01);
    const min = p.costUsd == null ? null : r2(p.costUsd + 0.01);
    const status = p.priceUsd <= target ? "already-cheaper-or-equal" : (min != null && target < min ? "cost-protected" : "ready");
    rows.push({ status, productId: p.id, game: g.slug, product: p.name, priceUsd: p.priceUsd, kiraga: best.price, target, costUsd: p.costUsd });
  }

  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.status] = (counts[r.status] || 0) + 1;
  console.log(JSON.stringify(counts));
  console.log("");
  for (const st of ["ready", "cost-protected", "already-cheaper-or-equal", "no-match", "no-kiraga-game"]) {
    const list = rows.filter((r) => r.status === st);
    console.log(`── ${st} (${list.length}) ──`);
    for (const r of list) {
      console.log(`  ${r.game} | ${r.product} | ours $${(r.priceUsd ?? 0).toFixed(2)} | kira $${(r.kiraga ?? 0).toFixed(2)} | target $${(r.target ?? 0).toFixed(2)}`);
    }
    console.log("");
  }
  if (APPLY) {
    let n = 0, noCost = 0;
    for (const r of rows.filter((x) => x.status === "ready")) {
      // Also re-lock the margin to the NEW price so the margin watcher
      // (lib/fazerWatch.ts) preserves the undercut instead of restoring the
      // old price. lockedMarginPct = (newPrice - cost) / newPrice, clamped to
      // [0, 0.99] exactly like the watcher does. Products with unknown cost
      // get price only — the watcher will lock whatever margin results.
      const cost = r.costUsd ?? null;
      const newPrice = r.target!;
      const lockedMargin = cost != null && cost > 0
        ? Math.max(0, Math.min(0.99, (newPrice - cost) / Math.max(newPrice, 0.01)))
        : null;
      await prisma.product.update({
        where: { id: (r as any).productId },
        data: { priceUsd: newPrice, ...(lockedMargin !== null ? { lockedMarginPct: lockedMargin } : {}) },
      });
      if (lockedMargin === null) noCost++;
      n++;
    }
    console.log(`applied ${n}${noCost ? ` (${noCost} without known cost — margin will be locked on next watch)` : ""}`);
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
