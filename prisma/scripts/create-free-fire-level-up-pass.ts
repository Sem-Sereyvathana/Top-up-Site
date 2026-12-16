/**
 * Create the separate Free Fire Level Up Pass storefront card.
 *
 * Dry run by default. Add --apply only after reviewing the report.
 * This moves/copies only Level Up offers from the existing Free Fire card;
 * Weekly Pass and diamond products remain on the original card.
 *
 * Run:
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/scripts/create-free-fire-level-up-pass.ts
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs prisma/scripts/create-free-fire-level-up-pass.ts --apply
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const TARGET_SLUG = "free-fire-level-up-pass";
const SOURCE_SLUGS = ["free-fire-my-sg", "free-fire-kh"];
const LEVEL_UP_RE = /^level[ _-]?up\s+package\s*[-·:]?\s*level\s*\d+$/i;

async function main() {
  const source = await prisma.game.findFirst({
    where: { slug: { in: SOURCE_SLUGS } },
    include: { products: { orderBy: [{ sortOrder: "asc" }, { priceUsd: "asc" }] } },
    orderBy: { slug: "asc" },
  });
  if (!source) throw new Error(`Could not find an existing Free Fire source game (${SOURCE_SLUGS.join(", ")}).`);

  const levelUpProducts = source.products.filter((product) =>
    LEVEL_UP_RE.test(`${product.name} ${product.supplierOfferId || ""}`),
  );
  if (levelUpProducts.length === 0) {
    throw new Error(`No Level Up products found on ${source.slug}.`);
  }

  console.log(`${APPLY ? "APPLY" : "DRY RUN"}: ${source.name} -> Free Fire Level Up Pass`);
  console.log(`Found ${levelUpProducts.length} Level Up product(s):`);
  for (const product of levelUpProducts) {
    console.log(`  ${product.name} | ${product.supplierOfferId || "no supplier offer"} | $${product.priceUsd.toFixed(2)}`);
  }
  if (!APPLY) {
    console.log("Dry run only. Re-run with --apply to create the card and products.");
    return;
  }

  const target = await prisma.game.upsert({
    where: { slug: TARGET_SLUG },
    update: {
      name: "Free Fire Level Up Pass",
      publisher: source.publisher,
      description: "Free Fire Level Up Pass packages. These packages grant level rewards and do not provide Diamonds.",
      imageUrl: source.imageUrl,
      bannerUrl: source.bannerUrl,
      currencyName: "Pass",
      uidLabel: source.uidLabel,
      uidExample: source.uidExample,
      active: true,
      supplierSlug: source.supplierSlug,
      deliveryMode: source.deliveryMode,
    },
    create: {
      slug: TARGET_SLUG,
      name: "Free Fire Level Up Pass",
      publisher: source.publisher,
      description: "Free Fire Level Up Pass packages. These packages grant level rewards and do not provide Diamonds.",
      imageUrl: source.imageUrl,
      bannerUrl: source.bannerUrl,
      currencyName: "Pass",
      uidLabel: source.uidLabel,
      uidExample: source.uidExample,
      featured: false,
      active: true,
      sortOrder: source.sortOrder + 1,
      supplierSlug: source.supplierSlug,
      deliveryMode: source.deliveryMode,
    },
  });

  for (const sourceProduct of levelUpProducts) {
    const existing = await prisma.product.findFirst({
      where: { gameId: target.id, supplierOfferId: sourceProduct.supplierOfferId },
      select: { id: true },
    });
    const data = {
      name: sourceProduct.name,
      amount: 0,
      bonus: 0,
      priceUsd: sourceProduct.priceUsd,
      priceKhr: sourceProduct.priceKhr,
      resellerPriceUsd: sourceProduct.resellerPriceUsd,
      costUsd: sourceProduct.costUsd,
      badge: "Pass",
      imageUrl: sourceProduct.imageUrl,
      active: true,
      stock: sourceProduct.stock,
      supplierOfferId: sourceProduct.supplierOfferId,
      sortOrder: sourceProduct.sortOrder,
    };
    if (existing) await prisma.product.update({ where: { id: existing.id }, data });
    else await prisma.product.create({ data: { ...data, gameId: target.id } });

    // Keep historical orders attached to their original product. New buyers
    // use the new card, while the old duplicate is hidden from the storefront.
    await prisma.product.update({
      where: { id: sourceProduct.id },
      data: { active: false },
    });
  }

  console.log(`Applied ${levelUpProducts.length} Level Up product(s) to ${TARGET_SLUG}.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
