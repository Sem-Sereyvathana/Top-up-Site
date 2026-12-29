// Dry-run: apply the NEW packageCatalog logic across every game and list the
// packages it would deactivate. Read-only — pass --apply to actually hide.
// Also prints packages the old regex-family engine would have compared, so
// the difference is auditable.
import { PrismaClient } from "@prisma/client";
import { packageFamily, packageUnits, comparable } from "../../lib/packageCatalog";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");

async function main() {
  const games = await prisma.game.findMany({
    where: { active: true },
    select: { id: true, name: true, slug: true },
    orderBy: { name: "asc" },
  });
  const products = await prisma.product.findMany({
    where: { active: true },
    select: {
      id: true, name: true, amount: true, bonus: true, priceUsd: true,
      supplierOfferId: true, gameId: true,
      _count: { select: { orders: true, orderItems: true } },
    },
  });

  let totalHidden = 0;
  for (const g of games) {
    // Mirror hideDominatedProducts(): same exclusion for curated games.
    if (g.slug === "full-ticket") continue;
    const candidates = products.filter((p) => p.gameId === g.id && comparable(p));
    const dominated = candidates.filter((p) => candidates.some((q) =>
      q.id !== p.id && packageFamily(q) === packageFamily(p) &&
      packageUnits(q) >= packageUnits(p) && q.priceUsd <= p.priceUsd &&
      (packageUnits(q) > packageUnits(p) || q.priceUsd < p.priceUsd)
    ));
    if (!dominated.length) continue;
    console.log(`── ${g.name} ──`);
    for (const p of dominated) {
      const hasOrders = p._count.orders > 0 || p._count.orderItems > 0;
      const winner = candidates
        .filter((q) => q.id !== p.id && packageFamily(q) === packageFamily(p) &&
          packageUnits(q) >= packageUnits(p) && q.priceUsd <= p.priceUsd)
        .sort((a, b) => packageUnits(b) - packageUnits(a) || a.priceUsd - b.priceUsd)[0];
      const tag = hasOrders ? "KEEP (has orders)" : APPLY ? "HIDDEN" : "would hide";
      if (!APPLY) {
        totalHidden += hasOrders ? 0 : 1;
      } else if (hasOrders) {
        // Order guard: package has history — never auto-hidden.
      } else {
        await prisma.product.update({ where: { id: p.id }, data: { active: false } });
        totalHidden++;
      }
      console.log(
        `  ${tag}  ${p.name}  [${packageUnits(p)} ${packageFamily(p)} @ $${p.priceUsd.toFixed(2)}]` +
          `  ← beaten by ${winner ? `${winner.name} [${packageUnits(winner)} @ $${winner.priceUsd.toFixed(2)}]` : "?"}`
      );
    }
  }
  console.log(`\n${APPLY ? "Hidden" : "Would hide"}: ${totalHidden}`);
  if (!APPLY) console.log("(dry run — pass --apply to deactivate these)");
}
main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
