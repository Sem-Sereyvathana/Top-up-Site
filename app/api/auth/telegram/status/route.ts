import { prisma } from "@/lib/prisma";
import { getCurrentUserRecord } from "@/lib/userAuth";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUserRecord();
  if (!user) return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  const current = await prisma.user.findUnique({ where: { id: user.id }, select: { telegramId: true, telegramUsername: true, telegramChatId: true, telegramNotifications: true, telegramStartedAt: true } });
  return NextResponse.json({
    connected: Boolean(current?.telegramId && current.telegramChatId && current.telegramNotifications),
    username: current?.telegramUsername ?? null,
    startedAt: current?.telegramStartedAt ?? null,
  });
}
