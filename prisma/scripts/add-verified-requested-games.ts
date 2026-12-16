import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const API = "https://api.fzr.cards/api/v2";
const MARKUP = 1.2;

const configs = [
  {
    slug: "blood-strike",
    name: "Blood Strike",
    supplierSlug: "blood_strike",
    currencyName: "Blood Coins",
    uidLabel: "Player ID",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/3/3f/Blood_Strike_logo.png",
  },
  {
    slug: "delta-force",
    name: "Delta Force",
    supplierSlug: "delta_force",
    currencyName: "Delta Coins",
    uidLabel: "Player ID",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/8/8e/Delta_Force_logo.png",
  },
  {
    slug: "genshin-impact-global",
    name: "Genshin Impact (Asia / Khmer)",
    supplierSlug: "genshin_impact_global",
    currencyName: "Genesis Crystals",
    uidLabel: "UID",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/0/09/Genshin_Impact_logo.svg",
  },
  {
    slug: "honor-of-kings",
    name: "Honor of Kings",
    supplierSlug: "honor_of_kings",
    currencyName: "Tokens",
    uidLabel: "Player ID",
    imageUrl: "https://upload.wikimedia.org/wikipedia/commons/7/7b/Honor_of_Kings_logo.svg",
  },
] as const;

function amountParts(name: string) {
  const nums = [...name.matchAll(/[\d,]+/g)].map((m) => Number(m[0].replace(/,/g, "")));
  return { amount: nums[0] || 0, bonus: nums[1] || 0 };
}

async function main() {
  const apiKey = (process.env.FAZER_API_KEY || "").trim();
  if (!apiKey) throw new Error("FAZER_API_KEY is not set");

  const maxSort = await prisma.game.aggregate({ _max: { sortOrder: true } });
  let sortOrder = (maxSort._max.sortOrder ?? 0) + 1;

  for (const cfg of configs) {
    const response = await fetch(`${API}/topups/offers?category_id=${cfg.supplierSlug}`, {
      headers: { "X-API-Key": apiKey, Accept: "application/json", "User-Agent": "sharustore-site" },
    });
    const payload = await response.json() as any;
    if (!response.ok || !Array.isArray(payload.offers)) {
      throw new Error(`${cfg.supplierSlug}: supplier returned ${response.status}`);
    }

    let game = await prisma.game.findUnique({ where: { slug: cfg.slug } });
    if (!game) {
      game = await prisma.game.create({
        data: {
          slug: cfg.slug,
          name: cfg.name,
          publisher: cfg.name.split(" ")[0],
          imageUrl: cfg.imageUrl,
          currencyName: cfg.currencyName,
          uidLabel: cfg.uidLabel,
          uidExample: cfg.slug.startsWith("genshin") ? "Enter your 9-digit UID" : "Enter your Player ID",
          active: true,
          featured: false,
          sortOrder: sortOrder++,
          deliveryMode: "DIRECT",
          supplierSlug: cfg.supplierSlug,
        },
      });
      console.log(`Created ${cfg.name}`);
    } else {
      await prisma.game.update({ where: { id: game.id }, data: { active: true, supplierSlug: cfg.supplierSlug, currencyName: cfg.currencyName, uidLabel: cfg.uidLabel } });
      console.log(`Updated ${cfg.name}`);
    }

    for (const offer of payload.offers) {
      const cost = Number(offer.price_usd);
      if (!offer.offer_id || !Number.isFinite(cost) || cost <= 0) continue;
      const parts = amountParts(String(offer.name || offer.offer_id));
      const data = {
        name: String(offer.name || offer.offer_id),
        amount: parts.amount,
        bonus: parts.bonus,
        priceUsd: Math.round(cost * MARKUP * 100) / 100,
        supplierOfferId: String(offer.offer_id),
        active: true,
      };
      const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId: data.supplierOfferId } });
      if (existing) await prisma.product.update({ where: { id: existing.id }, data });
      else await prisma.product.create({ data: { ...data, gameId: game.id } });
    }
    console.log(`${cfg.name}: synced ${payload.offers.length} products`);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
