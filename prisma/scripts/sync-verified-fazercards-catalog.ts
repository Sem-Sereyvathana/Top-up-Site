/**
 * Sync the verified FazerCards catalogs pasted by the operator.
 *
 * Dry run by default. Add --apply only after reviewing the report.
 * This file intentionally contains only supplier data that was supplied from
 * FazerCards responses; no category or offer IDs are inferred.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const FLOOR_MARKUP = 1.15;
const r2 = (n: number) => Math.round(n * 100) / 100;

type CatalogProductTuple = [string, string, number];

type Catalog = {
  slug: string; name: string; supplierSlug: string; imageUrl: string;
  sourceSlug: string; kind: "ml" | "ff" | "telegram";
  products: Array<{ id: string; name: string; cost: number }>;
};

const mlImage = "https://reseller.fazercards.com/api/v2/media/game-key-covers/9efc29a9-94e1-4983-9435-fadbba0553b6.webp";
const catalogProducts = (rows: CatalogProductTuple[]) => rows.map(([id, name, cost]) => ({ id, name, cost: Number(cost) }));


const catalogs: Catalog[] = [
  {
    slug: "mobile-legends-indonesia", name: "Mobile Legends: Indonesia", supplierSlug: "mobile_legends_indonesia", imageUrl: mlImage, sourceSlug: "mobile-legends-kh", kind: "ml",
    products: catalogProducts([
      ["5_diamonds","5 Diamonds",.09],["11_1_diamonds","11 + 1 Diamonds",.20],["17_2_diamonds","17 + 2 Diamonds",.32],["25_3_diamonds","25 + 3 Diamonds",.46],["40_4_diamonds","40 + 4 Diamonds",.70],["weekly_elite_pack","Weekly Elite Pack",.90],["53_6_diamonds","53 + 6 Diamonds",.93],["50_50_diamonds_first_top_up_bonus","50 + 50 Diamonds (First Top-Up Bonus)",.91],["77_8_diamonds","77 + 8 Diamonds",1.33],["weekly_pass","Weekly Pass",1.68],["154_16_diamonds","154 + 16 Diamonds",2.67],["150_150_diamonds_first_top_up_bonus","150 + 150 Diamonds (First Top-Up Bonus)",2.71],["217_23_diamonds","217 + 23 Diamonds",3.78],["monthly_elite_pack","Monthly Elite Pack",4.43],["256_40_diamonds","256 + 40 Diamonds",4.65],["250_250_diamonds_first_top_up_bonus","250 + 250 Diamonds (First Top-Up Bonus)",4.50],["367_41_diamonds","367 + 41 Diamonds",6.38],["503_65_diamonds","503 + 65 Diamonds",8.71],["twilight_pass","Twilight Pass",8.65],["500_500_diamonds_first_top_up_bonus","500 + 500 Diamonds (First Top-Up Bonus)",9.06],["774_101_diamonds","774 + 101 Diamonds",13.35],["1708_302_diamonds","1708 + 302 Diamonds",29.04],["4003_827_diamonds","4003 + 827 Diamonds",69.69],
    ]),
  },
  {
    slug: "mobile-legends-philippines", name: "Mobile Legends: Philippines", supplierSlug: "mobile_legends_philippines", imageUrl: mlImage, sourceSlug: "mobile-legends-kh", kind: "ml",
    products: catalogProducts([
      ["10_1_diamonds","10 + 1 Diamonds",.17],["20_2_diamonds","20 + 2 Diamonds",.33],["51_5_diamonds","51 + 5 Diamonds",.80],["50_5_diamonds_first_top_up_bonus","50 + 5 Diamonds (First Top-Up Bonus)",.83],["102_10_diamonds","102 + 10 Diamonds",1.61],["weekly_diamond_pass","Weekly Diamond Pass",1.68],["153_15_diamonds","153 + 15 Diamonds",2.47],["203_20_diamonds","203 + 20 Diamonds",3.22],["150_15_diamonds_first_top_up_bonus","150 + 15 Diamonds (First Top-Up Bonus)",2.44],["303_33_diamonds","303 + 33 Diamonds",4.82],["250_25_diamonds_first_top_up_bonus","250 + 25 Diamonds (First Top-Up Bonus)",4.04],["twilight_pass","Twilight Pass",8.30],["504_66_diamonds","504 + 66 Diamonds",8.03],["500_65_diamonds_first_top_up_bonus","500 + 65 Diamonds (First Top-Up Bonus)",8.18],["1007_156_diamonds","1007 + 156 Diamonds",16.06],["2015_383_diamonds","2015 + 383 Diamonds",32.11],["5035_1007_diamonds","5035 + 1007 Diamonds",80.26],
    ]),
  },
  {
    slug: "free-fire-indonesia", name: "Free Fire: Indonesia", supplierSlug: "free_fire_id", imageUrl: "https://reseller.fazercards.com/api/v2/media/game-key-covers/77d54150-b208-404c-ac4f-b7e143dc627f.png", sourceSlug: "free-fire-kh", kind: "ff",
    products: catalogProducts([
      ["5_diamonds","5 Diamonds",.05],["12_diamonds","12 Diamonds",.10],["level_up_pass_level_6","Level Up Pass - Level 6",.27],["50_diamonds","50 Diamonds",.38],["level_up_pass_level_20","Level Up Pass - Level 20",.46],["level_up_pass_level_10","Level Up Pass - Level 10",.46],["level_up_pass_level_15","Level Up Pass - Level 15",.46],["level_up_pass_level_25","Level Up Pass - Level 25",.46],["70_diamonds","70 Diamonds",.47],["level_up_pass_level_30","Level Up Pass - Level 30",.73],["140_diamonds","140 Diamonds",.97],["weekly_membership","Weekly Membership",1.42],["bp_card","BP card",2.29],["355_diamonds","355 Diamonds",2.35],["monthly_membership","Monthly Membership",4.26],["720_diamonds","720 Diamonds",4.71],["1450_diamonds","1450 Diamonds",9.42],["2180_diamonds","2180 Diamonds",14.13],["3640_diamonds","3640 Diamonds",23.54],["7290_diamonds","7290 Diamonds",47.18],
    ]),
  },
  {
    slug: "free-fire-philippines", name: "Free Fire: Philippines", supplierSlug: "free_fire_ph", imageUrl: "https://reseller.fazercards.com/api/v2/media/game-key-covers/9fb2cc9c-f30c-4a3a-9245-c2779ab7c25e.png", sourceSlug: "free-fire-kh", kind: "ff",
    products: catalogProducts([["20_diamonds","20 Diamonds",.19],["40_diamonds","40 Diamonds",.38],["100_diamonds","100 Diamonds",.95],["205_diamonds","205 Diamonds",1.90],["420_diamonds","420 Diamonds",3.80],["650_diamonds","650 Diamonds",6.14],["1100_diamonds","1100 Diamonds",10.23],["2250_diamonds","2250 Diamonds",20.46]].map(([id,name,cost]) => ({ id, name, cost: Number(cost) })),
  },
  {
    slug: "free-fire-vietnam", name: "Free Fire: Vietnam", supplierSlug: "free_fire_vn", imageUrl: "https://reseller.fazercards.com/api/v2/media/game-key-covers/90a01770-d570-40e8-a8fa-344004d2fc3f.png", sourceSlug: "free-fire-kh", kind: "ff",
    products: catalogProducts([["25_diamonds","25 Diamonds",.194],["51_diamonds","51 Diamonds",.388],["weekly_lite","Weekly Lite",.469],["113_diamonds","113 Diamonds",.74],["283_diamonds","283 Diamonds",1.86],["weekly_membership","Weekly Membership",1.938],["566_diamonds","566 Diamonds",3.72],["1132_diamonds","1132 Diamonds",7.44],["monthly_membership","Monthly Membership",8.517],["2830_diamonds","2830 Diamonds",18.59]].map(([id,name,cost]) => ({ id, name, cost: Number(cost) })),
  },
  {
    slug: "telegram-stars", name: "Telegram Stars", supplierSlug: "telegram_stars", imageUrl: "https://upload.wikimedia.org/wikipedia/commons/8/83/Telegram_2019_Logo.svg", sourceSlug: "mobile-legends-kh", kind: "telegram",
    products: catalogProducts([["tg_star_50","50 Stars",.7632],["tg_star_100","100 Stars",1.5263],["tg_star_200","200 Stars",3.0525],["tg_star_250","250 Stars",3.8157],["tg_star_500","500 Stars",7.6313],["tg_star_750","750 Stars",11.4469],["tg_star_1000","1000 Stars",15.2625],["tg_star_1500","1500 Stars",22.8938],["tg_star_2000","2000 Stars",30.525],["tg_star_3000","3000 Stars",45.7875],["tg_star_5000","5000 Stars",76.3125],["tg_star_10000","10000 Stars",152.625],["tg_star_25000","25000 Stars",381.5625],["tg_star_50000","50000 Stars",763.125],["tg_star_100000","100000 Stars",1526.25]].map(([id,name,cost]) => ({ id, name, cost: Number(cost) })),
  },
  {
    slug: "telegram-premium", name: "Telegram Premium", supplierSlug: "telegram_premium", imageUrl: "https://upload.wikimedia.org/wikipedia/commons/8/83/Telegram_2019_Logo.svg", sourceSlug: "mobile-legends-kh", kind: "telegram",
    products: catalogProducts([["tg_prem_3m","Premium 3 months",12.1999],["tg_prem_6m","Premium 6 months",16.2699],["tg_prem_12m","Premium 12 months",29.4974]].map(([id,name,cost]) => ({ id, name, cost: Number(cost) })),
  },
];

const ML_KIRA: [number, number][] = [[14,.29],[55,.85],[86,1.29],[110,1.59],[165,2.45],[172,2.55],[257,3.67],[275,3.65],[312,4.25],[343,4.89],[361,5.15],[429,6.15],[514,7.19],[565,7.45],[636,8.75],[706,9.35],[878,12.19],[963,13.19],[1049,14.29],[1135,14.89],[1220,16.99],[1412,19.45],[1584,20.69],[1755,23],[2195,27.49],[2538,32.49],[2901,39],[3688,45.99],[4394,59.5],[5532,69.5],[6238,83.5],[7727,104.49],[9288,115],[11483,145]];
const FF_KIRA: [number, number][] = [[25,.30],[100,.88],[310,2.85],[520,4.65],[1060,8.80],[2180,17.77],[5600,43.98],[11500,90.60]];
const NAMED: Record<string, number> = { "Weekly Pass":1.48, "Weekly Diamond Pass":1.48, "Twilight Pass":8.5, "Weekly Elite Pack":.8, "Monthly Elite Pack":4.19, "Weekly Membership":1.54, "Monthly Membership":7.49, "Weekly Lite":.29 };
const PASS_RE = /pass|membership|elite|level_up|bp card/i;
function amountFromName(name: string): number | null { const m = name.match(/([\d,]+)(?:\s*\+\s*([\d,]+))?\s+Diamonds/i); return m ? Number(m[1].replace(/,/g,"")) + Number((m[2] || "0").replace(/,/g,"")) : (name.match(/([\d,]+)\s+Diamonds/i) ? Number(name.match(/([\d,]+)\s+Diamonds/i)![1].replace(/,/g,"")) : null); }
function kiraPrice(table: [number, number][], amount: number): number { const exact = table.find(([n]) => n === amount); if (exact) return exact[1]; const near = [...table].sort((a,b) => Math.abs(a[0]-amount)-Math.abs(b[0]-amount)).slice(0,3); return r2(amount * near.reduce((s,[n,p]) => s + p/n, 0) / near.length); }
function priceFor(c: Catalog, p: Catalog["products"][number]): { price: number; basis: string } { const named = NAMED[p.name]; if (named !== undefined) return { price: r2(Math.max(named, p.cost * FLOOR_MARKUP)), basis: "Kira named / cost floor" }; const amount = amountFromName(p.name); if (amount !== null && c.kind !== "telegram") { const table = c.kind === "ml" ? ML_KIRA : FF_KIRA; const exact = table.some(([n]) => n === amount); return { price: r2(Math.max(kiraPrice(table, amount), p.cost * FLOOR_MARKUP)), basis: exact ? "Kira exact / cost floor" : "Kira average / cost floor" }; } return { price: r2(p.cost * FLOOR_MARKUP), basis: "no Kira reference / cost floor" }; }

async function main() {
  const only = process.argv.find((arg) => arg.startsWith("--only="))?.slice("--only=".length);
  const selected = process.argv.includes("--telegram")
    ? catalogs
    : catalogs.filter((c) => c.kind !== "telegram");
  const catalogsToRun = only ? selected.filter((c) => c.slug === only) : selected;
  if (only && catalogsToRun.length === 0) {
    throw new Error(`Unknown catalog slug: ${only}`);
  }
  for (const c of catalogsToRun) {
    const source = await prisma.game.findUnique({ where: { slug: c.sourceSlug }, select: { publisher:true, description:true, bannerUrl:true, currencyName:true, uidLabel:true, uidExample:true, sortOrder:true, deliveryMode:true } });
    if (!source) throw new Error(`Source game missing: ${c.sourceSlug}`);
    let game = await prisma.game.findUnique({ where: { slug: c.slug }, include: { products: true } });
    console.log(`\n=== ${c.name} [${c.supplierSlug}] — ${c.products.length} verified products ===`);
    for (const p of c.products) {
      const priced = priceFor(c,p); const old = game?.products.find(x => x.supplierOfferId === p.id); const image = old?.imageUrl || c.imageUrl;
      console.log(`${APPLY ? "APPLY" : "DRY"} ${old ? "update" : "create"} ${p.id.padEnd(42)} $${priced.price.toFixed(2)} [${priced.basis}] image=${image ? "reused" : "none"}`);
      if (!APPLY) continue;
      if (!game) {
        game = await prisma.game.create({ data: { slug:c.slug,name:c.name,publisher:source.publisher,description:source.description,imageUrl:c.imageUrl,bannerUrl:source.bannerUrl,currencyName:c.kind === "telegram" ? (c.slug === "telegram-stars" ? "Stars" : "Months") : source.currencyName,uidLabel:c.kind === "telegram" ? "Telegram User ID" : source.uidLabel,uidExample:source.uidExample,featured:false,active:true,sortOrder:source.sortOrder+20,deliveryMode:source.deliveryMode,supplierSlug:c.supplierSlug }, include: { products: true } });
      }
      const data = { name:p.name, amount:amountFromName(p.name) || 0, bonus:0, priceUsd:priced.price, imageUrl:image, supplierOfferId:p.id, active:true };
      if (old) await prisma.product.update({ where:{id:old.id}, data }); else {
        const created = await prisma.product.create({ data:{...data,gameId:game.id} });
        game.products.push(created);
      }
    }
  }
  console.log(`\n${APPLY ? "APPLIED" : "DRY RUN ONLY"}`);
}
main().catch(e => { console.error(e); process.exitCode=1; }).finally(() => prisma.$disconnect());
