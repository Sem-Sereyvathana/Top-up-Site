/**
 * Import requested games directly from the live FazerCards catalog.
 *
 * Dry run by default. Use --apply to upsert games and products.
 * Selling prices are the supplier cost plus 15%, rounded to cents.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const BASE_URL = (process.env.FAZER_BASE_URL || "https://api.fzr.cards/api/v2").replace(/\/+$/, "");
const API_KEY = (process.env.FAZER_API_KEY || "").trim();
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;

type GameSpec = {
  category: string;
  slug: string;
  name: string;
  currencyName: string;
  uidLabel: string;
  description: string;
  imageUrl: string;
  sortOrder: number;
};

const games: GameSpec[] = [
  { category: "lol_kh", slug: "league-of-legends-kh", name: "League of Legends (KH)", currencyName: "RP", uidLabel: "Riot ID (Name#TAG)", description: "Top up RP for League of Legends Cambodia", imageUrl: "https://cdn.sharustore.com/games/league-of-legends.jpg", sortOrder: 10 },
  { category: "wild_rift_kh", slug: "wild-rift-kh", name: "Wild Rift (KH)", currencyName: "Wild Cores", uidLabel: "Riot ID (Name#TAG)", description: "Top up Wild Cores for League of Legends: Wild Rift Cambodia", imageUrl: "https://reseller.fazercards.com/api/v2/media/game-key-covers/59900c1d-77e0-4550-b010-8aca5185c7dd.webp", sortOrder: 11 },
  { category: "stumble_guys", slug: "stumble-guys", name: "Stumble Guys", currencyName: "Gems / Tokens", uidLabel: "User ID", description: "Top up Gems and Tokens for Stumble Guys", imageUrl: "https://reseller.fazercards.com/api/v2/media/game-key-covers/f1586cbd-72e8-4247-9cb6-f8dae36720c1.jpg", sortOrder: 12 },
  { category: "sausage_man", slug: "sausage-man", name: "Sausage Man", currencyName: "Candies", uidLabel: "Character ID", description: "Top up Candies for Sausage Man", imageUrl: "https://reseller.fazercards.com/api/v2/media/game-key-covers/a255fbf4-2b9c-42b8-b808-0fc7981250b6.png", sortOrder: 13 },
  { category: "pubg_mobile_auto", slug: "pubg-mobile-auto", name: "PUBG Mobile (Auto)", currencyName: "UC", uidLabel: "Player ID", description: "Automatic PUBG Mobile UC delivery", imageUrl: "https://cdn.sharustore.com/games/pubgm.jpg", sortOrder: 14 },
  { category: "8_ball_pool", slug: "8-ball-pool", name: "8 Ball Pool", currencyName: "Coins / Cash", uidLabel: "Unique ID", description: "Top up Coins and Cash for 8 Ball Pool", imageUrl: "https://cdn.sharustore.com/games/8-ball-pool.jpg", sortOrder: 15 },
  { category: "growtopia", slug: "growtopia", name: "Growtopia", currencyName: "Items", uidLabel: "GrowID", description: "Top up Growtopia items and passes", imageUrl: "https://cdn.sharustore.com/games/growtopia.jpg", sortOrder: 16 },
  { category: "honkai_star_rail_global", slug: "honkai-star-rail", name: "Honkai: Star Rail", currencyName: "Oneiric Shards", uidLabel: "Player ID", description: "Top up Oneiric Shards for Honkai: Star Rail", imageUrl: "https://cdn.sharustore.com/games/hsr.jpg", sortOrder: 5 },
  { category: "honkai_impact_3rd_kh", slug: "honkai-impact-3rd-kh", name: "Honkai Impact 3rd (KH)", currencyName: "Crystals / B-Chips", uidLabel: "Player ID", description: "Top up Honkai Impact 3rd in Cambodia", imageUrl: "https://cdn.sharustore.com/games/honkai-impact-3rd.jpg", sortOrder: 17 },
];

async function request(path: string): Promise<any> {
  const res = await fetch(`${BASE_URL}${path}`, { headers: { "X-API-Key": API_KEY, Accept: "application/json" } });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status} ${JSON.stringify(data)}`);
  return data;
}

function amountFromName(name: string): number {
  const match = name.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

async function main() {
  if (!API_KEY) throw new Error("FAZER_API_KEY is not set");

  for (const spec of games) {
    const data = await request(`/topups/offers?category_id=${encodeURIComponent(spec.category)}`);
    const offers = Array.isArray(data?.offers) ? data.offers : [];
    if (!offers.length) throw new Error(`${spec.category}: FazerCards returned no offers`);

    console.log(`\n=== ${spec.name} [${spec.category}] — ${offers.length} offers ===`);
    for (const offer of offers) {
      const cost = Number(offer.price_usd);
      if (!offer.offer_id || !offer.name || !Number.isFinite(cost) || cost <= 0) continue;
      const price = r2(cost * MARKUP);
      console.log(`${APPLY ? "APPLY" : "DRY"} ${String(offer.offer_id).padEnd(42)} $${price.toFixed(2)} (cost $${cost.toFixed(4)})`);
      if (!APPLY) continue;

      const game = await prisma.game.upsert({
        where: { slug: spec.slug },
        update: {
          name: spec.name, description: spec.description, imageUrl: spec.imageUrl,
          currencyName: spec.currencyName, uidLabel: spec.uidLabel, supplierSlug: spec.category,
          active: true, sortOrder: spec.sortOrder,
        },
        create: {
          slug: spec.slug, name: spec.name, description: spec.description, imageUrl: spec.imageUrl,
          currencyName: spec.currencyName, uidLabel: spec.uidLabel, supplierSlug: spec.category,
          active: true, sortOrder: spec.sortOrder, featured: false,
        },
      });

      const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId: String(offer.offer_id) }, select: { id: true } });
      const productData = { name: String(offer.name), amount: amountFromName(String(offer.name)), priceUsd: price, supplierOfferId: String(offer.offer_id), active: true };
      if (existing) {
        await prisma.product.update({ where: { id: existing.id }, data: productData });
      } else {
        await prisma.product.create({ data: { ...productData, gameId: game.id } });
      }
    }
  }

  console.log(`\n${APPLY ? "APPLIED" : "DRY RUN ONLY"}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
