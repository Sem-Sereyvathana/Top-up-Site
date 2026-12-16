import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
// Supplier category is the Global one; the storefront only ever sends
// server=asia (forced in components/TopUpForm.tsx and app/api/orders/route.ts).
const CATEGORY = "genshin_impact_global";
const SLUG = "genshin-impact-global";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/0f71c0f6-2108-4e5c-913e-bf9cec15f29d.jpg";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["60_genesis_crystals", "60 Genesis Crystals", 60, 0, 0.9898],
  ["300_30_genesis_crystals", "300 + 30 Genesis Crystals", 300, 30, 4.9389],
  ["980_110_genesis_crystals", "980 + 110 Genesis Crystals", 980, 110, 14.7965],
  ["1980_260_genesis_crystals", "1980 + 260 Genesis Crystals", 1980, 260, 29.5930],
  ["3280_600_genesis_crystals", "3280 + 600 Genesis Crystals", 3280, 600, 49.3183],
  ["6480_1600_genesis_crystals", "6480 + 1600 Genesis Crystals", 6480, 1600, 98.6366],
  ["blessing_of_the_welkin_moon", "Blessing of the Welkin Moon", 0, 0, 4.9389],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Genshin Impact (Asia)`);
  for (const [id, , , , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: { name: "Genshin Impact (Asia)", description: "Top up Genesis Crystals for the Genshin Impact Asia server.", imageUrl: IMAGE, currencyName: "Genesis Crystals", uidLabel: "UID", supplierSlug: CATEGORY, active: true },
    create: { slug: SLUG, name: "Genshin Impact (Asia)", publisher: "HoYoverse", description: "Top up Genesis Crystals for the Genshin Impact Asia server.", imageUrl: IMAGE, currencyName: "Genesis Crystals", uidLabel: "UID", uidExample: "Enter your 9-digit UID", supplierSlug: CATEGORY, active: true, featured: false, sortOrder: 119, deliveryMode: "DIRECT" },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [supplierOfferId, name, amount, bonus, cost] = PRODUCTS[i];
    const data = { name, amount, bonus, priceUsd: r2(cost * MARKUP), costUsd: cost, imageUrl: IMAGE, supplierOfferId, active: true, sortOrder: i };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  const hidden = await hideDominatedProducts(game.id);
  console.log(`Applied ${PRODUCTS.length} packages; hid ${hidden} dominated package(s).`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
