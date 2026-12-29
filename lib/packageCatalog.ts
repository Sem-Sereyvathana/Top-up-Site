import { prisma } from "@/lib/prisma";

// Products with distinct benefits are not interchangeable with plain currency.
const SPECIAL = /first[_ -]?top|first[_ -]?recharge|pass|membership|level|deal|pack|bundle|chest|season|elite|prime|weekly|monthly|bp\s*card|special|materials|emblem|purchase|battle|lucky|scratch|golden|coda|operations|warfare|premium/i;

export function packageUnits(product: { amount: number; bonus: number }) {
  return Math.max(0, product.amount) + Math.max(0, product.bonus);
}

// The currency "family" of a package is derived from its own name, not from a
// hardcoded currency list. The old regex whitelist (diamonds/uc/cash/coins/…)
// silently skipped games whose currency it didn't know — ZEMS, VP, Wild
// Cores, Genesis Crystals, Telegram Stars, Candies, Minecoins, B-Chips, CP…
// — so those games were never dominance-checked at all.
//
// Rule: strip every number, thousands separator, "+" combo ("300 + 30"), "x"
// multiplier ("Weekly x2" is SPECIAL anyway) and whitespace. What remains is
// the currency word(s): "125 ZEMS" → "zems", "325 UC" → "uc", "8000 + 3200
// CP" → "cp", "10,000 Robux" → "robux". Two packages are comparable only when
// their remaining text is IDENTICAL — this keeps different currencies inside
// one game (EA FC "Silver" vs "FC Points", 8 Ball Pool "Coins" vs "Cash"
// vs "Scratchers", PUBG "UC" vs "WOW Coins") safe from each other while
// making every known and future currency comparable against itself.
// The supplier offer id is deliberately NOT part of the family: it only ever
// added noise (different offer-id formats made identical currencies
// mismatch), and gift cards are excluded by the ":" check in comparable().
export function packageFamily(product: { name: string }): string | null {
  const stripped = product.name
    .toLowerCase()
    .replace(/\+|,|\bx\b|\d+\.?\d*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return stripped === "" ? null : stripped;
}

export function comparable(product: { name: string; amount: number; bonus: number; supplierOfferId?: string | null }) {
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
