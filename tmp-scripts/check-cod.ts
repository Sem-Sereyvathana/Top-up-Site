import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
async function main() {
  const cod = await p.game.findMany({
    where: { OR: [{ slug: { contains: "call-of-duty" } }, { name: { contains: "Call of Duty" } }] },
    select: { slug: true, name: true, active: true, featured: true, _count: { select: { products: true } } },
  });
  console.log(JSON.stringify(cod, null, 1));
}
main().finally(() => p.$disconnect());
