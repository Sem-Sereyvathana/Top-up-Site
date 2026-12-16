import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { isManualTopupGame } from "@/lib/utils";

export async function GET() {
  const games = await prisma.game.findMany({
    where: { active: true },
    orderBy: [{ featured: "desc" }, { sortOrder: "asc" }],
    select: {
      id: true,
      slug: true,
      name: true,
      publisher: true,
      currencyName: true,
      imageUrl: true,
      featured: true,
      manualPaused: true,
      manualPauseReason: true,
      manualReopenAt: true,
      manualReminderSent: true,
    },
  });
  return NextResponse.json(games);
}
