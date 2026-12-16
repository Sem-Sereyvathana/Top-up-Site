import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { writeAudit } from "@/lib/audit";
import { transitionGameItemOrder } from "@/lib/gameItemAdminTransition";
import { queueGroupReceiptIfComplete } from "@/lib/groupReceipt";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";

const updateSchema = z.object({
  status: z.enum(["DELIVERED", "REFUNDED"]),
  deliveryNote: z.string().optional(),
  failureReason: z.string().optional(),
});

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{  orderNumber: string  }> }
) {
  const { orderNumber } = await params;
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const order = await prisma.gameItemOrder.findUnique({
    where: { orderNumber: orderNumber },
    include: { items: true },
  });
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(order);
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

  const order = await prisma.gameItemOrder.findUnique({ where: { orderNumber: orderNumber } });
  if (!order) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const action = parsed.data.status;
  const result = await transitionGameItemOrder(orderNumber, action, parsed.data.deliveryNote || parsed.data.failureReason);
  if (result.kind === "not_found") return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (result.kind === "invalid_state") {
    return NextResponse.json({ error: `Only paid orders can be ${action.toLowerCase()}.`, status: result.status }, { status: 409 });
  }
  if (result.kind === "already_done") return NextResponse.json(result.order);

  if (action === "DELIVERED" && order.paymentGroupId) {
    await queueGroupReceiptIfComplete(order.paymentGroupId);
  }

  await writeAudit({
    action: `game-item-order.${action.toLowerCase()}`,
    targetType: "gameItemOrder",
    targetId: order.id,
    details: parsed.data,
  });

  return NextResponse.json(result.order);
}
