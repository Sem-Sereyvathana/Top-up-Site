import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export async function getPointsSettings() {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } });
  return {
    pointsPerProfitUsd: settings?.pointsPerUsd ?? 20,
    pointsRedeemRate: settings?.pointsRedeemRate ?? 100,
    minRedeemPoints: settings?.minRedeemPoints ?? 100,
  };
}

export async function pointsToUsd(points: number): Promise<number> {
  const { pointsRedeemRate } = await getPointsSettings();
  if (pointsRedeemRate <= 0) return 0;
  return Number(new Prisma.Decimal(points.toString()).div(pointsRedeemRate).toDecimalPlaces(2));
}

function decimalPoints(value: number): number {
  return Number(new Prisma.Decimal(value.toString()).toDecimalPlaces(2));
}

/** Award profit-based points once an order is actually delivered. */
export async function awardPointsForOrder(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || !order.userId || order.status !== "DELIVERED") return;

  const claimed = await prisma.order.updateMany({
    where: { id: orderId, pointsAwarded: false, status: "DELIVERED" },
    data: { pointsAwarded: true },
  });
  if (claimed.count === 0) return;

  // Reseller discounts apply only to Robux Send / Quick Log-In. Those orders
  // do not earn loyalty points; regular games earn from their actual paid total.
  if (order.isResellerOrder && (order.productId || order.normalPriceUsd !== null)) {
    const product = await prisma.product.findUnique({ where: { id: order.productId }, select: { game: { select: { slug: true } } } });
    if (product?.game.slug === "robux-send" || product?.game.slug === "quick-login") return;
  }

  if (order.costUsd === null || order.costUsd === undefined) return;
  const { pointsPerProfitUsd } = await getPointsSettings();
  const paid = new Prisma.Decimal(order.amountUsd.toString());
  const cost = new Prisma.Decimal(order.costUsd.toString());
  const earned = decimalPoints(Number(Prisma.Decimal.max(paid.minus(cost), 0).mul(pointsPerProfitUsd)));
  if (earned <= 0) return;

  await prisma.$transaction([
    prisma.user.update({ where: { id: order.userId }, data: { points: { increment: earned } } }),
    prisma.pointsLedger.create({ data: { userId: order.userId, orderId: order.id, type: "EARN", points: earned, note: `Order ${order.orderNumber}` } }),
    prisma.order.update({ where: { id: order.id }, data: { pointsEarned: earned } }),
  ]);
}

export async function refundRedeemedPointsForOrder(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order || !order.userId || new Prisma.Decimal(order.pointsRedeemed.toString()).lte(0)) return;

  try {
    await prisma.$transaction(async (tx) => {
      const existingRefund = await tx.pointsLedger.findFirst({ where: { orderId: order.id, type: "REFUND" } });
      if (existingRefund) return;
      const points = decimalPoints(order.pointsRedeemed);
      await tx.user.update({ where: { id: order.userId! }, data: { points: { increment: points } } });
      await tx.pointsLedger.create({ data: { userId: order.userId!, orderId: order.id, type: "REFUND", points, note: `Refund for ${order.orderNumber}` } });
    }, { isolationLevel: "Serializable" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/serializ|conflict|deadlock/i.test(msg)) throw err;
  }
}
