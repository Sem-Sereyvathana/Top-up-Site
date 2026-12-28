// STEP 1 (read-only): match the site's active top-up games against Bay2Game's
// catalog. No DB writes. Shows: which games map to a game_code, price deltas
// per product, and what's missing on either side.
//
// Usage: npx tsx --env-file=.env prisma/scripts/b2g-match-report.ts
import { PrismaClient } from "@prisma/client";
import { b2gCategories, b2gProducts, isBay2GameConfigured } from "../../lib/bay2game";

const prisma = new PrismaClient();

// Games that stay on FazerCards (gift cards / Telegram) — excluded from the match.
const FAZER_ONLY = new Set(["telegram-premium", "telegram-stars", "minecraft-giftcard", "robux-giftcard"]);

// Name tokens used to fuzzy-match a site game to a Bay2Game category name.
function tokens(name: string): string[] {
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((t) => t.length > 2);
}

// Strong aliases: site game slug -> known Bay2Game game_code. Hand-curated so
// regional variants match their correct regional code instead of a loose
// token collision. Anything not listed here must match by exact full name.
const SLUG_ALIASES: Record<string, string> = {
  "mobile-legends-kh": "mobilelegends_kh",
  "mobile-legends-indonesia": "mlbb_global",
  "mobile-legends-philippines": "mlbb_ph",
  "free-fire-kh": "freefire_kh",
  "free-fire-indonesia": "freefire_id",
  "free-fire-philippines": "freefire_sgmy",
  "free-fire-vietnam": "freefire_vn",
  "pubg-mobile": "pubgm",
  "pubg-mobile-auto": "pubgm",
  "8-ball-pool": "8_ball_pool",
  "blood-strike": "bloodstrike",
  "delta-force": "deltaforce",
  "growtopia": "growtopia",
  "honor-of-kings": "hok",
  "magic-chess-go-go-kh": "magic_chess_gogo",
  "sausage-man": "sausage_man",
  "stumble-guys": "Stumble_Guys",
  "zepeto": "zepeto",
  "valorant-kh": "valorant_kh",
  "league-of-legends-kh": "league_of_legends_kh",
  "wild-rift-kh": "wild_rift_kh",
  "genshin-impact-global": "genshin",
  "call-of-duty-mobile-in": "codm_sgmy",
};

async function main() {
  if (!isBay2GameConfigured()) {
    console.error("BAY2GAME_API_KEY not set in .env — add it first (never paste it in chat).");
    process.exit(1);
  }
  const [profile, categories, games] = await Promise.all([
    (await import("../../lib/bay2game")).b2gProfile(),
    b2gCategories(),
    prisma.game.findMany({
      where: { active: true },
      select: { slug: true, name: true, supplierSlug: true, _count: { select: { products: { where: { active: true } } } } },
      orderBy: { name: "asc" },
    }),
  ]);

  console.log(`Bay2Game balance: $${profile?.balance ?? "?"} | their categories: ${categories.length} | our active games: ${games.length}\n`);

  const topupGames = games.filter((g) => !FAZER_ONLY.has(g.slug));
  const rows: { game: string; slug: string; products: number; match: string; code: string; note: string }[] = [];

  for (const g of topupGames) {
    // Curated alias wins when the code actually exists on Bay2Game.
    const aliasCode = SLUG_ALIASES[g.slug];
    const aliasCat = aliasCode ? categories.find((c) => c.game_code === aliasCode) : undefined;
    if (aliasCat) {
      rows.push({ game: g.name, slug: g.slug, products: g._count.products, match: "alias", code: aliasCat.game_code, note: `${aliasCat.name} (fields: ${(aliasCat.game_fields || []).join("+")})` });
      continue;
    }
    // Otherwise require an EXACT full-name match (case-insensitive) — no loose
    // token scoring: wrong guesses cost real money.
    const t = tokens(g.name).join(" ");
    const exact = categories.find((c) => tokens(c.name).join(" ") === t);
    if (exact) {
      rows.push({ game: g.name, slug: g.slug, products: g._count.products, match: "exact", code: exact.game_code, note: `${exact.name} (fields: ${(exact.game_fields || []).join("+")})` });
    } else {
      rows.push({ game: g.name, slug: g.slug, products: g._count.products, match: "—", code: "", note: "NO MATCH — needs manual review" });
    }
  }

  for (const r of rows) {
    console.log(`${r.match === "—" ? "✗" : "✓"} ${r.game.padEnd(30)} ${r.products + " prods"}  ->  ${r.code || "-"}  ${r.note}`);
  }

  console.log("\n(next: price comparison per product — run b2g-price-report.ts after you approve these matches)");
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => prisma.$disconnect());
