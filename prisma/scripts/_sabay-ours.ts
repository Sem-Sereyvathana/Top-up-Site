import { PrismaClient } from '@prisma/client';
async function main() {
const p = new PrismaClient();
const slugs = ['growtopia','8-ball-pool','league-of-legends-kh','wild-rift-kh','free-fire-vietnam','honkai-impact-3rd-kh','eafc-mobile-kh','delta-force','magic-chess-go-go-kh','mobile-legends-adventure','sausage-man','stumble-guys'];
for (const slug of slugs) {
  const game = await p.game.findUnique({ where: { slug }, select: { id: true } });
  if (!game) { console.log('== ' + slug + ' (not in DB)'); continue; }
  const pkgs = await p.product.findMany({ where: { gameId: game.id, active: true }, orderBy: [{ sortOrder: 'asc' }, { priceUsd: 'asc' }] });
  console.log('== ' + slug + (pkgs.length ? '' : ' (no active packages)'));
  for (const k of pkgs) console.log('  $' + Number(k.priceUsd).toFixed(2) + ' | cost ' + (k.costUsd != null ? Number(k.costUsd).toFixed(2) : '-') + ' | ' + k.name);
}
await p.$disconnect();
}
main();
