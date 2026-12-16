/**
 * Build verified regional Mobile Legends and Free Fire catalogs from FazerCards.
 *
 * Safety rules:
 * - DRY RUN unless --apply is supplied.
 * - Regional supplier categories are discovered from FazerCards' own
 *   /topups/validate-id response. No category id is guessed or hard-coded.
 * - A missing or ambiguous category aborts before any database write.
 * - Existing game policies are not edited.
 * - Existing package images are reused by exact offer id first, then by the
 *   nearest same-currency package with an image.
 *
 * Pricing:
 * - Exact denomination in the existing Kira reference table: Kira's price.
 * - No exact Kira denomination: average of the nearest comparable Kira unit
 *   prices, multiplied by the FazerCards denomination.
 * - Every price is floored at FazerCards cost * FLOOR_MARKUP.
 *
 * Run a report first:
 *   node --env-file=.env node_modules/tsx/dist/cli.mjs \
 *     prisma/scripts/sync-regional-fazercards-catalog.ts
 * Apply only after reviewing the report:
 *   ... sync-regional-fazercards-catalog.ts --apply
 */
import { PrismaClient } from "@prisma/client";
import { readOffers, isFazerConfigured } from "../../lib/fazercards";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const FLOOR_MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;

// This is the existing Kira reference data in the repository. It is not
// presented as live data; refresh it before applying if Kira's prices changed.
const KIRA: Record<string, [number, number][]> = {
  ml: [
    [14, 0.29], [55, 0.85], [86, 1.29], [110, 1.59], [165, 2.45], [172, 2.55],
    [257, 3.67], [275, 3.65], [312, 4.25], [343, 4.89], [361, 5.15], [429, 6.15],
    [514, 7.19], [565, 7.45], [636, 8.75], [706, 9.35], [878, 12.19], [963, 13.19],
    [1049, 14.29], [1135, 14.89], [1220, 16.99], [1412, 19.45], [1584, 20.69],
    [1755, 23.0], [2195, 27.49], [2538, 32.49], [2901, 39.0], [3688, 45.99],
    [4394, 59.5], [5532, 69.5], [6238, 83.5], [7727, 104.49], [9288, 115.0], [11483, 145.0],
  ],
  ff: [
    [25, 0.30], [100, 0.88], [310, 2.85], [520, 4.65], [1060, 8.80],
    [2180, 17.77], [5600, 43.98], [11500, 90.60],
  ],
};

type Target = {
  key: "ml" | "ff";
  sourceSlug: string;
  slug: string;
  name: string;
  region: string;
  aliases: string[];
};

const TARGETS: Target[] = [
  { key: "ml", sourceSlug: "mobile-legends-kh", slug: "mobile-legends-indonesia", name: "Mobile Legends: Indonesia", region: "Indonesia", aliases: ["mobile legends", "mlbb", "indonesia", "id"] },
  { key: "ml", sourceSlug: "mobile-legends-kh", slug: "mobile-legends-philippines", name: "Mobile Legends: Philippines", region: "Philippines", aliases: ["mobile legends", "mlbb", "philippines", "philippine", "ph"] },
  { key: "ml", sourceSlug: "mobile-legends-kh", slug: "mobile-legends-my-sg", name: "Mobile Legends: MY/SG", region: "MY/SG", aliases: ["mobile legends", "mlbb", "malaysia", "singapore", "my", "sg", "my sg"] },
  { key: "ff", sourceSlug: "free-fire-kh", slug: "free-fire-indonesia", name: "Free Fire: Indonesia", region: "Indonesia", aliases: ["free fire", "indonesia", "id"] },
  { key: "ff", sourceSlug: "free-fire-kh", slug: "free-fire-philippines", name: "Free Fire: Philippines", region: "Philippines", aliases: ["free fire", "philippines", "philippine", "ph"] },
  { key: "ff", sourceSlug: "free-fire-kh", slug: "free-fire-vietnam", name: "Free Fire: Vietnam", region: "Vietnam", aliases: ["free fire", "vietnam", "vn"] },
];

const DIAMOND_RE = /^(\d+)(?:_(\d+))?_diamonds?$/i;
const PASS_RE = /pass|membership|elite|weekly|monthly|level_up|battle|recharge|lite/i;
function normalize(s: string): string { return s.toLowerCase().replace(/[_\-/]+/g, " ").replace(/\s+/g, " ").trim(); }
function parseAmount(id: string): number | null {
  const m = DIAMOND_RE.exec(id.trim());
  return m ? Number(m[1]) + Number(m[2] || 0) : null;
}
function nearestKiraPrice(table: [number, number][], amount: number): { price: number; exact: boolean } {
  const exact = table.find(([n]) => n === amount);
  if (exact) return { price: exact[1], exact: true };
  const byDistance = [...table].sort((a, b) => Math.abs(a[0] - amount) - Math.abs(b[0] - amount)).slice(0, 3);
  const avgUnit = byDistance.reduce((sum, [n, p]) => sum + p / n, 0) / byDistance.length;
  return { price: r2(amount * avgUnit), exact: false };
}

async function discoverCategory(target: Target): Promise<string> {
  const base = (process.env.FAZER_BASE_URL || "https://api.fzr.cards/api/v2").replace(/\/+$/, "");
  const response = await fetch(`${base}/topups/validate-id`, {
    headers: { "X-API-Key": (process.env.FAZER_API_KEY || "").trim(), Accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`FazerCards category discovery failed for ${target.name}: HTTP ${response.status}`);
  const data: any = await response.json();
  const items = Array.isArray(data?.items) ? data.items : [];
  const wanted = target.aliases.map(normalize);
  const candidates = items.filter((item: any) => {
    const text = normalize(`${item.category_id || ""} ${item.name || ""}`);
    return wanted.every((part) => text.includes(part));
  });
  const ids = Array.from(new Set<string>(candidates.map((item: any) => String(item.category_id || "").trim()).filter((id: string) => Boolean(id))));
  if (ids.length !== 1) {
    throw new Error(`${target.name}: expected exactly one FazerCards category, found ${ids.length}${ids.length ? ` (${ids.join(", ")})` : ""}`);
  }
  // Confirm the discovered category has readable offers before any DB work.
  await readOffers(ids[0], "topup");
  return ids[0];
}

function nearestImage(products: Array<{ amount: number; bonus: number; imageUrl: string | null; supplierOfferId: string | null }>, amount: number, offerId: string): string | null {
  const exact = products.find((p) => p.supplierOfferId === offerId && p.imageUrl);
  if (exact?.imageUrl) return exact.imageUrl;
  const withImage = products.filter((p) => !!p.imageUrl);
  withImage.sort((a, b) => Math.abs((a.amount + a.bonus) - amount) - Math.abs((b.amount + b.bonus) - amount));
  return withImage[0]?.imageUrl || null;
}

async function main() {
  if (!isFazerConfigured()) throw new Error("FAZER_API_KEY is not configured.");
  const plans: Array<{ target: Target; category: string; source: any; sourceProducts: any[]; offers: Map<string, { cost: number; stock: number | null }> }> = [];

  // Discover and validate every category before planning any writes.
  for (const target of TARGETS) {
    const [source, category] = await Promise.all([
      prisma.game.findUnique({ where: { slug: target.sourceSlug }, include: { products: { orderBy: { amount: "asc" } } } }),
      discoverCategory(target),
    ]);
    if (!source) throw new Error(`Source game missing: ${target.sourceSlug}`);
    const offers = await readOffers(category, "topup");
    plans.push({ target, category, source, sourceProducts: source.products, offers });
    console.log(`Verified ${target.name}: ${category} (${offers.size} offers)`);
  }

  for (const plan of plans) {
    const existingGame = await prisma.game.findUnique({ where: { slug: plan.target.slug }, include: { products: true } });
    const kira = KIRA[plan.target.key];
    const desired = [...plan.offers.entries()]
      .map(([offerId, info]) => ({ offerId, info, amount: parseAmount(offerId) }))
      .filter((x) => x.amount !== null && !PASS_RE.test(x.offerId)) as Array<{ offerId: string; info: { cost: number; stock: number | null }; amount: number }>;

    console.log(`\n${plan.target.name} — ${desired.length} pure diamond packages`);
    for (const item of desired) {
      const kp = nearestKiraPrice(kira, item.amount);
      const price = r2(Math.max(kp.price, item.info.cost * FLOOR_MARKUP));
      const image = nearestImage(existingGame?.products || plan.sourceProducts, item.amount, item.offerId);
      const old = existingGame?.products.find((p) => p.supplierOfferId === item.offerId);
      console.log(`${APPLY ? "APPLY" : "DRY"} ${old ? "update" : "create"} ${item.offerId} $${price} [${kp.exact ? "kira-exact" : "kira-average"}, image=${image ? "reused" : "none"}]`);
      if (APPLY) {
        const game = existingGame || await prisma.game.create({ data: {
          slug: plan.target.slug, name: plan.target.name, publisher: plan.source.publisher,
          description: plan.source.description, imageUrl: plan.source.imageUrl, bannerUrl: plan.source.bannerUrl,
          currencyName: plan.source.currencyName, uidLabel: plan.source.uidLabel, uidExample: plan.source.uidExample,
          featured: false, active: true, sortOrder: plan.source.sortOrder + 10, deliveryMode: plan.source.deliveryMode,
          supplierSlug: plan.category,
        } });
        if (old) await prisma.product.update({ where: { id: old.id }, data: { name: `${item.amount.toLocaleString("en-US")} Diamonds`, amount: item.amount, bonus: 0, priceUsd: price, imageUrl: image, active: true } });
        else await prisma.product.create({ data: { gameId: game.id, name: `${item.amount.toLocaleString("en-US")} Diamonds`, amount: item.amount, bonus: 0, priceUsd: price, imageUrl: image, supplierOfferId: item.offerId, active: true } });
      }
    }
  }
  console.log(`\n${APPLY ? "Applied." : "Dry run only. Re-run with --apply after reviewing."}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
