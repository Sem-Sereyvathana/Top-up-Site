// Smarter package matcher: normalizes product names/amounts/currencies so
// "86 Diamond" matches "86_Diamonds" and "500+500 Diamond" matches "500+500".
// Read-only by default; --apply writes the Bay2Game catalog mapping.
//
// Usage:
//   npx tsx --env-file=.env prisma/scripts/b2g-catalog-sync.ts           (dry run)
//   npx tsx --env-file=.env prisma/scripts/b2g-catalog-sync.ts --apply
import { PrismaClient } from "@prisma/client";
import { b2gProducts } from "../../lib/bay2game";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

// Curated game mapping with FALLBACK CHAINS: each game's packages are
// matched against its primary Bay2Game code first, then fallback codes.
// Rationale (operator-confirmed): Bay2Game splits regional catalogs — e.g.
// FF KH shares SG/MY's pack pool, MLBB KH is a subset of the mlbb master list.
const GAME_CODES: Record<string, string[]> = {
  "mobile-legends-kh": ["mobilelegends_kh", "mlbb"],
  "mobile-legends-indonesia": ["mlbb_global"],
  "mobile-legends-philippines": ["mlbb_ph"],
  "free-fire-kh": ["freefire_kh", "freefire_sgmy"],
  "free-fire-indonesia": ["freefire_id"],
  "free-fire-philippines": ["freefire_sgmy"],
  "free-fire-vietnam": ["freefire_vn"],
  "pubg-mobile": ["pubgm"],
  "pubg-mobile-auto": ["pubgm"],
  "8-ball-pool": ["8_ball_pool"],
  "blood-strike": ["bloodstrike"],
  "delta-force": ["deltaforce"],
  "growtopia": ["growtopia"],
  "honor-of-kings": ["hok"],
  "magic-chess-go-go-kh": ["magic_chess_gogo"],
  "sausage-man": ["sausage_man"],
  "stumble-guys": ["Stumble_Guys"],
  "zepeto": ["zepeto"],
  "valorant-kh": ["valorant_kh"],
  "league-of-legends-kh": ["league_of_legends_kh"],
  "wild-rift-kh": ["wild_rift_kh"],
};

// Operator decision 2026-12-28: FULL Bay2Game migration for top-ups — no
// product stays on Fazer. Loss-makers are MAPPED with their price RAISED to
// preserve the operator's standard margin (same rule as the price watcher:
// target = cost / (1 - margin)), where margin = the store's typical healthy
// gross margin (13%, derived from the current catalog's average).
const SKIP_LOSS_MAKERS = false;
// Margin restored on loss-makers (fraction of price). 0.13 ≈ the store's
// existing average gross margin across supplier products.
const RESTORE_MARGIN = 0.13;

// Words that carry no discriminating information in package names.
const NOISE = new Set([
  "diamond", "diamonds", "uc", "bc", "coins", "coin", "cash", "gems", "gem",
  "tokens", "token", "vouchers", "voucher", "robux", "stars", "points", "point",
  "pack", "package", "the", "and", "x",
]);

/** Reduce a product name to its numbers: "86 Diamond" -> "86", "500+500 Diamond" -> "500+500",
 *  "86 Diamonds (78 + 8 Bonus)" -> "86" (bonus-only numbers after the first quantity are ignored
 *  unless the name is a first-top-up style "X + Y" — then both numbers count). */
function nameKey(name: string): string {
  const n = name.toLowerCase().replace(/\(.*?\)/g, " "); // drop parentheticals
  const nums = (n.match(/\d+/g) || []).map((x) => String(Number(x)));
  if (nums.length >= 2 && /\+/.test(n)) return `${nums[0]}+${nums[1]}`;
  return nums[0] ?? "";
}

/** Full normalized string for fallback exact matching. */
function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Word-level key: drop noise words, keep the rest: "Weekly Pass X2" -> "weeklypass2". */
function wordKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\(.*?\)/g, " ")
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !NOISE.has(w))
    .join("");
}

interface MatchResult {
  product: { id: string; name: string; priceUsd: number; costUsd: number | null; lockedMarginPct: number | null; supplierOfferId: string | null };
  b2g: { product_code: string; name: string; sell_price: number } | null;
  how: "offer-code" | "name" | "amount" | "none";
}

function matchProduct(
  p: { id: string; name: string; priceUsd: number; costUsd: number | null; lockedMarginPct: number | null; supplierOfferId: string | null },
  b2gList: { product_code: string; name: string; sell_price: number }[]
): MatchResult {
  // 1) existing supplierOfferId already a Bay2Game product_code
  if (p.supplierOfferId) {
    const byCode = b2gList.find((b) => norm(b.product_code) === norm(p.supplierOfferId!));
    if (byCode) return { product: p, b2g: byCode, how: "offer-code" };
  }
  // 2) exact normalized name
  const byName = b2gList.find((b) => norm(b.name) === norm(p.name));
  if (byName) return { product: p, b2g: byName, how: "name" };
  // 3) amount key + word key (both must agree when there is more than one candidate)
  const pk = nameKey(p.name);
  const pw = wordKey(p.name);
  const candidates = b2gList.filter((b) => nameKey(b.name) === pk && pk !== "");
  if (candidates.length === 1) return { product: p, b2g: candidates[0], how: "amount" };
  if (candidates.length > 1) {
    const exact = candidates.find((b) => wordKey(b.name) === pw);
    if (exact) return { product: p, b2g: exact, how: "amount" };
  }
  return { product: p, b2g: null, how: "none" };
}

async function main() {
  const slugs = Object.keys(GAME_CODES);
  const games = await prisma.game.findMany({
    where: { slug: { in: slugs } },
    select: {
      id: true, slug: true, name: true, supplierSlug: true,
      products: { where: { active: true }, select: { id: true, name: true, priceUsd: true, costUsd: true, lockedMarginPct: true, supplierOfferId: true } },
    },
    orderBy: { name: "asc" },
  });

  let totalMatched = 0, totalUnmatched = 0, totalLossSkipped = 0, gamesReady = 0;
  const report: string[] = [];
  const productLists = new Map<string, Awaited<ReturnType<typeof b2gProducts>>>();

  for (const g of games) {
    const codes = GAME_CODES[g.slug];
    for (const c of codes) {
      if (!productLists.has(c)) productLists.set(c, await b2gProducts(c));
    }
    const primary = productLists.get(codes[0])!;
    const fallbacks = codes.slice(1).map((c) => productLists.get(c)!);
    // Match against the primary catalog first; then try fallback catalogs for
    // whatever is still unmatched. The winning product_code is unique enough
    // (each carries its region prefix) that fulfillment needs no extra field.
    const results = new Map<string, MatchResult>();
    for (const p of g.products) results.set(p.id, matchProduct(p, primary));
    for (const fb of fallbacks) {
      for (const r of results.values()) {
        if (r.b2g) continue;
        const retry = matchProduct(r.product, fb);
        if (retry.b2g) results.set(r.product.id, retry);
      }
    }
    const all = [...results.values()];
    const matched = all.filter((r) => r.b2g);
    const lossMakers = all.filter((r) => r.b2g && r.product.priceUsd - r.b2g.sell_price <= 0);
    const unmatched = all.filter((r) => !r.b2g);
    totalMatched += matched.length;
    totalUnmatched += unmatched.length;
    totalLossSkipped += lossMakers.length;
    if (matched.length > 0) gamesReady++;

    report.push(`\n=== ${g.name} -> ${codes.join(" | ")}: ${matched.length}/${all.length} matched, ${lossMakers.length} repriced ===`);
    for (const r of matched) {
      const newCost = r.b2g!.sell_price;
      let price = r.product.priceUsd;
      let profit = price - newCost;
      // Full-migration rule: never sell at a loss. If the current price can't
      // clear the Bay2Game cost at the store's standard margin, raise it —
      // same formula as the price watcher: cost / (1 - margin), rounded UP
      // to the cent.
      if (profit <= 0) {
        price = Math.ceil((newCost / (1 - RESTORE_MARGIN)) * 100) / 100;
        profit = price - newCost;
      }
      report.push(`  ✓ [${r.how}] ${r.product.name} ($${price.toFixed(2)}${price !== r.product.priceUsd ? ` was $${r.product.priceUsd.toFixed(2)}` : ""}) <- ${r.b2g!.product_code} $${newCost.toFixed(2)} profit $${profit.toFixed(2)}`);
      if (APPLY) {
        const margin = r6(Math.max(1e-6, Math.min(0.99, profit / Math.max(price, 0.01))));
        await prisma.product.update({
          where: { id: r.product.id },
          data: {
            supplierOfferId: r.b2g!.product_code,
            costUsd: newCost,
            lockedMarginPct: margin,
            ...(price !== r.product.priceUsd ? { priceUsd: price } : {}),
          },
        });
      }
    }
    if (lossMakers.length) report.push(`  ↑ repriced to restore ${RESTORE_MARGIN * 100}% margin: ${lossMakers.map((u) => `${u.product.name} $${u.product.priceUsd.toFixed(2)}->${Math.ceil((u.b2g!.sell_price / (1 - RESTORE_MARGIN)) * 100) / 100}`).join(", ")}`);
    if (unmatched.length) report.push(`  — unmatched (${unmatched.length}): ${unmatched.map((u) => u.product.name).join(", ")}`);
    // Full-replace rule (operator 2026-12-28): Bay2Game's catalog BECOMES the
    // storefront. Unmatched Fazer-era packages are deactivated (hidden, not
    // deleted — order history stays intact).
    if (APPLY) {
      for (const u of unmatched) {
        await prisma.product.update({ where: { id: u.product.id }, data: { active: false, stock: 0 } });
      }
    }
    if (APPLY) {
      // supplierSlug stores the PRIMARY code (what fulfillment queries first);
      // per-product supplierOfferId carries the actual winning code.
      await prisma.game.update({ where: { id: g.id }, data: { supplierSlug: codes[0] } });
    }
  }

  console.log(report.join("\n"));
  console.log(`\n${APPLY ? "APPLIED" : "DRY RUN"}: ${totalMatched} products matched, ${totalLossSkipped} loss-skipped, ${totalUnmatched} unmatched, ${gamesReady} games switched.`);
  if (!APPLY) console.log("Re-run with --apply to write.");
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
