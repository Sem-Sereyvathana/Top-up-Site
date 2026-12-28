// One-off (approved by operator 2026-12-28):
//  - deactivate: call-of-duty-mobile, call-of-duty-mobile-in, magic-chess-go-go-ru
//    (never sold COD; only KH Magic Chess wanted)
//  - feature: robux-send, robux-quick-login, robux-giftcard, pubg-mobile
// Hide-only (active:false), nothing deleted.
import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();

async function main() {
  const off = ["call-of-duty-mobile", "call-of-duty-mobile-in", "magic-chess-go-go-ru"];
  const on = ["robux-send", "robux-quick-login", "robux-giftcard", "pubg-mobile"];

  for (const slug of off) {
    const g = await p.game.update({ where: { slug }, data: { active: false, featured: false }, select: { slug: true, active: true } });
    console.log(`deactivated ${g.slug}`);
  }
  for (const slug of on) {
    const g = await p.game.update({ where: { slug }, data: { featured: true }, select: { slug: true, featured: true } });
    console.log(`featured ${g.slug}`);
  }
}
main().finally(() => p.$disconnect());
