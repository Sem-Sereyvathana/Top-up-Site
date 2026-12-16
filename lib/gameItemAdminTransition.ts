import { prisma } from "@/lib/prisma";
import { commitGameItemStock, releaseGameItemStock } from "@/lib/marketplaceStock";
import { refundForOrder } from "./wallet";
import { notifyCustomerOrder } from "./customerTelegram";

export type GameItemManualAction = "DELIVERED" | "REFUNDED";

/**
 * Applies the only manual Game Item completion actions.
 *
 * PAID is the authoritative payment state and is displayed as Processing in
 * the admin work queue. Inventory is changed in the same transaction as the
 * terminal status transition. Repeating the same terminal action is a no-op.
 */
export async function transitionGameItemOrder(
  orderNumber: string,
  action: GameItemManualAction,
  note?: string,
) {
  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.gameItemOrder.findUnique({
      where: { orderNumber },
      include: { items: true },
    });
    if (!order) return { kind: "not_found" as const };

    if (order.status === action) {
      return { kind: "already_done" as const, order };
    }

    if (order.status !== "PAID") {
      return { kind: "invalid_state" as const, status: order.status };
    }

    if (action === "DELIVERED") {
      await commitGameItemStock(tx, order.items);
      const updated = await tx.gameItemOrder.update({
        where: { id: order.id },
        data: {
          status: "DELIVERED",
          deliveredAt: new Date(),
          ...(note !== undefined ? { deliveryNote: note } : {}),
        },
      });
      return { kind: "updated" as const, order: updated };
    }

    await releaseGameItemStock(tx, order.items);
    const updated = await tx.gameItemOrder.update({
      where: { id: order.id },
      data: {
        status: "REFUNDED",
        failureReason: note || "Refunded by admin",
      },
    });
    return { kind: "updated" as const, order: updated };
  });

  if (result.kind === "not_found") return result;
  if (result.kind === "invalid_state") return result;
  if (result.kind === "already_done") return result;

  if (action === "REFUNDED") {
    const refund = await refundForOrder(
      result.order.id,
      Math.round(result.order.amountUsd * 100),
      result.order.userId,
      note || `Game Item order ${result.order.orderNumber} refunded`,
    );
    await notifyCustomerOrder(result.order, "REFUNDED", `/order/items?number=${encodeURIComponent(result.order.orderNumber)}`);
    return { ...result, refund };
  }

  await notifyCustomerOrder(result.order, "COMPLETED", `/order/items?number=${encodeURIComponent(result.order.orderNumber)}`);
  return result;
}
