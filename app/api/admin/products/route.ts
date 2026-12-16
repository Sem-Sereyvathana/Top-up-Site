import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { hideDominatedProducts } from "@/lib/packageCatalog";
import { isManualTopupGame } from "@/lib/utils";

const productSchema = z.object({
  gameId: z.string().min(1),
  name: z.string().min(1),
  amount: z.number().int().min(0),
  bonus: z.number().int().min(0).default(0),
  priceUsd: z.number().positive(),
  badge: z.string().optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  active: z.boolean().default(true),
  stock: z.number().int().min(0).nullable().optional(),
  sortOrder: z.number().int().default(0),
  sourceProductId: z.string().optional(),
  fixedQuantity: z.number().int().min(1).max(10).default(1),
});

export async function GET(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const gameId = req.nextUrl.searchParams.get("gameId");
  const products = await prisma.product.findMany({
    where: gameId ? { gameId } : undefined,
    include: { game: { select: { name: true, slug: true } } },
    // Group all variants of the same game together in the admin list (ML KH
    // next to ML SG, etc.) — game.sortOrder alone scatters them.
    orderBy: [{ game: { name: "asc" } }, { priceUsd: "asc" }, { name: "asc" }],
  });
  return NextResponse.json(products);
}

export async function POST(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => ({}));
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid data", details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const { sourceProductId, fixedQuantity, ...productData } = parsed.data;
  let data: any = productData;
  const targetGame = await prisma.game.findUnique({ where: { id: productData.gameId } });
  if (targetGame && isManualTopupGame(targetGame)) {
    data = { ...data, supplierOfferId: null };
  }
  if (targetGame?.slug === "full-ticket") {
    if (!sourceProductId) return NextResponse.json({ error: "Choose an MLBB Global / KH source package" }, { status: 400 });
    const source = await prisma.product.findUnique({ where: { id: sourceProductId }, include: { game: { select: { slug: true } } } });
    if (source?.game.slug !== "mobile-legends-global" || !source.supplierOfferId) return NextResponse.json({ error: "Choose a valid MLBB Global / KH source package" }, { status: 400 });
    data = { ...productData, amount: source.amount * fixedQuantity, bonus: source.bonus * fixedQuantity, supplierOfferId: fixedQuantity === 1 ? source.supplierOfferId : `${fixedQuantity}x ${source.supplierOfferId}` };
  }
  const product = await prisma.product.create({ data });
  await hideDominatedProducts(product.gameId);
  return NextResponse.json(product);
}
