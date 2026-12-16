import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";

// Accept either a full http(s) URL or a local uploaded path like /uploads/xxx.png
const imagePath = z
  .string()
  .min(1)
  .refine(
    (v) => /^https?:\/\//i.test(v) || v.startsWith("/uploads/") || v.startsWith("/"),
    { message: "Must be a URL or uploaded file path" }
  );

const gameSchema = z.object({
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  publisher: z.string().optional().or(z.literal("")),
  description: z.string().optional(),
  imageUrl: imagePath,
  bannerUrl: imagePath.optional().or(z.literal("")),
  currencyName: z.string().min(1),
  uidLabel: z.string().default("Player ID"),
  uidExample: z.string().optional(),
  featured: z.boolean().default(false),
  active: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
  manualPaused: z.boolean().optional(),
  manualPauseReason: z.string().max(300).nullable().optional(),
  manualReopenAt: z.string().datetime().nullable().optional(),
  manualReminderSent: z.boolean().optional(),
  // FazerCards category used for automatic top-up fulfillment. Keep this
  // explicit in admin so supplier-linked products cannot be misconfigured.
  supplierSlug: z.string().trim().min(1).nullable().optional(),
  // Only read by the Accounts marketplace (see app/accounts and
  // app/api/game-account-orders) — irrelevant to Top-up.
  deliveryMode: z.enum(["DIRECT", "MANUAL"]).default("DIRECT"),
});

export async function GET() {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const games = await prisma.game.findMany({
    orderBy: { sortOrder: "asc" },
    include: { _count: { select: { products: true, orders: true } } },
  });
  return NextResponse.json(games);
}

export async function POST() {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;
  return NextResponse.json(
    { error: "New games must be added through the configured catalog workflow." },
    { status: 405 },
  );
}
