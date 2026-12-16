import { Prisma } from "@prisma/client";

// Marketplace inventory is reserved before payment so concurrent checkouts cannot
// sell the same finite item/account. The caller must run these helpers inside a
// Prisma transaction. UNLIMITED items do not participate.

type Tx = Prisma.TransactionClient;

type Line = { id: string; quantity: number };

export async function reserveGameItemStock(tx: Tx, lines: Line[]) {
  for (const line of lines) {
    const rows = await tx.$queryRaw<{ id: string; stockMode: string; stock: number; reservedStock: number; soldOut: boolean; active: boolean }[]>(Prisma.sql`
      SELECT id, "stockMode", stock, "reservedStock", "soldOut", active
      FROM "GameItem" WHERE id = ${line.id} FOR UPDATE
    `);
    const item = rows[0];
    if (!item || !item.active || item.soldOut) throw new Error("ITEM_UNAVAILABLE");
    if (item.stockMode === "LIMITED") {
      const available = item.stock - item.reservedStock;
      if (available < line.quantity) throw new Error("ITEM_STOCK_INSUFFICIENT");
      await tx.gameItem.update({ where: { id: line.id }, data: { reservedStock: { increment: line.quantity } } });
    }
  }
}

export async function reserveAccountStock(tx: Tx, lines: Line[]) {
  for (const line of lines) {
    const rows = await tx.$queryRaw<{ id: string; stockMode: string; stock: number; reservedStock: number; sold: boolean; active: boolean; archived: boolean }[]>(Prisma.sql`
      SELECT id, "stockMode", stock, "reservedStock", sold, active, archived
      FROM "GameAccount" WHERE id = ${line.id} FOR UPDATE
    `);
    const account = rows[0];
    if (!account || !account.active || account.archived || account.sold) throw new Error("ACCOUNT_UNAVAILABLE");
    if (account.stockMode === "MULTI") {
      if (account.stock - account.reservedStock < line.quantity) throw new Error("ACCOUNT_STOCK_INSUFFICIENT");
    } else {
      if (line.quantity !== 1 || account.reservedStock > 0) throw new Error("ACCOUNT_UNAVAILABLE");
    }
    await tx.gameAccount.update({ where: { id: line.id }, data: { reservedStock: { increment: line.quantity } } });
  }
}

export async function releaseGameItemStock(tx: Tx, items: { id: string; gameItemId: string; reservedQuantity: number }[]) {
  for (const item of items) if (item.reservedQuantity > 0) {
    await tx.gameItem.updateMany({ where: { id: item.gameItemId, reservedStock: { gte: item.reservedQuantity } }, data: { reservedStock: { decrement: item.reservedQuantity } } });
    await tx.gameItemOrderItem.update({ where: { id: item.id }, data: { reservedQuantity: 0 } });
  }
}

export async function releaseAccountStock(tx: Tx, items: { id: string; gameAccountId: string; reservedQuantity: number }[]) {
  for (const item of items) if (item.reservedQuantity > 0) {
    await tx.gameAccount.updateMany({ where: { id: item.gameAccountId, reservedStock: { gte: item.reservedQuantity } }, data: { reservedStock: { decrement: item.reservedQuantity } } });
    await tx.gameAccountOrderItem.update({ where: { id: item.id }, data: { reservedQuantity: 0 } });
  }
}

export async function commitGameItemStock(tx: Tx, items: { id: string; gameItemId: string; reservedQuantity: number }[]) {
  for (const item of items) if (item.reservedQuantity > 0) {
    const changed = await tx.gameItem.updateMany({ where: { id: item.gameItemId, reservedStock: { gte: item.reservedQuantity }, stock: { gte: item.reservedQuantity } }, data: { stock: { decrement: item.reservedQuantity }, reservedStock: { decrement: item.reservedQuantity } } });
    if (changed.count !== 1) throw new Error("ITEM_STOCK_INSUFFICIENT");
    await tx.gameItemOrderItem.update({ where: { id: item.id }, data: { reservedQuantity: 0 } });
  }
}

export async function commitAccountStock(tx: Tx, items: { id: string; gameAccountId: string; reservedQuantity: number }[]) {
  for (const item of items) if (item.reservedQuantity > 0) {
    const changed = await tx.gameAccount.updateMany({ where: { id: item.gameAccountId, reservedStock: { gte: item.reservedQuantity }, stock: { gte: item.reservedQuantity } }, data: { stock: { decrement: item.reservedQuantity }, reservedStock: { decrement: item.reservedQuantity } } });
    if (changed.count !== 1) throw new Error("ACCOUNT_STOCK_INSUFFICIENT");
    await tx.gameAccountOrderItem.update({ where: { id: item.id }, data: { reservedQuantity: 0 } });
  }
}
