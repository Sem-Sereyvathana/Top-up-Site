/** Move the existing global gift-card tutorial onto the Robux Giftcard game. */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 }, select: { redeemVideoUrl: true } });
  const robux = await prisma.game.findUnique({ where: { slug: "robux-giftcard" }, select: { id: true, giftcardTutorialUrl: true } });
  if (!robux) throw new Error("Robux Giftcard game not found.");
  if (!settings?.redeemVideoUrl && !robux.giftcardTutorialUrl) {
    console.log("No existing global tutorial URL found; nothing to migrate.");
    return;
  }
  if (!robux.giftcardTutorialUrl && settings?.redeemVideoUrl) {
    await prisma.game.update({ where: { id: robux.id }, data: { giftcardTutorialUrl: settings.redeemVideoUrl } });
    console.log("Moved the existing tutorial URL to Robux Giftcard.");
  } else {
    console.log("Robux Giftcard already has a tutorial URL; left it unchanged.");
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
