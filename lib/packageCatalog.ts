import { prisma } from "@/lib/prisma";

// Products with distinct benefits are not interchangeable with plain currency.
const SPECIAL = /first[_ -]?top|first[_ -]?recharge|pass|membership|level|deal|pack|bundle|chest|season|elite|prime|weekly|monthly|bp\s*card|special|materials|emblem|purchase|battle|lucky|scratch|golden|coda|operations|warfare|premium/i;

export function packageUnits(product: { amount: number; bonus: number }) {
  return Math.max(0, product.amount) + Math.max(0, product.bonus);
}

export function packageFamily(product: { name: string; supplierOfferId?: string | null }): string | null {
  const text = `${product.name} ${product.supplierOfferId || ""}`.toLowerCase();
  if (/diamonds?/.test(text)) return "diamonds";
  if (/\buc\b|_uc\b/.test(text)) return "uc";
  if (/wow[_ ]coins?/.test(text)) return "wow-coins";
  if (/delta[_ ]coins?/.test(text)) return "delta-coins";
  if (/\bbc\b|blood[_ ]coins?/.test(text)) return "blood-coins";
  if (/cash/.test(text)) return "cash";
  if (/coins?/.test(text)) return "coins";
  if (/oneiric/.test(text)) return "oneiric";
  return null;
}

function comparable(product: { name: string; amount: number; bonus: number; supplierOfferId?: string | null }) {
  return packageUnits(product) > 0 && !SPECIAL.test(`${product.name} ${product.supplierOfferId || ""}`) && !product.supplierOfferId?.includes(":") && packageFamily(product) !== null;
}

/** Hide strictly dominated active products for one game; never delete history. */
export async function hideDominatedProducts(gameId: string): Promise<number> {
  // Event/catalog games such as Full "Ticket" are intentionally curated:
  // admins choose the exact source package, quantity, and selling price. A
  // larger package being cheaper must not silently deactivate that listing.
  const game = await prisma.game.findUnique({ where: { id: gameId }, select: { slug: true } });
  if (game?.slug === "full-ticket") return 0;

  const products = await prisma.product.findMany({
    where: { gameId, active: true },
    select: { id: true, name: true, amount: true, bonus: true, priceUsd: true, supplierOfferId: true, _count: { select: { orders: true, orderItems: true } } },
  });
  const candidates = products.filter(comparable);
  const dominated = candidates.filter((p) => candidates.some((q) =>
    q.id !== p.id && packageFamily(q) === packageFamily(p) &&
    packageUnits(q) >= packageUnits(p) && q.priceUsd <= p.priceUsd &&
    (packageUnits(q) > packageUnits(p) || q.priceUsd < p.priceUsd)
  ));
  let hidden = 0;
  for (const p of dominated) {
    if (p._count.orders || p._count.orderItems) continue;
    await prisma.product.update({ where: { id: p.id }, data: { active: false } });
    hidden++;
  }
  return hidden;
}
