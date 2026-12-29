import { prisma } from "./prisma";
import { isFazerConfigured, partsFor, readOffers, type FzOfferInfo } from "./fazercards";
import { isBay2GameConfigured, b2gProducts } from "./bay2game";
import { isManualTopupGame } from "./utils";
import { decidePack } from "./packRule";
import { notifyTelegram, escapeHtml } from "./telegram";
import { syncSupplierOrder } from "./fulfillment";
import { isBay2GameSupplier } from "./b2gFulfillment";

// Price watcher — same rule as the Telegram bot's profit guard:
//
//     your selling price  -  supplier's live cost   >=   minimum profit
//
// Two supplier lanes (since the 2026-12-28 Bay2Game migration):
//   * Bay2Game (Game.supplierSlug is one of their game_codes): the product's
//     supplierOfferId is a Bay2Game product_code; its sell_price is the cost.
//     Reprice to preserve the locked margin, never close on price.
//   * FazerCards (Telegram + gift cards): the original close/reopen rules.
//
// A pack that fails the rule (or that the supplier has run out of) is closed
// by setting its stock to 0 — except normal top-ups, which reprice instead.
// Your selling price is only ever moved by the margin-preserving formula.

export interface WatchSummary {
  checked: number;
  closed: string[];
  reopened: string[];
  skippedCategories: string[];
  resumedOrders: number;
}

export async function runFazerWatch(): Promise<WatchSummary> {
  const summary: WatchSummary = { checked: 0, closed: [], reopened: [], skippedCategories: [], resumedOrders: 0 };
  if (!isFazerConfigured() && !isBay2GameConfigured()) return summary;

  const products = await prisma.product.findMany({
    where: { active: true, supplierOfferId: { not: null }, game: { active: true, supplierSlug: { not: null } } },
    include: { game: { select: { name: true, slug: true, supplierSlug: true } } },
  });

  // Bay2Game lane: one /products read per game_code, not per pack.
  const b2gCache = new Map<string, Map<string, { cost: number }> | null>();
  async function b2gOffersFor(gameCode: string) {
    if (!b2gCache.has(gameCode)) {
      try {
        const list = await b2gProducts(gameCode);
        b2gCache.set(gameCode, new Map(list.map((x) => [x.product_code, { cost: x.sell_price }])));
      } catch (err) {
        console.warn("[fazer-watch] could not read bay2game", gameCode, err);
        b2gCache.set(gameCode, null);
        summary.skippedCategories.push(gameCode);
      }
    }
    return b2gCache.get(gameCode)!;
  }

  // FazerCards lane: one read per category (and kind), not per pack.
  const cache = new Map<string, Map<string, FzOfferInfo> | null>();
  async function offersFor(category: string, kind: "topup" | "giftcard") {
    const key = `${kind}|${category}`;
    if (!cache.has(key)) {
      try {
        cache.set(key, await readOffers(category, kind));
      } catch (err) {
        console.warn("[fazer-watch] could not read", key, err);
        cache.set(key, null);
        summary.skippedCategories.push(category);
      }
    }
    return cache.get(key)!;
  }

  for (const p of products) {
    const label = `${p.game.name} — ${p.name}`;

    // ── Bay2Game lane ──────────────────────────��─────────────────────────
    if (isBay2GameSupplier(p.game.supplierSlug)) {
      if (!isBay2GameConfigured()) continue;
      const offers = await b2gOffersFor(p.game.supplierSlug!);
      if (!offers) continue; // supplier unreachable: change nothing
      // Combo spec ("CODE+CODE+2xCODE"): sum the parts. Unknown part → skip.
      let info: { cost: number } | undefined;
      if (p.supplierOfferId!.includes("+")) {
        let sum = 0;
        let ok = true;
        for (const token of p.supplierOfferId!.split("+")) {
          const m = /^\s*(?:(\d+)\s*x\s+)?([A-Za-z0-9_&'(): .-]+)\s*$/.exec(token);
          const cost = m ? offers.get(m[2].trim())?.cost : undefined;
          if (cost == null || cost <= 0) { ok = false; break; }
          sum += cost * Number(m[1] || 1);
        }
        if (ok) info = { cost: sum };
      } else {
        info = offers.get(p.supplierOfferId!);
      }
      if (!info || info.cost <= 0) continue; // unknown/bad cost: leave alone
      summary.checked++;
      if (p.stock === 0) {
        await prisma.product.update({ where: { id: p.id }, data: { stock: null } });
        summary.reopened.push(label);
      }
      if (isManualTopupGame({ slug: p.game.slug })) continue;
      const lockedMargin = p.lockedMarginPct ?? Math.max(0, Math.min(0.99, (p.priceUsd - (p.costUsd ?? info.cost)) / Math.max(p.priceUsd, 0.01)));
      const targetPrice = Math.ceil((info.cost / (1 - lockedMargin)) * 100) / 100;
      const data: { costUsd: number; lockedMarginPct?: number; priceUsd?: number } = {
        costUsd: info.cost,
        ...(p.lockedMarginPct === null ? { lockedMarginPct: lockedMargin } : {}),
      };
      if (Math.abs(targetPrice - p.priceUsd) >= 0.005) data.priceUsd = targetPrice;
      if (data.priceUsd !== undefined || data.lockedMarginPct !== undefined || Math.abs((p.costUsd ?? 0) - info.cost) >= 0.000001) {
        await prisma.product.update({ where: { id: p.id }, data });
      }
      continue;
    }

    // ── FazerCards lane (Telegram + gift cards) ─────────────────────────
    if (!isFazerConfigured()) continue;
    let parts;
    try {
      parts = partsFor(p.game.supplierSlug!, p.supplierOfferId!);
    } catch {
      continue; // an offer text we can't read: leave the pack alone
    }
    const costs: (FzOfferInfo | undefined)[] = [];
    let readFailed = false;
    for (const part of parts) {
      const map = await offersFor(part.category, part.kind);
      if (!map) {
        readFailed = true; // FazerCards unreachable: change nothing for this pack
        break;
      }
      costs.push(map.get(part.kind === "giftcard" ? part.cardId : part.offerId));
    }
    if (readFailed) continue;
    summary.checked++;

    const decision = decidePack(p.priceUsd, costs);
    const isGiftcard = parts.every((part) => part.kind === "giftcard");
    const knownCost = costs.every(Boolean)
      ? costs.reduce((sum, cost) => sum + (cost?.cost ?? 0), 0)
      : null;

    // Gift cards retain the old close/reopen rule. Normal top-ups are repriced
    // instead, preserving the gross margin captured on their first watch.
    if (isGiftcard) {
      if (!decision.open && p.stock !== 0) {
        await prisma.product.update({ where: { id: p.id }, data: { stock: 0 } });
        summary.closed.push(`${label}: ${decision.why}`);
      } else if (decision.open && p.stock === 0) {
        await prisma.product.update({ where: { id: p.id }, data: { stock: null } });
        summary.reopened.push(label);
      }
      continue;
    }

    if (!decision.open) {
      // Supplier stock is still a delivery constraint, but a price/margin
      // failure must not close a normal top-up.
      const supplierOut = costs.some((cost) => cost && cost.stock !== null && cost.stock <= 0);
      if (supplierOut && p.stock !== 0) {
        await prisma.product.update({ where: { id: p.id }, data: { stock: 0 } });
        summary.closed.push(`${label}: out of stock at FazerCards`);
      } else if (supplierOut && p.stock === 0) {
        await prisma.product.update({ where: { id: p.id }, data: { stock: null } });
        summary.reopened.push(label);
      }
      continue;
    }

    if (p.stock === 0) {
      await prisma.product.update({ where: { id: p.id }, data: { stock: null } });
      summary.reopened.push(label);
    }

    if (knownCost === null || knownCost <= 0 || isManualTopupGame({ slug: p.game.slug })) continue;
    const lockedMargin = p.lockedMarginPct ?? Math.max(0, Math.min(0.99, (p.priceUsd - (p.costUsd ?? knownCost)) / Math.max(p.priceUsd, 0.01)));
    const targetPrice = Math.ceil((knownCost / (1 - lockedMargin)) * 100) / 100;
    const data: { costUsd: number; lockedMarginPct?: number; priceUsd?: number } = {
      costUsd: knownCost,
      ...(p.lockedMarginPct === null ? { lockedMarginPct: lockedMargin } : {}),
    };
    if (Math.abs(targetPrice - p.priceUsd) >= 0.005) data.priceUsd = targetPrice;
    if (data.priceUsd !== undefined || data.lockedMarginPct !== undefined || Math.abs((p.costUsd ?? 0) - knownCost) >= 0.000001) {
      await prisma.product.update({ where: { id: p.id }, data });
    }
  }

  // Orders still waiting on FazerCards (slow delivery, or a low-balance wait
  // that has since been topped up): give them a nudge. Safe: same keys.
  const waiting = await prisma.order.findMany({
    where: {
      status: "PROCESSING",
      updatedAt: { lt: new Date(Date.now() - 60_000) },
      game: { supplierSlug: { not: null } },
    },
    select: { id: true },
    take: 20,
  });
  for (const o of waiting) {
    await syncSupplierOrder(o.id);
    summary.resumedOrders++;
  }

  if (summary.closed.length || summary.reopened.length) {
    const lines: string[] = [];
    if (summary.closed.length) {
      lines.push("🔒 <b>Closed (not profitable / out of stock)</b>", ...summary.closed.map((s) => `• ${escapeHtml(s)}`));
    }
    if (summary.reopened.length) {
      lines.push("🔓 <b>Reopened</b>", ...summary.reopened.map((s) => `• ${escapeHtml(s)}`));
    }
    await notifyTelegram(lines.join("\n")).catch(() => {});
  }
  return summary;
}
