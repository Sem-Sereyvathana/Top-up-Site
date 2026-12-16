import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { isManualTopupGame } from "@/lib/utils";

// Accept either a full http(s) URL or a local uploaded path like /uploads/xxx.png
const imagePath = z
  .string()
  .min(1)
  .refine(
    (v) => /^https?:\/\//i.test(v) || v.startsWith("/uploads/") || v.startsWith("/"),
    { message: "Must be a URL or uploaded file path" }
  );

const updateSchema = z.object({
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/).optional(),
  name: z.string().min(1).optional(),
  publisher: z.string().min(1).optional(),
  description: z.string().optional(),
  imageUrl: imagePath.optional(),
  bannerUrl: imagePath.optional().or(z.literal("")),
  currencyName: z.string().min(1).optional(),
  uidLabel: z.string().optional(),
  uidExample: z.string().optional(),
  featured: z.boolean().optional(),
  active: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
  // Guest checkout for supplier-backed instant top-ups. The orders API still
  // refuses guests for gift cards, manual Robux products and Telegram.
  allowGuestCheckout: z.boolean().optional(),
  manualPaused: z.boolean().optional(),
  manualPauseReason: z.string().max(300).nullable().optional(),
  manualReopenAt: z.string().datetime().nullable().optional(),
  manualReminderSent: z.boolean().optional(),
  supplierSlug: z.preprocess(
    (value) => value === "" ? null : value,
    z.string().trim().min(1).nullable()
  ).optional(),
  giftcardTutorialUrl: z.preprocess(
    (value) => value === "" ? null : value,
    z.string().url().nullable()
  ).optional(),
  deliveryMode: z.enum(["DIRECT", "MANUAL"]).optional(),
  fullTicketProducts: z.array(z.object({
    sourceProductId: z.string().min(1),
    quantity: z.number().int().min(1).max(10),
    priceUsd: z.number().positive().optional(),
  })).optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{  id: string  }> }
) {
  const { id } = await params;
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const game = await prisma.game.findUnique({
    where: { id: id },
    include: {
      products: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!game) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(game);
}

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
      { error: "Invalid game data", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  // Robux Send and Quick Login are operator-delivered products, never
  // FazerCards products. Ignore any stale/forged supplier value for them.
  const currentGame = await prisma.game.findUnique({ where: { id }, select: { slug: true } });
  const data = {
    ...parsed.data,
    ...(currentGame && isManualTopupGame(currentGame) ? { supplierSlug: null } : {}),
  };
  if (data.manualReopenAt !== undefined) {
    const game = currentGame;
    if (!game || !isManualTopupGame(game)) {
      return NextResponse.json({ error: "Pause reminders are only available for manual Robux top-ups" }, { status: 400 });
    }
    data.manualPaused = true;
  }
  if (data.slug !== undefined) {
    const conflict = await prisma.game.findFirst({
      where: { slug: data.slug, NOT: { id } },
      select: { id: true },
    });
    if (conflict) {
      return NextResponse.json({ error: "Slug already exists" }, { status: 409 });
    }
  }

  try {
    const game = await prisma.game.update({
      where: { id },
      data,
    });
    if (game.slug === "full-ticket" && parsed.data.fullTicketProducts) {
      const sourceGame = await prisma.game.findUnique({ where: { slug: "mobile-legends-global" }, include: { products: true } });
      if (!sourceGame) return NextResponse.json({ error: "Mobile Legends Global catalog is missing" }, { status: 400 });
      await prisma.product.updateMany({ where: { gameId: game.id }, data: { active: false } });
      for (let i = 0; i < parsed.data.fullTicketProducts.length; i++) {
        const line = parsed.data.fullTicketProducts[i];
        const source = sourceGame.products.find((p) => p.id === line.sourceProductId);
        if (!source?.supplierOfferId || !sourceGame || source.gameId !== sourceGame.id) return NextResponse.json({ error: "Invalid Full Ticket MLBB Global / KH source package" }, { status: 400 });
        const supplierOfferId = line.quantity === 1 ? source.supplierOfferId : `${line.quantity}x ${source.supplierOfferId}`;
        const existing = await prisma.product.findFirst({ where: { gameId: game.id, supplierOfferId }, select: { id: true } });
        const productData = { name: `${line.quantity}x ${source.name}`, amount: source.amount * line.quantity, bonus: source.bonus * line.quantity, priceUsd: line.priceUsd ?? source.priceUsd * line.quantity, costUsd: source.costUsd === null ? null : source.costUsd * line.quantity, imageUrl: source.imageUrl, supplierOfferId, active: true, sortOrder: i };
        if (existing) await prisma.product.update({ where: { id: existing.id }, data: productData });
        else await prisma.product.create({ data: { ...productData, gameId: game.id } });
      }
    }
    return NextResponse.json(game);
  } catch (err: any) {
    if (err.code === "P2002") {
      return NextResponse.json({ error: "Slug already exists" }, { status: 409 });
    }
    if (err.code === "P2025") {
      return NextResponse.json({ error: "Game not found" }, { status: 404 });
    }
    throw err;
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{  id: string  }> }
) {
  const { id } = await params;
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  await prisma.game.delete({ where: { id: id } });
  return NextResponse.json({ ok: true });
}
