import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const TARGET = "free-fire-level-up-pass";
const NORMAL = "free-fire-my-sg";
const LEVEL_PACKAGE = /^level\s*up\s*package\s*[-·:]?\s*level\s*\d+$/i;

async function main() {
  const [target, normal] = await Promise.all([
    prisma.game.findUnique({ where: { slug: TARGET }, include: { products: true } }),
    prisma.game.findUnique({ where: { slug: NORMAL }, include: { products: true } }),
  ]);
  if (!target || !normal) throw new Error("Required Free Fire games are missing");

  const ordinary = target.products.filter((p) => !LEVEL_PACKAGE.test(p.name));
  const levelPackages = target.products.filter((p) => LEVEL_PACKAGE.test(p.name));
  const normalOfferIds = new Set(normal.products.map((p) => p.supplierOfferId).filter(Boolean));

  console.log(JSON.stringify({
    mode: APPLY ? "APPLY" : "DRY RUN",
    target: target.slug,
    normal: normal.slug,
    levelPackages: levelPackages.map((p) => ({ name: p.name, active: p.active, supplierOfferId: p.supplierOfferId })),
    ordinaryOnLevelPage: ordinary.map((p) => ({ name: p.name, active: p.active, supplierOfferId: p.supplierOfferId, alreadyOnNormalPage: !!p.supplierOfferId && normalOfferIds.has(p.supplierOfferId) })),
  }, null, 2));

  if (!APPLY) return;
  for (const product of ordinary) {
    if (product.active) {
      await prisma.product.update({ where: { id: product.id }, data: { active: false } });
      console.log(`DEACTIVATED from ${TARGET}: ${product.name}`);
    }
    if (product.supplierOfferId && !normalOfferIds.has(product.supplierOfferId)) {
      const duplicate = normal.products.find((p) => p.name.toLowerCase() === product.name.toLowerCase());
      if (duplicate) {
        if (!duplicate.active) await prisma.product.update({ where: { id: duplicate.id }, data: { active: true } });
        console.log(`REACTIVATED on ${NORMAL}: ${duplicate.name}`);
      } else {
        console.log(`NOT COPIED (no confirmed normal-page product): ${product.name}`);
      }
    }
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
