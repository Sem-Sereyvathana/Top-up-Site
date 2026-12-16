import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "honkai_impact_3rd_kh";
const SLUG = "honkai-impact-3rd-kh";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/a8447840-5c56-4fba-9f2c-69e185da1c7d.webp";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["65_b_chips", "65 B-Chips", 65, 0.9700],
  ["65_crystals", "65 Crystals", 65, 0.9700],
  ["330_b_chips", "330 B-Chips", 330, 4.9100],
  ["330_crystals", "330 Crystals", 330, 4.9100],
  ["monthly_card", "Monthly-Card", 0, 4.9100],
  ["660_crystals", "660 Crystals", 660, 9.8300],
  ["990_b_chips", "990 B-Chips", 990, 15.2000],
  ["1320_b_chips", "1320 B-Chips", 1320, 19.6700],
  ["1320_crystals", "1320 Crystals", 1320, 19.6700],
  ["1980_b_chips", "1980 B-Chips", 1980, 29.5200],
  ["3300_b_chips", "3300 B-Chips", 3300, 49.2000],
  ["3300_crystals", "3300 Crystals", 3300, 49.2000],
  ["6600_b_chips", "6600 B-Chips", 6600, 98.4100],
  ["6600_crystals", "6600 Crystals", 6600, 98.4100],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Honkai Impact 3rd (KH)`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: { name: "Honkai Impact 3rd (KH)", description: "Top up Honkai Impact 3rd B-Chips and Crystals for Cambodia. Enter your Player ID before ordering.", imageUrl: IMAGE, currencyName: "B-Chips / Crystals", uidLabel: "Player ID", supplierSlug: CATEGORY, active: true },
    create: { slug: SLUG, name: "Honkai Impact 3rd (KH)", publisher: "HoYoverse", description: "Top up Honkai Impact 3rd B-Chips and Crystals for Cambodia. Enter your Player ID before ordering.", imageUrl: IMAGE, currencyName: "B-Chips / Crystals", uidLabel: "Player ID", uidExample: "Enter your Player ID", supplierSlug: CATEGORY, active: true, featured: false, sortOrder: 121, deliveryMode: "DIRECT" },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [supplierOfferId, name, amount, cost] = PRODUCTS[i];
    const data = { name, amount, bonus: 0, priceUsd: r2(cost * MARKUP), costUsd: cost, imageUrl: IMAGE, supplierOfferId, active: true, sortOrder: i };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  const hidden = await hideDominatedProducts(game.id);
  console.log(`Applied ${PRODUCTS.length} packages; hid ${hidden} dominated package(s).`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
