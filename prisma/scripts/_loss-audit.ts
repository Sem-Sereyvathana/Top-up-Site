// One-off audit: every ACTIVE product vs its cost — FazerCards' live price
// when reachable, Product.costUsd (snapshotted/admin-set) otherwise, and the
// derived Robux Send / Quick Login cost rates for own-stock games.
// Flags anything selling at or below cost.
import { PrismaClient } from "@prisma/client";
import { partsFor, readOffers, isFazerConfigured } from "../../lib/fazercards";
import { derivedCostUsd, getResellerRates } from "../../lib/resellerRates";
import { isRobuxGame, isQuickLoginGame, isGiftcardGame } from "../../lib/utils";

const prisma = new PrismaClient();
const micro = (n: number) => Math.round(n * 1_000_000);

interface Row {
  game: string;
  name: string;
  price: number;
  cost: number;
  costKind: "live" | "stored" | "derived";
  profit: number;
  marginPct: number;
}

async function main() {
  const liveOk = isFazerConfigured();
  const rates = await getResellerRates();

  const products = await prisma.product.findMany({
    where: { active: true, game: { active: true } },
    select: {
      name: true,
      amount: true,
      priceUsd: true,
      resellerPriceUsd: true,
      supplierOfferId: true,
      costUsd: true,
      stock: true,
      game: { select: { name: true, slug: true, currencyName: true, supplierSlug: true } },
    },
    orderBy: [{ game: { sortOrder: "asc" } }, { sortOrder: "asc" }],
  });

  const cache = new Map<string, Map<string, { cost: number; stock: number | null }> | null>();
  async function offersFor(category: string, kind: "topup" | "giftcard") {
    const key = `${kind}|${category}`;
    if (!cache.has(key)) {
      if (!liveOk) {
        cache.set(key, null);
      } else {
        try {
          cache.set(key, await readOffers(category, kind));
        } catch (err) {
          console.error(`  ! live read failed ${key}: ${err instanceof Error ? err.message : err}`);
          cache.set(key, null);
        }
      }
    }
    return cache.get(key)!;
  }

  const lossRows: Row[] = [];
  const thinRows: Row[] = [];
  let checked = 0;
  let liveCosts = 0;
  const unpriceable: string[] = [];

  for (const p of products) {
    const g = p.game;
    let cost: number | null = null;
    let kind: Row["costKind"] | null = null;

    // 1) Robux Send / Quick Login: derived from admin cost rates (own stock)
    const isQuick = g.slug === "robux-quick-login" || isQuickLoginGame(g.slug, g.name);
    if (isQuick || (isRobuxGame({ slug: g.slug, currencyName: g.currencyName ?? "" }) && !isGiftcardGame({ slug: g.slug }))) {
      const key = isQuick ? "quick-login" : "robux-send";
      cost = derivedCostUsd(key as "robux-send" | "quick-login", p.amount, rates);
      kind = cost !== null ? "derived" : null;
    }

    // 2) Supplier-linked: live FazerCards price; fall back to stored costUsd
    if (cost === null && g.supplierSlug && p.supplierOfferId) {
      let parts;
      try {
        parts = partsFor(g.supplierSlug, p.supplierOfferId);
      } catch {
        unpriceable.push(`${g.name} — ${p.name} (bad offer spec "${p.supplierOfferId}")`);
        continue;
      }
      const costs: { cost: number; stock: number | null }[] = [];
      let failed = false;
      let missing = false;
      for (const part of parts) {
        const map = await offersFor(part.category, part.kind);
        if (!map) {
          failed = true;
          break;
        }
        const info = map.get(part.kind === "giftcard" ? part.cardId : part.offerId);
        if (!info) {
          missing = true;
          break;
        }
        costs.push(info);
      }
      if (!failed && !missing) {
        cost = costs.reduce((s, c) => s + micro(c.cost), 0) / 1e6;
        kind = "live";
      } else if (p.costUsd !== null && p.costUsd !== undefined && p.costUsd > 0) {
        // stored snapshot (set by admin or last live dispatch)
        let stored = 0;
        let okStored = true;
        try {
          const nParts = partsFor(g.supplierSlug, p.supplierOfferId!).length || 1;
          stored = p.costUsd; // stored value is per one unit of the package
        } catch {
          okStored = false;
        }
        if (okStored) {
          cost = p.costUsd;
          kind = "stored";
        }
      }
      if (missing && cost === null) {
        unpriceable.push(`${g.name} — ${p.name} (offer no longer listed at FazerCards)`);
        continue;
      }
    }

    // 3) Own-stock products with admin-set costUsd but no supplier link
    if (cost === null && p.costUsd !== null && p.costUsd !== undefined && p.costUsd > 0) {
      cost = p.costUsd;
      kind = "stored";
    }

    if (cost === null || kind === null) {
      unpriceable.push(`${g.name} — ${p.name} (no cost source)`);
      continue;
    }

    checked++;
    if (kind === "live") liveCosts++;
    const profit = p.priceUsd - cost;
    const row: Row = {
      game: g.name,
      name: p.name,
      price: p.priceUsd,
      cost,
      costKind: kind,
      profit,
      marginPct: p.priceUsd > 0 ? (profit / p.priceUsd) * 100 : 0,
    };
    if (profit <= 0) lossRows.push(row);
    else if (profit < 0.1) thinRows.push(row);
  }

  const fmt = (r: Row) =>
    `  ${r.game} — ${r.name}\n      price $${r.price.toFixed(2)}  |  ${r.costKind} cost $${r.cost.toFixed(2)}  |  profit ${r.profit >= 0 ? "+" : ""}$${r.profit.toFixed(2)} (${r.marginPct.toFixed(0)}%)`;

  console.log(`\n=========== SELLING AT A LOSS (${lossRows.length}) ===========`);
  lossRows.sort((a, b) => a.profit - b.profit).forEach((r) => console.log(fmt(r) + "   ❌"));

  console.log(`\n=========== THIN — profit under $0.10 (${thinRows.length}) ===========`);
  thinRows.sort((a, b) => a.profit - b.profit).forEach((r) => console.log(fmt(r) + "   ⚠️"));

  console.log(`\n=========== summary ===========`);
  console.log(`active products checked: ${checked} (live FazerCards cost: ${liveCosts}, stored/derived: ${checked - liveCosts})`);
  console.log(`selling at a loss: ${lossRows.length} | thin: ${thinRows.length}`);
  if (unpriceable.length) {
    console.log(`no cost source for ${unpriceable.length} products (skipped):`);
    unpriceable.forEach((u) => console.log(`  - ${u}`));
  }
  const perGame = new Map<string, number>();
  lossRows.forEach((r) => perGame.set(r.game, (perGame.get(r.game) || 0) + 1));
  if (perGame.size) {
    console.log(`losses by game: ${[...perGame.entries()].map(([g, n]) => `${g}: ${n}`).join(", ")}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
