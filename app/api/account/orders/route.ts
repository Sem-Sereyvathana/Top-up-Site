import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { getCurrentUser } from "@/lib/userAuth";
import { checkRateLimit } from "@/lib/rateLimit";
import { getClientIp } from "@/lib/clientIp";
import { NextRequest, NextResponse } from "next/server";

const VISIBLE_TO_USER = ["PAID", "PROCESSING", "DELIVERED", "REFUNDED", "FAILED", "CANCELLED"];
const TYPES = ["ALL", "TOPUP", "GAME_ITEM", "GAME_ACCOUNT", "GROUP"] as const;

type HistoryType = (typeof TYPES)[number];

export async function GET(req: NextRequest) {
  const session = await getCurrentUser();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // History reads four tables and sorts in memory — cheap for one user but
  // worth a floor under a flood. Keyed by account (the caller is signed in),
  // with an IP fallback. Generous: paging through history stays smooth.
  const ip = getClientIp(req);
  if (
    !(await checkRateLimit(`history:user:${session.userId}`, 120, 60 * 1000)) ||
    !(await checkRateLimit(`history:ip:${ip}`, 240, 60 * 1000))
  ) {
    return NextResponse.json({ error: "Too many requests. Please slow down." }, { status: 429 });
  }

  const page = Math.max(1, Number(req.nextUrl.searchParams.get("page") || "1"));
  const limit = Math.min(20, Math.max(1, Number(req.nextUrl.searchParams.get("limit") || "6")));
  const type = (req.nextUrl.searchParams.get("type") || "ALL") as HistoryType;
  const selected = TYPES.includes(type) ? type : "ALL";
  const take = page * limit;

  const [topups, items, accounts, groups] = await Promise.all([
    selected === "ALL" || selected === "TOPUP" ? prisma.order.findMany({
      where: { userId: session.userId, status: { in: VISIBLE_TO_USER }, paymentGroupId: null },
      orderBy: { createdAt: "desc" }, take,
      select: {
        orderNumber: true, status: true, amountUsd: true, createdAt: true, failureReason: true,
        game: { select: { name: true, imageUrl: true } },
        product: { select: { name: true, imageUrl: true } },
        items: { select: { name: true, quantity: true } },
      },
    }) : [],
    selected === "ALL" || selected === "GAME_ITEM" ? prisma.gameItemOrder.findMany({
      where: { userId: session.userId, status: { in: VISIBLE_TO_USER }, paymentGroupId: null },
      orderBy: { createdAt: "desc" }, take,
      select: { orderNumber: true, status: true, amountUsd: true, createdAt: true, failureReason: true, items: { select: { name: true, quantity: true } } },
    }) : [],
    selected === "ALL" || selected === "GAME_ACCOUNT" ? prisma.gameAccountOrder.findMany({
      where: { userId: session.userId, status: { in: VISIBLE_TO_USER }, paymentGroupId: null },
      orderBy: { createdAt: "desc" }, take,
      select: { orderNumber: true, status: true, amountUsd: true, createdAt: true, failureReason: true, items: { select: { title: true, quantity: true } } },
    }) : [],
    selected === "ALL" || selected === "GROUP" ? prisma.paymentGroup.findMany({
      where: { userId: session.userId, status: { in: VISIBLE_TO_USER } },
      orderBy: { createdAt: "desc" }, take,
      select: { id: true, orderNumber: true, status: true, amountUsd: true, createdAt: true },
    }) : [],
  ]);

  const groupIds = groups.map((g) => g.id);
  const [groupItems, groupAccounts] = groupIds.length > 0 ? await Promise.all([
    prisma.gameItemOrder.findMany({ where: { paymentGroupId: { in: groupIds } }, select: { paymentGroupId: true, items: { select: { name: true, quantity: true } } } }),
    prisma.gameAccountOrder.findMany({ where: { paymentGroupId: { in: groupIds } }, select: { paymentGroupId: true, items: { select: { title: true, quantity: true } } } }),
  ]) : [[], []];

  const itemsByGroup = new Map<string, string[]>();
  for (const order of groupItems) if (order.paymentGroupId) itemsByGroup.set(order.paymentGroupId, [...(itemsByGroup.get(order.paymentGroupId) || []), order.items.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ""}`).join(", ")]);
  const accountsByGroup = new Map<string, string[]>();
  for (const order of groupAccounts) if (order.paymentGroupId) accountsByGroup.set(order.paymentGroupId, [...(accountsByGroup.get(order.paymentGroupId) || []), order.items.map((i) => `${i.title}${i.quantity > 1 ? ` ×${i.quantity}` : ""}`).join(", ")]);

  const reasonFor = (reason: string | null, status: string) => {
    if (status === "REFUNDED" || reason?.toLowerCase().includes("refunded")) return "Refunded to wallet";
    if (reason?.toLowerCase().includes("region mismatch")) return "Package did not match the account region";
    if (status === "FAILED") return "Payment failed";
    if (status === "CANCELLED") return "Order cancelled";
    return null;
  };

  const orders = [
    ...topups.map((o) => ({ type: "TOPUP" as const, orderNumber: o.orderNumber, status: o.status, title: o.items.length ? o.items.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ""}`).join(", ") : o.product?.name || "Top-up", subtitle: o.game?.name ?? null, imageUrl: o.product?.imageUrl || o.game?.imageUrl || null, amountUsd: o.amountUsd, createdAt: o.createdAt, reason: reasonFor(o.failureReason, o.status), viewHref: `/order?number=${o.orderNumber}` })),
    ...items.map((o) => ({ type: "GAME_ITEM" as const, orderNumber: o.orderNumber, status: o.status, title: o.items.map((i) => `${i.name}${i.quantity > 1 ? ` ×${i.quantity}` : ""}`).join(", "), subtitle: "Game Items", imageUrl: null, amountUsd: o.amountUsd, createdAt: o.createdAt, reason: reasonFor(o.failureReason, o.status), viewHref: `/order/items?number=${o.orderNumber}&from=history` })),
    ...accounts.map((o) => ({ type: "GAME_ACCOUNT" as const, orderNumber: o.orderNumber, status: o.status, title: o.items.map((i) => `${i.title}${i.quantity > 1 ? ` ×${i.quantity}` : ""}`).join(", "), subtitle: "Account", imageUrl: null, amountUsd: o.amountUsd, createdAt: o.createdAt, reason: reasonFor(o.failureReason, o.status), viewHref: `/order/accounts?number=${o.orderNumber}&from=history` })),
    ...groups.map((g) => ({ type: "GROUP" as const, orderNumber: g.orderNumber, status: g.status, title: [...(itemsByGroup.get(g.id) || []), ...(accountsByGroup.get(g.id) || [])].filter(Boolean).join(" + ") || "Cart order", subtitle: "Cart order", imageUrl: null, amountUsd: g.amountUsd, createdAt: g.createdAt, reason: reasonFor(null, g.status), viewHref: `/order/group?number=${g.orderNumber}&from=history` })),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const pageOrders = orders.slice((page - 1) * limit, page * limit);
  return NextResponse.json({ orders: pageOrders, page, limit, hasMore: orders.length > page * limit });
}
