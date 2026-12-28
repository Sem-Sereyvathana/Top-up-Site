import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
async function main() {
  const s = await p.settings.findUnique({ where: { id: 1 } });
  console.log(JSON.stringify({
    telegramChatId: s?.telegramChatId,
    receiptTelegramChatId: s?.receiptTelegramChatId,
    tokenSet: !!s?.telegramBotToken,
    pointsPerUsd: s?.pointsPerUsd,
    pointsRedeemRate: s?.pointsRedeemRate,
    minRedeemPoints: s?.minRedeemPoints,
    siteName: s?.siteName,
  }, null, 1));
}
main().finally(() => p.$disconnect());
