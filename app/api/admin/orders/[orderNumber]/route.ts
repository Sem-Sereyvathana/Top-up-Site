import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { writeAudit } from "@/lib/audit";
import { notifyTelegramTopic, escapeHtml } from "@/lib/telegram";
import { queueTopupReceipt } from "@/lib/receipt";
import { queueGroupReceiptIfComplete } from "@/lib/groupReceipt";
import { awardPointsForOrder, refundRedeemedPointsForOrder } from "@/lib/loyalty";
import { decrementStockForOrder, restoreStockForOrder } from "@/lib/stock";
import { refundOrderToWallet } from "@/lib/wallet";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { transitionGameItemOrder } from "@/lib/gameItemAdminTransition";
import { notifyCustomerOrder } from "@/lib/customerTelegram";

const updateSchema = z.object({
  status: z.enum([
    "PENDING",
    "PAID",
    "PROCESSING",
    "DELIVERED",
    "FAILED",
    "REFUNDED",
    "CANCELLED",
  ]).optional(),
  deliveryNote: z.string().optional(),
  failureReason: z.string().optional(),
});

// Status is a workflow, not an arbitrary admin-editable field. In particular,
// never let a pending/unpaid order be delivered or refunded as if payment had
// cleared. Repeated writes to the same status remain idempotent.
const TOPUP_TRANSITIONS: Record<string, Set<string>> = {
  PENDING: new Set(["PENDING", "FAILED", "CANCELLED"]),
  PAID: new Set(["PAID", "PROCESSING", "DELIVERED", "FAILED", "REFUNDED", "CANCELLED"]),
  PROCESSING: new Set(["PROCESSING", "DELIVERED", "FAILED", "REFUNDED", "CANCELLED"]),
  DELIVERED: new Set(["DELIVERED"]),
  FAILED: new Set(["FAILED", "REFUNDED"]),
  REFUNDED: new Set(["REFUNDED"]),
  CANCELLED: new Set(["CANCELLED", "REFUNDED"]),
};

function invalidTransition(current: string, next: string | undefined) {
  return !!next && !TOPUP_TRANSITIONS[current]?.has(next);
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{  orderNumber: string  }> }
) {
  const { orderNumber } = await params;
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const order = await prisma.order.findUnique({
    where: { orderNumber: orderNumber },
    include: {
      game: true,
      product: true,
      // Only present for multi-package cart orders (Roblox) — see
      // TopUpForm's cart mode / app/api/orders/route.ts.
      items: true,
    },
  });
  if (order) return NextResponse.json(order);

  // This response is a broad admin order projection. Do not fetch account
  // credentials here: plaintext logins belong only in the owner-scoped reveal
  // flow, not in an order detail payload that can be copied or logged.
  const account = await prisma.gameAccountOrder.findUnique({
    where: { orderNumber },
    include: { items: { include: { gameAccount: { select: { title: true } } } } },
  });
  if (account) {
    return NextResponse.json({
      ...account,
      game: { name: "Accounts" },
      product: { name: account.items.map((item) => item.title).join(", ") || "Account order" },
      playerUid: account.customerContact || "—",
      items: account.items.map((item) => ({ id: item.id, name: item.title, amount: 0, quantity: item.quantity })),
    });
  }

  const item = await prisma.gameItemOrder.findUnique({
    where: { orderNumber },
    include: { items: true },
  });
  if (item) {
    return NextResponse.json({
      ...item,
      game: { name: "Game Items" },
      product: { name: item.items.map((line) => line.name).join(", ") || "Game item order" },
      playerUid: item.buyerUsername,
      items: item.items.map((line) => ({ id: line.id, name: line.name, amount: 0, quantity: line.quantity })),
    });
  }
  return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{  orderNumber: string  }> }
) {
  const { orderNumber } = await params;
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => ({}));
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { orderNumber: orderNumber },
  });
  if (!order) {
    const account = await prisma.gameAccountOrder.findUnique({ where: { orderNumber } });
    if (account) {
      // Account fulfillment is payment-webhook controlled: changing status in
      // this generic route could bypass stock assignment and credential
      // handover. Admins may still annotate the order for support/audit.
      if (parsed.data.status) {
        return NextResponse.json({ error: "Account order status is controlled by payment fulfillment." }, { status: 409 });
      }
      const data = {
        ...(parsed.data.deliveryNote !== undefined ? { deliveryNote: parsed.data.deliveryNote } : {}),
        ...(parsed.data.failureReason !== undefined ? { failureReason: parsed.data.failureReason } : {}),
      };
      const updated = await prisma.gameAccountOrder.update({ where: { id: account.id }, data });
      await writeAudit({ action: "game-account-order.update", targetType: "gameAccountOrder", targetId: account.id, details: data });
      return NextResponse.json(updated);
    }

    const item = await prisma.gameItemOrder.findUnique({ where: { orderNumber } });
    if (item) {
      if (parsed.data.status !== "DELIVERED" && parsed.data.status !== "REFUNDED") {
        return NextResponse.json({ error: "Game Item orders can only be delivered or refunded from this page." }, { status: 400 });
      }
      const result = await transitionGameItemOrder(orderNumber, parsed.data.status, parsed.data.deliveryNote || parsed.data.failureReason);
      if (result.kind === "invalid_state") return NextResponse.json({ error: `Only paid orders can be completed.`, status: result.status }, { status: 409 });
      if (result.kind === "not_found") return NextResponse.json({ error: "Not found" }, { status: 404 });
      if (result.kind === "already_done") return NextResponse.json(result.order);
      if (parsed.data.status === "DELIVERED" && item.paymentGroupId) await queueGroupReceiptIfComplete(item.paymentGroupId);
      await writeAudit({ action: `game-item-order.${parsed.data.status.toLowerCase()}`, targetType: "gameItemOrder", targetId: item.id, details: parsed.data });
      return NextResponse.json(result.order);
    }

    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const nextStatus = parsed.data.status;
  if (invalidTransition(order.status, nextStatus)) {
    return NextResponse.json({ error: `Order cannot transition from ${order.status} to ${nextStatus}.` }, { status: 409 });
  }
  // Delivery is a fulfillment action, never a way to bypass payment.
  if (nextStatus === "DELIVERED" && !["PAID", "PROCESSING", "DELIVERED"].includes(order.status)) {
    return NextResponse.json({ error: "Only paid or processing orders can be delivered." }, { status: 409 });
  }

  const data: any = { ...parsed.data };
  if (parsed.data.status === "DELIVERED" && !order.deliveredAt) {
    data.deliveredAt = new Date();
  }
  if (parsed.data.status === "PAID" && !order.paidAt) {
    data.paidAt = new Date();
  }

  const updated = await prisma.order.update({
    where: { id: order.id },
    data,
  });

  // Stock counters are decremented with a guard so they never go negative;
  // if the units were already gone, flag it on the order (without clobbering
  // a note the admin typed in this same request).
  const flagStockProblem = async (problem: string | null) => {
    if (!problem || parsed.data.deliveryNote) return;
    await prisma.order.update({
      where: { id: order.id },
      data: { deliveryNote: `PAID but stock problem: ${problem}. Deliver manually or refund.` },
    });
  };

  if (parsed.data.status === "PAID") {
    await awardPointsForOrder(order.id);
    await flagStockProblem(await decrementStockForOrder(order.id));
    // No receipt here: PAID only means the money arrived. The public receipt
    // posts when the order is DELIVERED (below, or automatically from
    // lib/fulfillment.ts for supplier-delivered orders).
  } else if (parsed.data.status === "DELIVERED") {
    // Some orders (e.g. manually top-up games like Roblox) get marked
    // DELIVERED directly without ever passing through an explicit PAID
    // step — decrementStockForOrder is idempotent (guarded by the
    // `stockDecremented` flag) so it's safe to call here too.
    await awardPointsForOrder(order.id);
    await flagStockProblem(await decrementStockForOrder(order.id));
    // The order is COMPLETE — this is the moment its proof receipt posts
    // (the dedupe key keeps it to one post per order). A group child sends
    // nothing itself; the group's one receipt fires once every child is
    // complete.
    await queueTopupReceipt(order.id);
    await notifyCustomerOrder(
      order,
      "COMPLETED",
      `/order?number=${encodeURIComponent(order.orderNumber)}`
    );
    if (order.paymentGroupId) {
      await queueGroupReceiptIfComplete(order.paymentGroupId);
    }
  } else if (
    parsed.data.status === "FAILED" ||
    parsed.data.status === "CANCELLED" ||
    parsed.data.status === "REFUNDED"
  ) {
    await refundRedeemedPointsForOrder(order.id);
    await restoreStockForOrder(order.id);
    // Money the customer actually paid returns to their wallet (idempotent
    // per order — repeated status flips can't double-refund).
    await refundOrderToWallet(order);
    if (parsed.data.status === "REFUNDED") {
      await notifyCustomerOrder(order, "REFUNDED", `/order?number=${encodeURIComponent(order.orderNumber)}`);
    }
  }

  if (parsed.data.status && parsed.data.status !== order.status) {
    await writeAudit({
      action: `order.status.${parsed.data.status.toLowerCase()}`,
      targetType: "order",
      targetId: order.orderNumber,
      details: `${order.status} â†’ ${parsed.data.status}`,
    });
    if ((parsed.data.status === "DELIVERED" || parsed.data.status === "PAID") &&
        (order.gameId && (await prisma.game.findUnique({ where: { id: order.gameId }, select: { slug: true } }))?.slug === "robux-send" ||
         order.gameId && (await prisma.game.findUnique({ where: { id: order.gameId }, select: { slug: true } }))?.slug === "robux-quick-login")) {
      await notifyTelegramTopic(
        "orders",
        `✅ <b>Manual order ${escapeHtml(parsed.data.status)}</b>\n` +
          `#${escapeHtml(order.orderNumber)} — $${order.amountUsd.toFixed(2)}\n` +
          `UID: <code>${escapeHtml(order.playerUid)}</code>`
      );
    }
  } else if (parsed.data.deliveryNote || parsed.data.failureReason) {
    await writeAudit({
      action: "order.note",
      targetType: "order",
      targetId: order.orderNumber,
      details: parsed.data.deliveryNote || parsed.data.failureReason,
    });
  }

  return NextResponse.json(updated);
}
