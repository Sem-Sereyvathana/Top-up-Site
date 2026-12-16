import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  console.log(JSON.stringify(await p.game.findMany({ where: { active: true }, select: { slug: true, name: true, supplierSlug: true, currencyName: true }, orderBy: { slug: "asc" } }), null, 2));
  await p.$disconnect();
})();
