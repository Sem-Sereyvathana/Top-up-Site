import { PrismaClient } from "@prisma/client";
import { readOffers } from "../../lib/fazercards";

// One-off inspection: does mobile_legends_global (the ML KH game's supplier
// category) expose first-top-up offers we haven't created products for?
const prisma = new PrismaClient();

async function main() {
  const g = await prisma.game.findUnique({
    where: { slug: "mobile-legends-global" },
    select: { slug: true, name: true, supplierSlug: true },
  });
  if (!g?.supplierSlug) {
    console.log("game not found or no supplier");
    return;
  }
  console.log(`game: ${g.name} (${g.slug}) -> supplier ${g.supplierSlug}`);

  const offers = await readOffers(g.supplierSlug, "topup");
  const first = [...offers.entries()].filter(([id]) => /first|recharge/i.test(id));
  console.log(`total offers: ${offers.size}, first-topup-like offers: ${first.length}`);
  for (const [id, o] of first) console.log(`  ${id} — cost $${o.cost} — stock ${o.stock}`);

  const linked = await prisma.product.findMany({
    where: { gameId: g.id },
    select: { name: true, active: true, supplierOfferId: true },
  });
  const used = new Set<string>();
  for (const pr of linked) {
    for (const part of (pr.supplierOfferId || "").split("+")) {
      const m = /^(?:\d+\s*x\s+)?([a-z0-9_]+)$/i.exec(part.trim());
      if (m) used.add(m[1]);
    }
  }
  const unused = [...offers.entries()].filter(([id]) => !used.has(id));
  console.log(`\nunused offers (in supplier catalog, no product row): ${unused.length}`);
  for (const [id, o] of unused) console.log(`  ${id} — cost $${o.cost} — stock ${o.stock}`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
