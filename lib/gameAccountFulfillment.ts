import { prisma } from "./prisma";
import { notifyTelegramTopic, escapeHtml } from "./telegram";
import { isDemoMode } from "./simMode";
import { queueGroupReceiptIfComplete } from "./groupReceipt";
import { notifyCustomerOrder } from "./customerTelegram";
import { NextResponse } from "next/server";
import { commitAccountStock, releaseAccountStock } from "./marketplaceStock";

// Webhook handling for Accounts marketplace orders — same pattern as
// gameItemFulfillment.ts. On a confirmed payment, inside the same
// transaction that marks the order PAID: unique-login accounts flip to
// sold = true (unchanged behaviour); multi-stock + Direct-delivery accounts
// have `quantity` real stock units (GameAccountStockItem) pulled out of
// their pool and assigned to this order's line, so every buyer gets their
// own login instead of everyone sharing one; multi-stock + Manual-delivery
// accounts keep the old behaviour of just decrementing the counter, since
// there's no auto-reveal to buyers to worry about there.
export async function handleGameAccountOrderWebhook(
  orderNumber: string,
  event: string,
  data: any,
  transactionId?: string
) {
  const order = await prisma.gameAccountOrder.findUnique({
    where: { orderNumber },
    include: {
      items: {
        include: { gameAccount: { select: { id: true, stockMode: true, deliveryMode: true } } },
      },
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (order.status !== "PENDING") {
    return NextResponse.json({ ok: true, skipped: true });
  }

  if (event === "payment.paid") {
    // Accounts have a single delivery mode: every paid order is DELIVERED
    // straight away. The login is already in our stock (GameAccount
    // .credentials for one-off accounts, GameAccountStockItem rows for
    // stacked ones), so there is nothing left for the admin to do. The
    // receipt reveals the credentials once the order is paid and delivered
    // (see GET /api/game-account-orders/:number).
    //
    // Amount + currency + transaction-id cross-checks (see the Top-up
    // webhook for the full rationale). On any mismatch: do NOT deliver,
    // do NOT silently fail — record the reason and alert the operator.
    const paidAmount = parseFloat(String(data.amount ?? "0"));
    const amountOk = Number.isFinite(paidAmount) && Math.abs(paidAmount - order.amountUsd) <= 0.01;
    const currency: string | undefined = data.currency;
    const currencyOk = !currency || currency.toUpperCase() === "USD";
    const txOk = !transactionId || !order.paymentRef || transactionId === order.paymentRef;

    if (!amountOk || !currencyOk || !txOk) {
      const reason = [
        !amountOk && `Amount mismatch: got ${paidAmount}, expected ${order.amountUsd}`,
        !currencyOk && `Currency mismatch: got ${currency}, expected USD`,
        !txOk && `Transaction ID mismatch: got ${transactionId}, stored ${order.paymentRef}`,
      ]
        .filter(Boolean)
        .join("; ");

      await prisma.gameAccountOrder.update({
        where: { id: order.id },
        data: { failureReason: `PAYMENT MISMATCH — ${reason}` },
      });

      await notifyTelegramTopic(
        "payment-review",
        `🚨 <b>Payment mismatch on Account order ${escapeHtml(order.orderNumber)}</b>\n` +
          `${escapeHtml(reason)}\n` +
          `Order NOT marked paid. Manual review required.`
      );

      console.error(`[webhook] Payment mismatch for ${order.orderNumber}: ${reason}`);
      return NextResponse.json({ error: "Payment mismatch" }, { status: 400 });
    }

    const now = new Date();
    const uniqueIds = order.items
      .filter((it) => it.gameAccount.stockMode !== "MULTI")
      .map((it) => it.gameAccountId);
    const multiItems = order.items.filter((it) => it.gameAccount.stockMode === "MULTI");

    try {
      await prisma.$transaction(async (tx) => {
        // Atomic claim (mirrors lib/fulfillment.ts): the `where` re-checks
        // status=PENDING inside the same transaction, so a duplicate/
        // concurrent delivery of this webhook updates 0 rows and aborts
        // here — before any stock is pulled or reserved twice for one
        // payment.
        const claimed = await tx.gameAccountOrder.updateMany({
          where: { id: order.id, status: "PENDING" },
          data: {
            status: "DELIVERED",
            paidAt: now,
            deliveredAt: now,
            ...(isDemoMode() ? { deliveryNote: "DEMO MODE — simulated handover, no real credentials were sent." } : {}),
            ...(transactionId ? { paymentRef: transactionId } : {}),
          },
        });
        if (claimed.count === 0) {
          throw new Error("ALREADY_CLAIMED");
        }

        if (uniqueIds.length) {
          // nothing left to sell, so it shouldn't keep showing as "Active"
          // in the admin table (see GET /api/admin/accounts, which now
          // hides sold+inactive accounts from the default list too).
          await tx.gameAccount.updateMany({
            where: { id: { in: uniqueIds } },
            data: { sold: true, active: false, reservedStock: { decrement: 1 } },
          });
        }

        for (const it of multiItems) {
          if (it.gameAccount.deliveryMode === "DIRECT") {
            // Claim `quantity` real units from this account's pool, oldest
            // first. If there aren't enough left (e.g. a race with another
            // order, or stock was never topped up), bail out of the whole
            // transaction rather than deliver a partial/duplicate login.
            const picked = await tx.gameAccountStockItem.findMany({
              where: { gameAccountId: it.gameAccountId, status: "AVAILABLE" },
              orderBy: { createdAt: "asc" },
              take: it.quantity,
              select: { id: true },
            });
            if (picked.length < it.quantity) {
              throw new Error(`INSUFFICIENT_STOCK:${it.title}`);
            }
            await tx.gameAccountStockItem.updateMany({
              where: { id: { in: picked.map((p) => p.id) } },
              data: { status: "ASSIGNED", orderItemId: it.id, assignedAt: now },
            });
          }
          await tx.gameAccount.update({
            where: { id: it.gameAccountId },
            data: { stock: { decrement: it.quantity } },
          });
          await tx.gameAccount.updateMany({
            where: { id: it.gameAccountId, reservedStock: { gte: it.quantity } },
            data: { reservedStock: { decrement: it.quantity } },
          });
        }
      });
    } catch (err: any) {
      const msg = String(err?.message || "");
      if (msg === "ALREADY_CLAIMED") {
        return NextResponse.json({ ok: true, skipped: true });
      }
      if (msg.startsWith("INSUFFICIENT_STOCK:")) {
        const title = msg.split(":").slice(1).join(":");
        await prisma.gameAccountOrder.update({
          where: { id: order.id },
          data: { status: "FAILED", failureReason: `Out of stock: ${title}` },
        });
        await notifyTelegramTopic(
          "reports",
          `🚨 <b>Account order out of stock</b>\n` +
            `<b>#${escapeHtml(order.orderNumber)}</b>\n${escapeHtml(title)}\n` +
            `Payment was received but there wasn't enough stock to deliver. Refund the buyer or top up stock and resolve manually.`
        );
        return NextResponse.json({ error: "Out of stock" }, { status: 409 });
      }
      throw err;
    }

    // Account orders complete at payment (stock is handed over in the same
    // transaction above) — so a combined checkout may now be fully complete.
    if (order.paymentGroupId) {
      await queueGroupReceiptIfComplete(order.paymentGroupId);
    }
    await notifyCustomerOrder(order, "COMPLETED", `/order/accounts?number=${encodeURIComponent(order.orderNumber)}`);
    // Only failures above notify the Reports topic.
  } else if (event === "payment.expired" || event === "payment.failed") {
    await prisma.$transaction(async (tx) => {
      const current = await tx.gameAccountOrder.findUnique({ where: { id: order.id }, include: { items: true } });
      if (current?.status === "PENDING") {
        await releaseAccountStock(tx, current.items);
        await tx.gameAccountOrder.update({ where: { id: order.id }, data: { status: "FAILED", failureReason: `KHPay: ${event}` } });
      }
    });
  }

  return NextResponse.json({ ok: true });
}
