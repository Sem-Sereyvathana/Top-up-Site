import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { hideDominatedProducts } from "../../lib/packageCatalog";

/**
 * Restore/upsert the operator-supplied FazerCards catalog without deleting data.
 *
 * The catalog file is a stream of JSON objects (not one JSON array), so this
 * parser accepts both that format and a normal JSON array. Products are keyed
 * by (game supplierSlug, supplierOfferId); existing rows, order history,
 * promo-code references, users, payments, and wallets are never deleted.
 *
 * Dry run by default. Apply only with --apply:
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs \
 *     prisma/scripts/restore-fazercards-catalog.ts --apply
 */
const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATALOG_PATH = path.resolve(process.cwd(), process.env.FAZER_CATALOG_PATH || "fazercards-catalog.json");
const UNDERCUT = 0.03; // USD below a Kiraga reference price when one exists
const COST_MARKUP = 1.15; // safe profit floor where no reference exists
const r2 = (n: number) => Math.round(n * 100) / 100;

type CatalogItem = {
  id?: string;
  name?: string;
  topup_id?: string;
  image?: string;
  products?: Array<{
    id?: string;
    name?: string;
    display_name?: string;
    price?: number | string;
    priceUsd?: number | string;
    price_usd?: number | string;
    fields?: Array<{ name?: string; label?: string; required?: boolean }>;
  }>;
};

// Existing repository reference prices from KiragaStore. Values are USD and
// represent the nearest comparable package; interpolation is intentionally
// conservative and the supplier-cost floor always wins.
const KIRA: Record<string, Array<[number, number]>> = {
  mobile_legends_global: [[14,.29],[55,.85],[86,1.29],[110,1.59],[165,2.45],[172,2.55],[257,3.67],[275,3.65],[312,4.25],[343,4.89],[361,5.15],[429,6.15],[514,7.19],[565,7.45],[636,8.75],[706,9.35],[878,12.19],[963,13.19],[1049,14.29],[1135,14.89],[1220,16.99],[1412,19.45],[1584,20.69],[1755,23],[2195,27.49],[2538,32.49],[2901,39],[3688,45.99],[4394,59.5],[5532,69.5],[6238,83.5],[7727,104.49],[9288,115],[11483,145]],
  free_fire_my_sg: [[25,.30],[100,.88],[310,2.85],[520,4.65],[1060,8.80],[2180,17.77],[5600,43.98],[11500,90.60]],
};
const NAMED: Record<string, number> = {
  "Weekly Pass": 1.48, "Weekly Diamond Pass": 1.48, "Twilight Pass": 8.50,
  "Weekly Elite Pack": .80, "Monthly Elite Pack": 4.19,
  "Weekly Membership": 1.54, "Monthly Membership": 7.49, "Weekly Lite": .29,
};

function readJsonStream(text: string): CatalogItem[] {
  const decoder = JSON.parse;
  const values: any[] = [];
  let start = -1, depth = 0, inString = false, escaped = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) { if (escaped) escaped = false; else if (ch === "\\") escaped = true; else if (ch === '"') inString = false; continue; }
    if (ch === '"') { inString = true; continue; }
    // The supplied file is a concatenation of object-shaped records, with
    // occasional stray array punctuation between records. Parse only JSON
    // objects so that punctuation cannot make the whole restore fail.
    if (ch === "{") { if (depth++ === 0) start = i; }
    else if (ch === "}") {
      if (--depth === 0 && start >= 0) { values.push(decoder(text.slice(start, i + 1))); start = -1; }
    }
  }
  const items = values.flatMap((v) => Array.isArray(v) ? v : [v]).map((v) => v?.item || v).filter((v) => v?.topup_id && Array.isArray(v.products));
  if (!items.length) throw new Error(`No catalog items found in ${CATALOG_PATH}`);
  return items;
}

function amountAndBonus(name: string, id: string): { amount: number; bonus: number } {
  const source = `${name} ${id}`.replace(/,/g, "");
  const m = source.match(/(\d+)(?:\s*[_+]\s*(\d+))?/);
  return { amount: m ? Number(m[1]) : 0, bonus: m?.[2] ? Number(m[2]) : 0 };
}
function referencePrice(category: string, name: string, amount: number): number | null {
  if (NAMED[name.trim()] !== undefined) return NAMED[name.trim()];
  const rows = KIRA[category];
  if (!rows || amount <= 0) return null;
  const exact = rows.find(([n]) => n === amount);
  if (exact) return exact[1];
  const nearest = [...rows].sort((a, b) => Math.abs(a[0] - amount) - Math.abs(b[0] - amount)).slice(0, 3);
  return amount * nearest.reduce((sum, [n, p]) => sum + p / n, 0) / nearest.length;
}
function gameMeta(item: CatalogItem) {
  const category = String(item.topup_id);
  const lower = `${category} ${item.name || ""}`.toLowerCase();
  const fields = item.products?.find((p) => p.fields?.length)?.fields || [];
  const uidLabel = fields[0]?.label || (lower.includes("genshin") || lower.includes("honkai") ? "UID" : "Player ID");
  let currencyName = "Credits";
  if (lower.includes("pubg")) currencyName = "UC";
  else if (lower.includes("legend")) currencyName = "Diamonds";
  else if (lower.includes("fire")) currencyName = "Diamonds";
  else if (lower.includes("delta")) currencyName = "Delta Coins";
  else if (lower.includes("blood")) currencyName = "Blood Coins";
  else if (lower.includes("honkai")) currencyName = "Oneiric Shards";
  else if (lower.includes("codm") || lower.includes("call of duty")) currencyName = "CP";
  else if (lower.includes("8_ball")) currencyName = "Coins / Cash";
  const slug = category.replace(/_/g, "-");
  return { slug, name: String(item.name || category).replace(/\s*\([^)]*\)\s*$/, (x) => x), category, uidLabel, currencyName };
}

async function main() {
  const items = readJsonStream(fs.readFileSync(CATALOG_PATH, "utf8"));
  const seen = new Set<string>();
  let createdGames = 0, updatedGames = 0, createdProducts = 0, updatedProducts = 0;
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: ${items.length} catalog entries from ${CATALOG_PATH}`);
  for (const item of items) {
    const meta = gameMeta(item);
    if (seen.has(meta.category)) { console.log(`skip duplicate category ${meta.category}`); continue; }
    seen.add(meta.category);
    const oldGame = await prisma.game.findUnique({ where: { slug: meta.slug }, include: { products: true } });
    const gameData = { name: meta.name, description: `Top up ${meta.name}`, imageUrl: String(item.image || ""), currencyName: meta.currencyName, uidLabel: meta.uidLabel, uidExample: "Enter your Player ID", supplierSlug: meta.category, active: true };
    console.log(`\n${meta.name} [${meta.category}] — ${item.products!.length} packages`);
    if (APPLY) {
      const game = await prisma.game.upsert({ where: { slug: meta.slug }, update: gameData, create: { ...gameData, slug: meta.slug, featured: false, sortOrder: 100 + seen.size } });
      if (oldGame) updatedGames++; else createdGames++;
      for (const raw of item.products!) {
        const offerId = String(raw.id || "").trim();
        if (!offerId) continue;
        const name = String(raw.display_name || raw.name || offerId);
        const supplierCost = Number(raw.priceUsd ?? raw.price_usd ?? raw.price);
        if (!Number.isFinite(supplierCost) || supplierCost <= 0) continue;
        const parsed = amountAndBonus(name, offerId);
        const ref = referencePrice(meta.category, name, parsed.amount);
        const price = r2(Math.max(ref === null ? 0 : ref - UNDERCUT, supplierCost * COST_MARKUP));
        const old = oldGame?.products.find((p) => p.supplierOfferId === offerId);
        const data = { name, amount: parsed.amount, bonus: parsed.bonus, priceUsd: price, costUsd: supplierCost, imageUrl: String(item.image || "") || null, supplierOfferId: offerId, active: true, sortOrder: item.products!.indexOf(raw) };
        if (old) { await prisma.product.update({ where: { id: old.id }, data }); updatedProducts++; }
        else { await prisma.product.create({ data: { ...data, gameId: game.id } }); createdProducts++; }
        console.log(`  ${old ? "update" : "create"} ${offerId}: cost=$${supplierCost.toFixed(4)} sell=$${price.toFixed(2)}${ref === null ? " [cost floor]" : " [Kiraga -$0.03]"}`);
      }
      const hidden = await hideDominatedProducts(game.id);
      if (hidden) console.log(`  hid ${hidden} dominated package(s)`);
    } else {
      for (const raw of item.products!) {
        const cost = Number(raw.priceUsd ?? raw.price_usd ?? raw.price); const name = String(raw.display_name || raw.name || raw.id || "");
        const parsed = amountAndBonus(name, String(raw.id || "")); const ref = referencePrice(meta.category, name, parsed.amount);
        const price = Number.isFinite(cost) && cost > 0 ? r2(Math.max(ref === null ? 0 : ref - UNDERCUT, cost * COST_MARKUP)) : 0;
        console.log(`  ${String(raw.id || "").padEnd(42)} cost=$${cost.toFixed(4)} sell=$${price.toFixed(2)}${ref === null ? " [cost floor]" : " [Kiraga -$0.03]"}`);
      }
    }
  }
  console.log(`\n${APPLY ? "APPLIED" : "DRY RUN ONLY"}. ${createdGames} games created, ${updatedGames} games updated, ${createdProducts} products created, ${updatedProducts} products updated.`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
