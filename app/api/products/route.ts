import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const gameId = req.nextUrl.searchParams.get("gameId");
  const gameSlug = req.nextUrl.searchParams.get("slug");

  if (!gameId && !gameSlug) {
    return NextResponse.json({ error: "gameId or slug required" }, { status: 400 });
  }

  const publicGameSlug = gameSlug ?? (await prisma.game.findUnique({
    where: { id: gameId! },
    select: { slug: true },
  }))?.slug;

  const products = await prisma.product.findMany({
    where: {
      active: true,
      game: gameId ? { id: gameId } : { slug: gameSlug! },
      // Keep PUBG public product listings UC-only. Admin product APIs remain
      // unchanged, so hidden packages can still be managed or restored.
      ...(publicGameSlug === "pubg-mobile"
        ? { name: { contains: "UC", mode: "insensitive" as const } }
        : {}),
    },
    orderBy: { sortOrder: "asc" },
  });

  return NextResponse.json(products, {
    // Same short shared cache as the games catalog — absorbs flood traffic.
    headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" },
  });
}
