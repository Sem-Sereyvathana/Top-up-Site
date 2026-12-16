import { PrismaClient } from "@prisma/client";
import { hideDominatedProducts } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const CATEGORY = "growtopia";
const SLUG = "growtopia";
const IMAGE = "https://reseller.fazercards.com/api/v2/media/game-key-covers/8abc7de5-0305-40aa-a082-47291ff791bb.jpg";
const MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;
const PRODUCTS = [
  ["1_year_subscription_token", "1 - Year Subscription Token", 0, 37.6690],
  ["bandages_value_pack", "Bandages Value Pack", 0, 2.3360],
  ["chest_o_gems", "Chest O' Gems", 0, 1.5300],
  ["dungeon_pass", "Dungeon Pass", 0, 3.9170],
  ["gem_abundance", "Gem Abundance", 0, 37.6690],
  ["gem_bounty", "Gem Bounty", 0, 23.7860],
  ["gem_fountain", "Gem Fountain", 0, 3.9580],
  ["it_s_rainin_gems", "It's Rainin' Gems", 0, 8.0580],
  ["road_to_glory", "Road to Glory", 0, 19.4920],
  ["royal_grow_pass", "Royal Grow Pass", 0, 7.5790],
  ["scrolls_value_pack", "Scrolls Value Pack", 0, 2.3360],
] as const;

async function main() {
  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: Growtopia`);
  for (const [id, name, , cost] of PRODUCTS) console.log(`${id}: cost $${cost.toFixed(4)} -> sell $${r2(cost * MARKUP).toFixed(2)}`);
  if (!APPLY) { console.log("Dry run only. Re-run with --apply to write the catalog."); return; }

  const game = await prisma.game.upsert({
    where: { slug: SLUG },
    update: { name: "Growtopia", description: "Top up Growtopia packs. Enter your GrowID before ordering.", imageUrl: IMAGE, currencyName: "Gems / Packs", uidLabel: "GrowID", supplierSlug: CATEGORY, active: true },
    create: { slug: SLUG, name: "Growtopia", description: "Top up Growtopia packs. Enter your GrowID before ordering.", imageUrl: IMAGE, currencyName: "Gems / Packs", uidLabel: "GrowID", uidExample: "Enter your GrowID", supplierSlug: CATEGORY, active: true, featured: false, sortOrder: 120, deliveryMode: "DIRECT" },
  });

  for (let i = 0; i < PRODUCTS.length; i++) {
    const [supplierOfferId, name, amount, cost] = PRODUCTS[i];
    const data = { name, amount, bonus: 0, priceUsd: r2(cost * MARKUP), costUsd: cost, imageUrl: IMAGE, supplierOfferId, active: true, sortOrder: i };
    const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: game.id } });
  }
  const hidden = await hideDominatedProducts(game.id);
  console.log(`Applied ${PRODUCTS.length} Growtopia packages; hid ${hidden} dominated package(s).`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
