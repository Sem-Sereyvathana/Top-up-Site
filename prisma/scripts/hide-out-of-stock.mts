import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
(async () => {
  const result = await p.product.updateMany({ where: { active: true, stock: 0 }, data: { active: false } });
  console.log(`HIDDEN ${result.count} active out-of-stock packages`);
  await p.$disconnect();
})().catch((e) => { console.error(e); process.exitCode = 1; });
