import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");

// Only compare ordinary currency/diamond/coin denominations. Special offers
// have different benefits and must not be treated as dominated by a plain pack.
const SPECIAL = /first[_ -]?top|first[_ -]?recharge|pass|membership|level|deal|pack|bundle|chest|season|elite|prime|weekly|monthly|bp\s*card|special|materials|emblem|purchase|battle|lucky|scratch|golden|coda|operations|warfare|premium/i;
const r2 = (n: number) => Math.round(n * 100) / 100;

function units(p: { amount: number; bonus: number }): number {
  return Math.max(0, p.amount) + Math.max(0, p.bonus);
}

function family(p: { name: string; supplierOfferId: string | null }): string | null {
  const text = `${p.name} ${p.supplierOfferId || ""}`.toLowerCase();
  if (/diamonds?/.test(text)) return "diamonds";
  if (/\buc\b/.test(text) || /_uc\b/.test(text)) return "uc";
  if (/wow[_ ]coins?/.test(text)) return "wow-coins";
  if (/delta[_ ]coins?/.test(text)) return "delta-coins";
  if (/\bbc\b|blood[_ ]coins?/.test(text)) return "blood-coins";
  if (/cash/.test(text)) return "cash";
  if (/coins?/.test(text)) return "coins";
  if (/oneiric/.test(text)) return "oneiric";
  return null;
}

async function main() {
  const games = await prisma.game.findMany({
    where: { supplierSlug: { not: null }, active: true },
    include: {
      products: {
        where: { active: true },
        select: { id: true, name: true, amount: true, bonus: true, priceUsd: true, supplierOfferId: true, _count: { select: { orders: true, orderItems: true } } },
        orderBy: [{ amount: "asc" }, { priceUsd: "asc" }],
      },
    },
    orderBy: { sortOrder: "asc" },
  });

  const candidates: Array<{ id: string; game: string; name: string; offer: string | null; units: number; price: number; refs: string[]; referenced: boolean }> = [];
  for (const game of games) {
    const comparable = game.products.filter((p) => {
      if (!p.supplierOfferId || units(p) <= 0) return false;
      if (SPECIAL.test(`${p.name} ${p.supplierOfferId}`)) return false;
      if (p.supplierOfferId.includes(":")) return false;
      return family(p) !== null;
    });
    const dominated = comparable.filter((p) => {
      const n = units(p);
      const f = family(p);
      return comparable.some((q) => {
        const qn = units(q);
        return q.id !== p.id && family(q) === f && qn >= n && q.priceUsd <= p.priceUsd && (qn > n || q.priceUsd < p.priceUsd);
      });
    });
    if (!dominated.length) continue;
    console.log(`\n=== ${game.name} [${game.supplierSlug}] ===`);
    for (const p of dominated) {
      const refs = comparable.filter((q) => q.id !== p.id && family(q) === family(p) && units(q) >= units(p) && q.priceUsd <= p.priceUsd && (units(q) > units(p) || q.priceUsd < p.priceUsd)).map((q) => `${q.name} (${units(q)} units, $${q.priceUsd.toFixed(2)})`);
      const referenced = p._count.orders > 0 || p._count.orderItems > 0;
      candidates.push({ id: p.id, game: game.name, name: p.name, offer: p.supplierOfferId, units: units(p), price: p.priceUsd, refs, referenced });
      console.log(`${APPLY ? (referenced ? "KEEP" : "HIDE") : "WOULD HIDE"} ${p.name} — ${units(p)} units, $${p.priceUsd.toFixed(2)}; dominated by ${refs.slice(0, 2).join("; ")}${referenced ? " [history: preserve]" : ""}`);
      if (APPLY && !referenced) await prisma.product.update({ where: { id: p.id }, data: { active: false } });
    }
  }
  const hide = candidates.filter((x) => !x.referenced).length;
  const preserve = candidates.filter((x) => x.referenced).length;
  console.log(`\n${APPLY ? "APPLIED" : "DRY RUN ONLY"}: ${candidates.length} dominated packages found; ${hide} would be hidden, ${preserve} referenced packages preserved.`);
  if (!APPLY) console.log("No database changes made. Review this report, then rerun with --apply if correct.");
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
