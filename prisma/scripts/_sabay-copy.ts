// Sabay copy-price pass: for products priced ABOVE their Sabay match,
// set priceUsd = sabay price (copy, not undercut). Already-cheaper rows stay.
// Re-locks margin as FRACTION. Stumble 250 Gems gets a cost-floor check.
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";

const prisma = new PrismaClient();
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const SABAY_KEY: Record<string, string> = {
  "growtopia": "growtopia",
  "8-ball-pool": "8-ball-pool",
  "league-of-legends-kh": "league-of-legends-kh",
  "wild-rift-kh": "wild-rift-kh",
  "free-fire-vietnam": "free-fire-vn",
  "honkai-impact-3rd-kh": "honkai-impact-3rd-kh",
  "sausage-man": "sausage-man",
  "stumble-guys": "stumble-guys",
  "magic-chess-go-go-kh": "magic-chess-go-go-kh",
};

function unitsOf(name: string, amount: number, bonus: number): number {
  const m = name.match(/([0-9][0-9,]*)\s*(?:\+\s*([0-9][0-9,]*))?/);
  if (!m) return amount + bonus;
  return Number(m[1].replace(/,/g, "")) + (m[2] ? Number(m[2].replace(/,/g, "")) : 0);
}
function currencyLabel(name: string): string {
  return name.replace(/^[^A-Za-z]*(?:[0-9][0-9,]*)(?:\s*\+\s*[0-9][0-9,]*)?\s*/i, "").trim().toLowerCase();
}

async function main() {
  const sabay = JSON.parse(fs.readFileSync("data/sabay-prices-latest.json", "utf8"));
  const games = await prisma.game.findMany({ where: { active: true }, select: { id: true, slug: true } });

  let raised = 0;
  for (const g of games) {
    const key = SABAY_KEY[g.slug];
    if (!key) continue;
    const offers = (sabay.games[key] ?? []).map((o: any) => ({ label: String(o.name ?? o.label), price: o.price })).filter((o: any) => typeof o.label === "string" && Number.isFinite(o.price));
    if (!offers.length) continue;
    const products = await prisma.product.findMany({ where: { gameId: g.id, active: true } });
    for (const p of products) {
      const u = unitsOf(p.name, p.amount ?? 0, p.bonus ?? 0);
      const label = currencyLabel(p.name);
      const cands = offers.filter((o: any) => {
        const oU = unitsOf(o.label, 0, 0);
        const oL = currencyLabel(o.label);
        return oU === u && (oL === label || oL.includes(label) || label.includes(oL));
      });
      if (cands.length !== 1) continue; // ambiguous -> skip (learned from the kiraga matcher lesson)
      const sabayPrice = cands[0].price;
      if (p.priceUsd <= sabayPrice + 0.004) continue; // already cheaper or equal -> keep
      const target = r2(sabayPrice);
      const cost = p.costUsd == null ? null : Number(p.costUsd);
      if (cost != null && target < cost * 1.01) { console.log(`COST-PROTECTED ${g.slug} ${p.name}: target $${target} < cost $${cost} — skipping`); continue; }
      const margin = cost ? Math.round(((target - cost) / target) * 10000) / 10000 : null;
      console.log(`${g.slug.padEnd(20)} ${p.name.padEnd(40)} $${p.priceUsd} -> $${target}${margin != null ? ` | margin ${(margin * 100).toFixed(1)}%` : " | no cost"}`);
      await prisma.product.update({
        where: { id: p.id },
        data: { priceUsd: target, ...(margin != null ? { lockedMarginPct: margin } : {}) },
      });
      raised++;
    }
  }
  console.log(`\n${raised} prices copied down to Sabay`);
}
main().finally(() => prisma.$disconnect());
