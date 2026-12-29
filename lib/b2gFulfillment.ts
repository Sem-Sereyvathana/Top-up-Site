// Bay2Game dispatch — the top-up fulfillment lane for games whose
// Game.supplierSlug is a Bay2Game game_code (the catalog sync wrote these).
//
// Safety rules mirror lib/fazercards.ts:
//   * every purchase carries a deterministic `reference` (their idempotency
//     key): site prefix + order number + part index. Retrying the same order
//     replays the same reference — Bay2Game never buys twice for it.
//   * "definitely did not charge us" (insufficient balance, invalid product)
//     is a hard failure -> order parked at PAID + alert.
//   * "not sure" (timeout, 5xx, network) is NEVER a failure — the order keeps
//     waiting and is re-checked with the same reference.
//
// This module never throws (callers treat exceptions as "keep waiting").
import { prisma } from "./prisma";
import {
  isBay2GameConfigured, b2gCreateOrder, b2gCheckOrder, classifyB2gError, B2gError,
} from "./bay2game";
import { notifyTelegramTopic, escapeHtml } from "./telegram";
import { queueTopupReceipt } from "./receipt";
import { notifyCustomerOrder } from "./customerTelegram";
import { refundOrderToWallet } from "./wallet";
import { b2gKnownCodes } from "./b2gSuppliers";

// Which supplier lane a game rides on — shared with fulfillment + watcher.
export function isBay2GameSupplier(supplierSlug: string | null | undefined): boolean {
  return !!supplierSlug && b2gKnownCodes().has(supplierSlug);
}

export const B2G_KEY_PREFIX = (process.env.B2G_KEY_PREFIX || "site").trim();

// Zone/server is only meaningful for games that show the second field
// (MLBB, Magic Chess, etc.). Bay2Game accepts it as an optional param.
// Reuse the site's existing gameIdConfig knowledge: if the game's TopUpForm
// collects a serverId, the order row already carries it.

type PackLine = { supplierOfferId: string | null; quantity: number };

export function b2gPackLinesFor(
  order: { product: { supplierOfferId: string | null }; items?: { productId: string; quantity: number }[] },
  productsById: Map<string, { supplierOfferId: string | null }>
): PackLine[] {
  if (order.items && order.items.length > 0) {
    return order.items.map((it) => ({
      supplierOfferId: productsById.get(it.productId)?.supplierOfferId ?? null,
      quantity: it.quantity,
    }));
  }
  return [{ supplierOfferId: order.product.supplierOfferId, quantity: 1 }];
}

export type B2gOutcome =
  | { state: "delivered"; refs: string[]; delivered: number; total: number }
  | { state: "wait"; refs: string[]; noFunds: boolean }
  | { state: "failed"; refs: string[]; reason: string; delivered: number; total: number };

async function alertB2gProblem(orderNumber: string, uid: string, reason: string) {
  await notifyTelegramTopic(
    "reports",
    `⚠️ <b>Bay2Game top-up needs attention</b>\n` +
      `<b>#${escapeHtml(orderNumber)}</b>\n` +
      `UID: <code>${escapeHtml(uid)}</code>\n` +
      `${escapeHtml(reason)}`
  ).catch(() => {});
}

/** Place (or resume) one order's Bay2Game purchases. Never throws. */
export async function runB2gParts(
  order: {
    orderNumber: string;
    playerUid: string;
    serverId: string | null;
    product: { supplierOfferId: string | null };
    items?: { productId: string; quantity: number }[];
  },
  productsById: Map<string, { supplierOfferId: string | null }>
): Promise<B2gOutcome> {
  const lines = b2gPackLinesFor(order, productsById);
  // Expand lines into individual purchases (each pack x quantity = one
  // create_order call with its own reference).
  // A supplierOfferId may be a combo spec ("CODE+CODE+2xCODE") — expand it
  // into its constituent codes, mirroring lib/fazercards.ts parseOffers().
  const parts: { productCode: string; refIndex: number }[] = [];
  for (const line of lines) {
    if (!line.supplierOfferId) {
      return { state: "failed", refs: [], reason: "One of the selected packages has no supplier offer.", delivered: 0, total: 0 };
    }
    const codes: string[] = [];
    for (const token of line.supplierOfferId.split("+")) {
      const m = /^\s*(?:(\d+)\s*x\s+)?([A-Za-z0-9_&'(): .-]+)\s*$/.exec(token);
      if (!m) {
        return { state: "failed", refs: [], reason: `Bad combo offer spec "${line.supplierOfferId}".`, delivered: 0, total: 0 };
      }
      for (let i = 0; i < Number(m[1] || 1); i++) codes.push(m[2].trim());
    }
    for (const code of codes) {
      for (let q = 0; q < line.quantity; q++) {
        parts.push({ productCode: code, refIndex: parts.length });
      }
    }
  }

  const refs: string[] = [];
  let delivered = 0;
  for (const part of parts) {
    const reference = `${B2G_KEY_PREFIX}-${order.orderNumber}-p${part.refIndex}`;
    try {
      const res = await b2gCreateOrder({
        productCode: part.productCode,
        gameUserId: order.playerUid,
        gameZoneId: order.serverId || null,
        reference,
      });
      refs.push(res.reference);
      if (res.status === "success") {
        delivered++;
        continue;
      }
      if (res.status === "failed") {
        return { state: "failed", refs, reason: "Supplier rejected the order", delivered, total: parts.length };
      }
      // pending: treat as wait; check_order completes it later
      return { state: "wait", refs, noFunds: false };
    } catch (err) {
      const kind = classifyB2gError(err);
      if (kind === "nofunds") return { state: "wait", refs, noFunds: true };
      if (kind === "ambiguous") return { state: "wait", refs, noFunds: false };
      return {
        state: "failed",
        refs,
        reason: String(err instanceof B2gError ? err.message : err).slice(0, 200),
        delivered,
        total: parts.length,
      };
    }
  }
  return { state: "delivered", refs, delivered, total: parts.length };
}

/** Poll every pending Bay2Game reference on an order; flips to DELIVERED/PAID. Never throws. */
export async function pollB2gOrder(order: {
  id: string;
  status: string;
  supplierOrderNumber: string | null;
  orderNumber: string;
  playerUid: string;
  userId: string | null;
}): Promise<void> {
  if (!order.supplierOrderNumber) return;
  const refs = order.supplierOrderNumber.split(",").filter(Boolean);
  let allDone = refs.length > 0;
  let anyFailed: string | null = null;
  for (const ref of refs) {
    try {
      const res = await b2gCheckOrder(ref);
      if (res.status === "failed") { anyFailed = `Bay2Game order ${ref} failed`; allDone = false; break; }
      if (res.status !== "success") allDone = false;
    } catch {
      allDone = false; // transient — keep waiting
    }
  }
  if (allDone) {
    const moved = await prisma.order.updateMany({
      where: { id: order.id, status: "PROCESSING", supplierOrderNumber: order.supplierOrderNumber },
      data: { status: "DELIVERED", deliveredAt: new Date(), deliveryNote: `Auto top-up delivered (Bay2Game ${refs.join(", ")})` },
    });
    if (moved.count > 0) {
      await queueTopupReceipt(order.id);
      await notifyCustomerOrder(order as any, "COMPLETED", `/order?number=${encodeURIComponent(order.orderNumber)}`);
    }
    return;
  }
  if (anyFailed) {
    await prisma.order.updateMany({
      where: { id: order.id, status: "PROCESSING" },
      data: { status: "PAID", failureReason: anyFailed.slice(0, 200) },
    });
    await alertB2gProblem(order.orderNumber, order.playerUid, anyFailed);
  }
}

/** Entry point called from fulfillment + order sync. Never throws. */
export async function dispatchToBay2Game(orderId: string): Promise<void> {
  try {
    if (!isBay2GameConfigured()) return;
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { game: true, product: true, items: { select: { productId: true, quantity: true } } },
    });
    if (!order || order.status !== "PROCESSING") return;
    if (!order.game.supplierSlug) return;
    if (!order.product.supplierOfferId && (!order.items || order.items.length === 0)) return;

    // Resume path: references already stored -> just poll status.
    if (order.supplierOrderNumber) {
      await pollB2gOrder({
        id: order.id,
        status: order.status,
        supplierOrderNumber: order.supplierOrderNumber,
        orderNumber: order.orderNumber,
        playerUid: order.playerUid,
        userId: order.userId,
      });
      return;
    }

    // Resolve cart lines' product codes.
    let productsById = new Map<string, { supplierOfferId: string | null }>([[order.product.id, order.product]]);
    if (order.items && order.items.length > 0) {
      const found = await prisma.product.findMany({
        where: { id: { in: order.items.map((it) => it.productId) } },
        select: { id: true, supplierOfferId: true },
      });
      productsById = new Map(found.map((p) => [p.id, p]));
    }

    const out = await runB2gParts(
      {
        orderNumber: order.orderNumber,
        playerUid: order.playerUid,
        serverId: order.serverId,
        product: order.product,
        items: order.items,
      },
      productsById
    );

    if (out.state === "delivered") {
      const moved = await prisma.order.updateMany({
        where: { id: order.id, status: "PROCESSING" },
        data: {
          status: "DELIVERED",
          deliveredAt: new Date(),
          supplierOrderNumber: out.refs.join(","),
          deliveryNote: `Auto top-up delivered (Bay2Game ${out.refs.join(", ")})`,
        },
      });
      if (moved.count > 0) {
        await queueTopupReceipt(order.id);
        await notifyCustomerOrder(order, "COMPLETED", `/order?number=${encodeURIComponent(order.orderNumber)}`);
      }
      return;
    }

    if (out.state === "failed") {
      const partial = out.delivered > 0;
      const reason = partial
        ? `PARTIAL: ${out.delivered} of ${out.total} Bay2Game orders delivered, then: ${out.reason}. Do NOT refund in full — finish the rest manually or refund the difference.`
        : `Auto top-up failed: ${out.reason}. Top up manually or refund the customer.`;
      const moved = await prisma.order.updateMany({
        where: { id: order.id, status: "PROCESSING" },
        data: { status: "PAID", failureReason: reason, supplierOrderNumber: out.refs.join(",") || null },
      });
      if (moved.count > 0) {
        await alertB2gProblem(order.orderNumber, order.playerUid, reason);
        if (!partial && order.paymentMethod === "WALLET") {
          const refunded = await refundOrderToWallet(order);
          if (refunded) {
            await notifyCustomerOrder(order, "REFUNDED", `/order?number=${encodeURIComponent(order.orderNumber)}`);
          }
        }
      }
      return;
    }

    // wait: persist the references so later polls reuse them (idempotency)
    if (out.refs.length && out.refs.join(",") !== order.supplierOrderNumber) {
      await prisma.order.updateMany({
        where: { id: order.id, status: "PROCESSING" },
        data: { supplierOrderNumber: out.refs.join(",") },
      });
    }
    if (out.noFunds) {
      const note = "Bay2Game balance too low — waiting, will retry automatically once topped up.";
      if (order.deliveryNote !== note) {
        await prisma.order.updateMany({ where: { id: order.id, status: "PROCESSING" }, data: { deliveryNote: note } });
        await notifyTelegramTopic(
          "reports",
          `🚨 <b>Bay2Game balance too low</b>\n<b>#${escapeHtml(order.orderNumber)}</b> is waiting. Please top up your Bay2Game balance.`
        ).catch(() => {});
      }
    }
  } catch (err) {
    console.error("[bay2game] dispatch failed", err);
  }
}
