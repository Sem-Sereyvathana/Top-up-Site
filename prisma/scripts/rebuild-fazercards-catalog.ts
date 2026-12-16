import { PrismaClient } from "@prisma/client";
import { readOffers, isFazerConfigured } from "../../lib/fazercards";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const UNDERCUT = 0.03;
const FLOOR_MARKUP = 1.15;
const CLOUDINARY_FOLDER = process.env.CLOUDINARY_FOLDER || "topupwebsite";
const r2 = (n: number) => Math.round(n * 100) / 100;

type KiraRow = [number, number];

const KIRA: Record<string, KiraRow[]> = {
  mobile_legends_global: [
    [14, .29], [55, .85], [86, 1.29], [110, 1.59], [165, 2.45], [172, 2.55], [257, 3.67], [275, 3.65], [312, 4.25], [343, 4.89], [361, 5.15], [429, 6.15], [514, 7.19], [565, 7.45], [636, 8.75], [706, 9.35], [878, 12.19], [963, 13.19], [1049, 14.29], [1135, 14.89], [1220, 16.99], [1412, 19.45], [1584, 20.69], [1755, 23], [2195, 27.49], [2538, 32.49], [2901, 39], [3688, 45.99], [4394, 59.5], [5532, 69.5], [6238, 83.5], [7727, 104.49], [9288, 115], [11483, 145],
  ],
  magic_chess_gogo_global: [
    [86, 1.18], [172, 2.49], [257, 3.65], [344, 4.89], [706, 9.65], [1346, 18.89], [1825, 24.7], [2195, 30.5], [3688, 49.89], [5532, 72.58], [9288, 121],
  ],
  magic_chess_gogo_ru: [
    [55, .85], [165, 2.45], [275, 3.65], [565, 7.45], [1060, 14.29], [1765, 23], [2975, 39], [6000, 83.5],
  ],
};

const CATALOGS = [
  { category: "mobile_legends_global", slug: "mobile-legends-global", name: "Mobile Legends: Global", currencyName: "Diamonds", uidLabel: "User ID (Zone ID)", description: "Top up Mobile Legends Diamonds", sortOrder: 1, aliases: ["mobile", "legend", "ml"], imageUrl: null },
  { category: "magic_chess_gogo_global", slug: "magic-chess-go-go-global", name: "Magic Chess Go Go: Global", currencyName: "Diamonds", uidLabel: "User ID", description: "Top up Magic Chess Go Go Diamonds", sortOrder: 2, aliases: ["magic", "chess", "gogo"], imageUrl: null },
  { category: "magic_chess_gogo_ru", slug: "magic-chess-go-go-ru", name: "Magic Chess Go Go: RU", currencyName: "Diamonds", uidLabel: "User ID", description: "Top up Magic Chess Go Go RU Diamonds", sortOrder: 3, aliases: ["magic", "chess", "gogo", "ru"], imageUrl: null },
] as const;

function amountFromOffer(id: string, name: string): number {
  const offer = `${id} ${name}`;
  const m = offer.match(/(\d+)(?:_(\d+))?_diamonds?/i) || name.match(/([\d,]+)(?:\s*\+\s*([\d,]+))?\s+diamonds?/i);
  if (!m) return 0;
  return Number(String(m[1]).replace(/,/g, "")) + Number(String(m[2] || "0").replace(/,/g, ""));
}

function kiraPrice(rows: KiraRow[], amount: number): number | null {
  if (!rows.length || amount <= 0) return null;
  const exact = rows.find(([n]) => n === amount);
  if (exact) return exact[1];
  const nearest = [...rows].sort((a, b) => Math.abs(a[0] - amount) - Math.abs(b[0] - amount)).slice(0, 3);
  return r2(amount * nearest.reduce((sum, [n, p]) => sum + p / n, 0) / nearest.length);
}

async function cloudinaryAssets() {
  const cloudinary = (await import("cloudinary")).v2;
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
  const assets: Array<{ public_id: string; secure_url: string; width: number; height: number; tags?: string[] }> = [];
  let nextCursor: string | undefined;
  do {
    const page = await cloudinary.api.resources({ type: "upload", prefix: CLOUDINARY_FOLDER, max_results: 500, next_cursor: nextCursor });
    assets.push(...page.resources);
    nextCursor = page.next_cursor;
  } while (nextCursor);
  return assets;
}

function imageFor(assets: Array<{ public_id: string; secure_url: string; tags?: string[] }>, aliases: readonly string[]) {
  const hit = assets.find((a) => {
    const haystack = `${a.public_id} ${(a.tags || []).join(" ")}`.toLowerCase();
    return aliases.some((alias) => haystack.includes(alias));
  });
  return hit?.secure_url || null;
}

async function main() {
  if (!isFazerConfigured()) throw new Error("FAZER_API_KEY is not configured.");
  const assets = await cloudinaryAssets();
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: 3% below Kira reference, cost floor ${FLOOR_MARKUP}x, Cloudinary assets ${assets.length}`);

  for (const cfg of CATALOGS) {
    const offers = await readOffers(cfg.category, "topup");
    const imageUrl = null;
    console.log(`\n=== ${cfg.name} [${cfg.category}] — ${offers.size} FazerCards offers; image=manual ===`);
    const desired = new Set<string>();
    for (const [offerId, info] of offers) {
      const name = String((info as any).name || offerId).replace(/_/g, " ");
      const amount = amountFromOffer(offerId, name);
      if (!amount) continue;
      const cost = Number(info.cost);
      const kira = kiraPrice(KIRA[cfg.category], amount);
      const price = r2(Math.max(kira === null ? 0 : kira * (1 - UNDERCUT), cost * FLOOR_MARKUP));
      desired.add(offerId);
      console.log(`${APPLY ? "APPLY" : "DRY"} ${offerId} | ${name} | cost $${cost.toFixed(4)} | Kira ${kira === null ? "n/a" : `$${kira.toFixed(2)}`} | sell $${price.toFixed(2)} | image manual`);

      if (!APPLY) continue;
      const game = await prisma.game.upsert({ where: { slug: cfg.slug }, update: { name: cfg.name, description: cfg.description, imageUrl: "", currencyName: cfg.currencyName, uidLabel: cfg.uidLabel, supplierSlug: cfg.category, active: true, sortOrder: cfg.sortOrder }, create: { slug: cfg.slug, name: cfg.name, description: cfg.description, imageUrl: "", currencyName: cfg.currencyName, uidLabel: cfg.uidLabel, uidExample: "123456", supplierSlug: cfg.category, active: true, featured: false, sortOrder: cfg.sortOrder } });
      const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId: offerId }, select: { id: true } });
      const data = { name, amount, bonus: 0, priceUsd: price, imageUrl: null, supplierOfferId: offerId, active: true };
      if (existing) await prisma.product.update({ where: { id: existing.id }, data });
      else await prisma.product.create({ data: { ...data, gameId: game.id } });
    }
    if (APPLY) console.log(`Applied ${desired.size} offers for ${cfg.name}. Existing unrelated products were preserved.`);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
