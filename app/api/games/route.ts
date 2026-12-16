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
      allowGuestCheckout: true,
      manualPauseReason: true,
      manualReopenAt: true,
      manualReminderSent: true,
    },
  });
  // Short shared cache so catalog floods and normal browsing mostly hit the
  // cache instead of Prisma; a minute of staleness is fine for a storefront.
  return NextResponse.json(games, {
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
  });
}
