import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { isManualTopupGame } from "@/lib/utils";
import { isSingleOfferBase, multipleOf, multipliedPrice } from "@/lib/multipackPricing";
import { hideDominatedProducts } from "@/lib/packageCatalog";

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  amount: z.number().int().min(0).optional(),
  bonus: z.number().int().min(0).optional(),
  priceUsd: z.number().positive().optional(),
  badge: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  active: z.boolean().optional(),
  stock: z.number().int().min(0).nullable().optional(),
  sortOrder: z.number().int().optional(),
  fixedQuantity: z.number().int().min(1).max(10).optional(),
});

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{  id: string  }> }
) {
  const { id } = await params;
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => ({}));
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid product data", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { fixedQuantity, ...productData } = parsed.data;
  const targetGame = await prisma.game.findUnique({ where: { id: existing.gameId } });
  const detachedProductData = targetGame && isManualTopupGame(targetGame)
    ? { ...productData, supplierOfferId: null }
    : productData;
  const data: any = targetGame?.slug === "full-ticket" && fixedQuantity
    ? { ...detachedProductData, name: `${fixedQuantity}x ${existing.name.replace(/^\d+x\s+/, "")}`, amount: existing.amount > 0 ? Math.round(existing.amount / Math.max(1, Number(existing.supplierOfferId?.match(/^(\d+)x/)?.[1] || 1))) * fixedQuantity : 0, supplierOfferId: `${fixedQuantity}x ${String(existing.supplierOfferId).replace(/^\d+x\s+/, "")}` }
    : detachedProductData;
  const product = await prisma.product.update({
    where: { id: id },
    data,
  });
  await hideDominatedProducts(product.gameId);

  // ── Multi-pack price sync ────────────────────────────────────────────
  // Setting the SINGLE (1x) pack's price re-prices its quantity multiples
  // for EVERY game (see lib/multipackPricing.ts): Free Fire "Weekly
  // Membership" -> $1.69 makes "Weekly x2" $3.38, "Weekly x3" $5.07, and so
  // on — same rule as the MLBB Weekly Pass. Only fires when priceUsd was
  // actually sent, and only from a 1x base: editing a multiple itself, a
  // bundle ("a + b"), or a gift card ("category:id") is a plain edit with
  // no cascade. Robux games can't cascade by construction (no plain-offer
  // bases — Send/Quick-Login have no supplier offer, gift cards are
  // "category:card_id"). Diamond packs have no multiples either.
  let synced = 0;
  if (
    typeof parsed.data.priceUsd === "number" &&
    isSingleOfferBase(existing.supplierOfferId)
  ) {
    const sameGame = await prisma.product.findMany({
      where: { gameId: product.gameId, supplierOfferId: { not: null } },
      select: { id: true, supplierOfferId: true },
    });
    for (const m of sameGame) {
      const n = multipleOf(m.supplierOfferId, existing.supplierOfferId!);
      if (n === null) continue;
      await prisma.product.update({
        where: { id: m.id },
        data: { priceUsd: multipliedPrice(parsed.data.priceUsd, n) },
      });
      synced++;
    }
  }

  return NextResponse.json({ ...product, synced });
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{  id: string  }> }
) {
  const { id } = await params;
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  await prisma.product.delete({ where: { id: id } });
  return NextResponse.json({ ok: true });
}
