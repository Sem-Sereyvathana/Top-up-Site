/**
 * Sync diamond-game catalogs to pure 1:1 FazerCards packages, priced to
 * undercut Kira's ACTUAL listed prices (not a flat per-dia rate).
 *
 * Strategy:
 *   1. Only carry pure diamond offers from FazerCards (no stacks).
 *   2. Match each to Kira's real price for the same diamond count.
 *   3. Price = Kira * (1 - UNDERCUT). This is always profitable because
 *      FazerCards costs less than Kira for the same package.
 *   4. If Kira doesn't have that exact count, interpolate from neighbors.
 *      If outside Kira's range, fall back to cost * FLOOR_MARKUP.
 *   5. Weekly / membership / named passes: left completely untouched.
 *
 * DRY RUN by default. Apply with --apply:
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs \
 *     prisma/scripts/sync-pure-fazercards-catalog.ts --apply
 */
import { PrismaClient } from "@prisma/client";
import { readOffers, isFazerConfigured } from "../../lib/fazercards";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const UNDERCUT = 0.05; // 5% below Kira's actual price
const FLOOR_MARKUP = 1.15; // fallback for packages outside Kira's range

/** Kira's actual listed prices (sorted by diamond count). */
const KIRA_PRICES: Record<string, [number, number][]> = {
  "mobile-legends-kh": [
    [14, 0.29], [55, 0.85], [86, 1.29], [110, 1.59], [165, 2.45], [172, 2.55],
    [257, 3.67], [275, 3.65], [312, 4.25], [343, 4.89], [361, 5.15], [429, 6.15],
    [514, 7.19], [565, 7.45], [636, 8.75], [706, 9.35], [878, 12.19], [963, 13.19],
    [1049, 14.29], [1135, 14.89], [1220, 16.99], [1412, 19.45], [1584, 20.69],
    [1755, 23.0], [2195, 27.49], [2538, 32.49], [2901, 39.0], [3688, 45.99],
    [4394, 59.5], [5532, 69.5], [6238, 83.5], [7727, 104.49], [9288, 115.0], [11483, 145.0],
  ],
  "free-fire-kh": [
    [25, 0.30], [100, 0.88], [310, 2.85], [520, 4.65], [1060, 8.80],
    [2180, 17.77], [5600, 43.98], [11500, 90.60],
  ],
  "magic-chess-go-go-kh": [
    [86, 1.18], [172, 2.49], [257, 3.65], [344, 4.89], [706, 9.65],
    [1346, 18.89], [1825, 24.70], [2195, 30.50], [3688, 49.89],
    [5532, 72.58], [9288, 121.0],
  ],
};

const GAMES: Record<string, { category: string }> = {
  "mobile-legends-kh": { category: "mobile_legends_global" },
  "free-fire-kh": { category: "free_fire_my_sg" },
  "magic-chess-go-go-kh": { category: "magic_chess_gogo_global" },
};

const PASSY = /pass|membership|elite_pack|lite|level_up|battle_for|battle_bounty|recharge|weekly_card|card/i;
const DIAMOND_RE = /^(\d+)(?:_(\d+))?_diamonds?$/i;
const r2 = (n: number) => Math.round(n * 100) / 100;

function parseDiamonds(offerId: string): number | null {
  const m = DIAMOND_RE.exec(offerId.trim());
  return m ? Number(m[1]) + (m[2] ? Number(m[2]) : 0) : null;
}

/** Look up Kira's price for `dia` diamonds, interpolating if needed. */
function kiraPrice(table: [number, number][], dia: number): number | null {
  if (!table.length) return null;
  // exact match
  const exact = table.find(([d]) => d === dia);
  if (exact) return exact[1];
  // below range: use cheapest pack's rate
  if (dia < table[0][0]) return null;
  // above range: use most expensive pack's rate
  if (dia > table[table.length - 1][0]) return null;
  // interpolate between neighbors
  for (let i = 0; i < table.length - 1; i++) {
    const [d1, p1] = table[i];
    const [d2, p2] = table[i + 1];
    if (dia > d1 && dia < d2) {
      const ratio = (dia - d1) / (d2 - d1);
      return p1 + ratio * (p2 - p1);
    }
  }
  return null;
}

async function main() {
  if (!isFazerConfigured()) {
    console.error("FAZER_API_KEY not set.");
    process.exit(1);
  }

  for (const [slug, cfg] of Object.entries(GAMES)) {
    const game = await prisma.game.findUnique({
      where: { slug },
      select: { id: true, name: true, supplierSlug: true },
    });
    if (!game) { console.log(`⚠️  ${slug}: not found`); continue; }

    const category = game.supplierSlug || cfg.category;
    const kiraTable = KIRA_PRICES[slug] || [];
    console.log(`\n${"=".repeat(60)}`);
    console.log(`${game.name} (${slug}) via ${category}`);
    console.log(`${"=".repeat(60)}`);

    const offers = await readOffers(category, "topup");

    // desired catalog: pure diamond offers with a Kira match
    const desired = new Map<string, { dia: number; cost: number; price: number; source: "kira" | "floor" }>();
    for (const [id, info] of offers) {
      if (PASSY.test(id)) continue;
      const dia = parseDiamonds(id);
      if (dia === null) continue;

      const kira = kiraPrice(kiraTable, dia);
      let price: number, source: "kira" | "floor";
      if (kira !== null) {
        price = r2(Math.max(kira * (1 - UNDERCUT), info.cost * FLOOR_MARKUP));
        source = "kira";
      } else {
        price = r2(info.cost * FLOOR_MARKUP);
        source = "floor";
      }
      desired.set(id, { dia, cost: info.cost, price, source });
    }
    console.log(`FazerCards: ${offers.size} offers → ${desired.size} pure diamond packages (with Kira match or floor).`);

    const existing = await prisma.product.findMany({
      where: { gameId: game.id },
      select: { id: true, name: true, supplierOfferId: true, priceUsd: true, amount: true, bonus: true },
    });

    const byOffer = new Map<string, typeof existing[number]>();
    for (const p of existing) if (p.supplierOfferId) byOffer.set(p.supplierOfferId, p);

    // create or reprice
    let created = 0, repriced = 0, kept = 0;
    for (const [offerId, d] of desired) {
      const name = `${d.dia.toLocaleString("en-US")} Diamonds`;
      const match = byOffer.get(offerId);
      const tag = d.source === "kira" ? "kira-5%" : "floor";

      if (match) {
        if (match.priceUsd !== d.price) {
          console.log(`  ${APPLY ? "✅" : "·"} reprice ${name.padEnd(16)} $${match.priceUsd} → $${d.price}  [${tag}, fc=$${d.cost.toFixed(2)}]`);
          if (APPLY) await prisma.product.update({ where: { id: match.id }, data: { priceUsd: d.price, name } });
          repriced++;
        } else { kept++; }
      } else {
        console.log(`  ${APPLY ? "➕" : "·"} create  ${name.padEnd(16)} $${d.price}  [${tag}, fc=$${d.cost.toFixed(2)}]`);
        if (APPLY) {
          await prisma.product.create({
            data: {
              gameId: game.id, name, amount: d.dia, bonus: 0,
              priceUsd: d.price, supplierOfferId: offerId, active: true,
            },
          });
        }
        created++;
      }
    }

    // delete: not in desired set, not a named pass
    const desiredIds = new Set(desired.keys());
    let deleted = 0, blocked = 0;
    for (const p of existing) {
      if (p.supplierOfferId && desiredIds.has(p.supplierOfferId)) continue;
      if (p.supplierOfferId && PASSY.test(p.supplierOfferId)) continue;
      if (!p.supplierOfferId && !/diamond/i.test(p.name)) continue; // hand-named pass, keep

      const orders = await prisma.order.count({ where: { productId: p.id } });
      const promos = await prisma.promoCode.count({ where: { applicableProductId: p.id } });
      if (orders || promos) {
        console.log(`  ⛔ keep (referenced) ${p.name}`);
        blocked++;
        continue;
      }
      console.log(`  ${APPLY ? "🗑️" : "·"} delete  ${p.name}  [${p.supplierOfferId ?? "no-offer"}]`);
      if (APPLY) await prisma.product.delete({ where: { id: p.id } });
      deleted++;
    }

    console.log(`\n${APPLY ? "APPLIED" : "DRY RUN"} — ${created} created, ${repriced} repriced, ${kept} unchanged, ${deleted} deleted, ${blocked} kept.`);
  }

  console.log(`\n${APPLY ? "Done." : "Dry run. Re-run with --apply."}`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
