// Combined-checkout receipt gating.
//
// Lives in its own module (not lib/paymentGroup.ts) to avoid an import
// cycle: paymentGroup → gameAccountFulfillment → paymentGroup. Everything
// here only touches prisma + receipt, so it can be imported from any
// delivery path safely.

import { prisma } from "./prisma";
import { queueGroupReceipt } from "./receipt";

/**
 * Queue the group's single receipt once ALL its children are complete.
 *
 * "Complete" means every top-up child is DELIVERED and every Game Items /
 * Accounts child is DELIVERED too. Until then this does nothing — whichever
 * path finishes the last child calls it again. Idempotent (the receipt's
 * dedupe key keeps it to one post per group).
 *
 * Never throws; a receipt must never affect an order.
 */
export async function queueGroupReceiptIfComplete(groupId: string): Promise<void> {
  try {
    const [topup, items, accounts] = await Promise.all([
      prisma.order.findMany({
        where: { paymentGroupId: groupId },
        select: { status: true },
      }),
      prisma.gameItemOrder.findMany({
        where: { paymentGroupId: groupId },
        select: { status: true },
      }),
      prisma.gameAccountOrder.findMany({
        where: { paymentGroupId: groupId },
        select: { status: true },
      }),
    ]);

    const all = [
      ...topup.map((o) => o.status),
      ...items.map((o) => o.status),
      ...accounts.map((o) => o.status),
    ];
    if (all.length === 0) return;
    if (!all.every((s) => s === "DELIVERED")) return;

    await queueGroupReceipt(groupId);
  } catch (err) {
    console.warn("[paymentGroup] receipt check failed:", err);
  }
}
