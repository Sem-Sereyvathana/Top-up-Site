/**
 * Assign exact yellow diamond-chest assets to Mobile Legends packages only.
 * Matching uses amount + bonus. Packages without an exact yellow-chest value
 * remain unchanged. Dry run by default; pass --apply to write imageUrl only.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const APPLY = process.argv.includes("--apply");
const cloudinary = (version: number, publicId: string, format = "png") =>
  `https://res.cloudinary.com/sharustore/image/upload/v${version}/${publicId}.${format}`;

// Yellow chest assets only. Values were read from the Cloudinary contact sheet.
const YELLOW_CHEST_BY_TOTAL: Record<number, string> = {
  14: cloudinary(1794988772, "o59ba9yuppevrttb0l78"),
  22: cloudinary(1795101822, "topupwebsite/1795101819827-b0f018207d40ae6d"),
  28: cloudinary(1794990093, "odzsiblql4govstbxszt"),
  86: cloudinary(1794988480, "iemx7ttvioxrbmzkxu1k"),
  172: cloudinary(1794990566, "v7v33q2gdmt26qv5jna3"),
  257: cloudinary(1794990820, "zlyczolcieiqokxneqiq"),
  429: cloudinary(1794993121, "dwyqywxfdxt1vxubajmy"),
  706: cloudinary(1794991317, "pg1eg6dtywis7eimr3t2"),
  1000: cloudinary(1795103697, "topupwebsite/1795103694724-d1dc876c925984aa"),
  2195: cloudinary(1794991539, "aa6fvtlgkhzh25mg4sn3"),
  2398: cloudinary(1794992572, "nk85qcfwitcincij3erp"),
  3688: cloudinary(1794991937, "xwcgrzugxmbiwwrdejqb"),
  9288: cloudinary(1794992197, "kz04zc2om66ppjthcijw"),
};

async function main() {
  const games = await prisma.game.findMany({
    where: { slug: { startsWith: "mobile-legends" } },
    include: { products: { orderBy: [{ amount: "asc" }, { bonus: "asc" }] } },
    orderBy: { slug: "asc" },
  });
  if (!games.length) throw new Error("No Mobile Legends games found.");

  let matched = 0;
  let changed = 0;
  let unchanged = 0;
  for (const game of games) {
    console.log(`\n${game.slug} (${game.products.length} products)`);
    for (const product of game.products) {
      const total = product.amount + product.bonus;
      const imageUrl = YELLOW_CHEST_BY_TOTAL[total];
      if (!imageUrl) {
        unchanged++;
        continue;
      }
      matched++;
      const needsUpdate = product.imageUrl !== imageUrl;
      if (needsUpdate) changed++;
      console.log(`${APPLY && needsUpdate ? "UPDATE" : "MATCH "} ${product.name} -> yellow chest ${total}`);
      if (APPLY && needsUpdate) {
        await prisma.product.update({
          where: { id: product.id },
          data: { imageUrl },
        });
      }
    }
  }
  console.log(`\n${APPLY ? "Applied" : "Dry run"}: ${matched} exact matches, ${changed} image URLs ${APPLY ? "updated" : "would be updated"}, ${unchanged} packages unchanged.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
