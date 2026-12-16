import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { QUICK_LOGIN_SLUG, GIFTCARD_SLUGS } from "@/lib/utils";
import { requireAdminApi } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const { searchParams } = req.nextUrl;
  const status = searchParams.get("status") || undefined;
  const q = searchParams.get("q")?.trim();
  const page = Math.max(1, parseInt(searchParams.get("page") || "1"));
  const perPage = Math.min(100, parseInt(searchParams.get("perPage") || "25"));
  // Used by the dedicated /admin/robux-orders page — Robux/Roblox orders need
  // manual top-up (unlike every other game, which auto-delivers), so admins
  // work through them on their own queue separate from the general list.
  const robuxOnly = searchParams.get("robuxOnly") === "1";
  // Used by /admin/quick-login-orders — Robux Quick Login orders get their
  // own queue (separate from both Robux Send and the automated games).
  const quickLoginOnly = searchParams.get("quickLoginOnly") === "1";

  const where: any = {};
  if (status && status !== "ALL") where.status = status;
  if (q) {
    where.OR = [
      { orderNumber: { contains: q.toUpperCase(), mode: "insensitive" as const } },
      { playerUid: { contains: q, mode: "insensitive" as const } },
      { customerEmail: { contains: q, mode: "insensitive" as const } },
    ];
  }
  const quickLoginFilter = { slug: QUICK_LOGIN_SLUG };
  const robuxGameFilter = {
    OR: [
      { slug: "roblox" },
      { currencyName: { contains: "robux", mode: "insensitive" as const } },
    ],
    NOT: { slug: { in: [QUICK_LOGIN_SLUG, ...GIFTCARD_SLUGS] } },
  };

  // Dedicated manual queues own only paid-but-not-completed Robux orders.
  // Once a Robux Send / Quick Login order is DELIVERED, REFUNDED, FAILED, or
  // CANCELLED, it belongs in the main Orders history like every other order.
  if (quickLoginOnly) {
    where.game = quickLoginFilter;
  } else if (robuxOnly) {
    where.game = robuxGameFilter;
  } else {
    where.NOT = {
      AND: [
        { game: { OR: [robuxGameFilter, quickLoginFilter] } },
        { status: "PAID" },
      ],
    };
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      include: {
        game: { select: { name: true, slug: true, currencyName: true } },
        product: { select: { name: true, amount: true, bonus: true, supplierOfferId: true } },
        items: { select: { name: true, amount: true, bonus: true, quantity: true, product: { select: { supplierOfferId: true } } } },
        user: { select: { telegramUsername: true, name: true } },
      },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.order.count({ where }),
  ]);

  // Account marketplace orders are part of the same operational queue. Keep
  // their original endpoint for detail/fulfillment, but expose a normalized
  // row here so Admin → Orders is the single place to watch every order.
  const includeMarketplace = !robuxOnly && !quickLoginOnly;
  let accountRows: any[] = [];
  let itemRows: any[] = [];
  let accountTotal = 0;
  let itemTotal = 0;
  if (includeMarketplace) {
    const accountWhere: any = {};
    if (status && status !== "ALL") accountWhere.status = status;
    if (q) {
      accountWhere.OR = [
        { orderNumber: { contains: q.toUpperCase(), mode: "insensitive" } },
        { customerContact: { contains: q, mode: "insensitive" } },
      ];
    }
    const accountOrders = await prisma.gameAccountOrder.findMany({
      where: accountWhere,
      include: { items: { select: { title: true, quantity: true } } },
      orderBy: { createdAt: "desc" },
    });
    accountRows = accountOrders.map((o) => ({
      ...o,
      id: `account:${o.id}`,
      isAccountOrder: true,
      game: { name: "Accounts", slug: "accounts" },
      product: { name: o.items.map((i) => i.title).join(", ") || "Account order", amount: 0 },
      items: o.items.map((i) => ({ name: i.title, amount: 0, bonus: 0, quantity: i.quantity })),
      playerUid: o.customerContact || "—",
      paymentMethod: o.paymentMethod,
      user: null,
    }));
    accountTotal = accountRows.length;

    const itemWhere: any = { status: { in: ["DELIVERED", "REFUNDED"] } };
    if (status && status !== "ALL") itemWhere.status = status;
    if (q) {
      itemWhere.OR = [
        { orderNumber: { contains: q.toUpperCase(), mode: "insensitive" } },
        { buyerUsername: { contains: q, mode: "insensitive" } },
        { customerContact: { contains: q, mode: "insensitive" } },
      ];
    }
    const itemOrders = await prisma.gameItemOrder.findMany({
      where: itemWhere,
      include: { items: { select: { name: true, quantity: true } } },
      orderBy: { createdAt: "desc" },
    });
    itemRows = itemOrders.map((o) => ({
      ...o,
      id: `item:${o.id}`,
      isGameItemOrder: true,
      game: { name: "Game Items", slug: "game-items" },
      product: { name: o.items.map((i) => i.name).join(", ") || "Game item order", amount: 0 },
      items: o.items.map((i) => ({ name: i.name, amount: 0, bonus: 0, quantity: i.quantity })),
      playerUid: o.buyerUsername,
      paymentMethod: o.paymentMethod,
      user: null,
    }));
    itemTotal = itemRows.length;
  }

  const normalized = [
    ...orders.map((o) => ({ ...o, isAccountOrder: false })),
    ...accountRows,
    ...itemRows,
  ]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const paged = includeMarketplace ? normalized.slice((page - 1) * perPage, page * perPage) : normalized;
  const combinedTotal = total + accountTotal + itemTotal;

  return NextResponse.json({
    orders: paged,
    total: combinedTotal,
    page,
    perPage,
    totalPages: Math.max(1, Math.ceil(combinedTotal / perPage)),
  });
}
