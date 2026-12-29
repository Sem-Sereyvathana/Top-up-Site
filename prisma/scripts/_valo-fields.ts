import { PrismaClient } from '@prisma/client';
async function main() {
const p = new PrismaClient();
const g = await p.game.findUnique({ where: { slug: 'valorant-kh' } });
console.log(JSON.stringify(g, null, 1));
await p.$disconnect();
}
main();
