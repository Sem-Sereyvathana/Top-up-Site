import { PrismaClient } from "@prisma/client";
const p = new PrismaClient();
async function main() {
  const tokens = await p.telegramLoginToken.findMany({ orderBy: { createdAt: "desc" }, take: 5 });
  for (const t of tokens) {
    console.log(JSON.stringify({
      token: t.token.slice(0, 6) + "...",
      telegramId: t.telegramId,
      username: t.telegramUsername,
      consumed: t.consumed,
      createdAt: t.createdAt,
      expiresAt: t.expiresAt,
    }));
  }
}
main().finally(() => p.$disconnect());
