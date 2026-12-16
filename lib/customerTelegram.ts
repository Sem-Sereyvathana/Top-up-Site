import { prisma } from "./prisma";
import { escapeHtml } from "./telegram";

type CustomerStatus = "COMPLETED" | "REFUNDED";

type CustomerOrder = {
  id: string;
  orderNumber: string;
  userId: string | null;
};

function publicBaseUrl(): string | null {
  const raw = process.env.PUBLIC_APP_URL || process.env.NEXT_PUBLIC_BASE_URL || "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)$/i.test(url.hostname)) return null;
    return url.toString().replace(/\/$/, "");
  } catch {
    return null;
  }
}

/** Best-effort private customer alert. Never changes order success/failure. */
export async function notifyCustomerOrder(
  order: CustomerOrder,
  status: CustomerStatus,
  path: string,
): Promise<void> {
  if (!order.userId) return;

  const user = await prisma.user.findUnique({
    where: { id: order.userId },
    select: { telegramChatId: true, telegramNotifications: true },
  }).catch(() => null);
  if (!user?.telegramChatId || !user.telegramNotifications) return;

  const dedupeKey = `customer:${order.id}:${status}`;
  const existing = await prisma.customerTelegramNotification.upsert({
    where: { dedupeKey },
    update: {},
    create: {
      dedupeKey,
      orderNumber: order.orderNumber,
      userId: order.userId,
      status,
    },
  });
  if (existing.state === "SENT") return;

  const claimed = await prisma.customerTelegramNotification.updateMany({
    where: { id: existing.id, state: { in: ["PENDING", "FAILED"] } },
    data: { state: "SENDING", attempts: { increment: 1 }, lastError: null },
  });
  if (claimed.count !== 1) return;

  try {
    const settings = await prisma.settings.findUnique({ where: { id: 1 }, select: { telegramBotToken: true, siteName: true } });
    const token = settings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "";
    const baseUrl = publicBaseUrl();
    if (!token || !baseUrl) throw new Error("Customer Telegram token or public HTTPS URL is not configured");

    const isRefund = status === "REFUNDED";
    const text = isRefund
      ? `↩️ <b>Your order was refunded</b>\n\nOrder: <code>${escapeHtml(order.orderNumber)}</code>\nThe refund has been returned to your wallet.`
      : `✅ <b>Your order is complete</b>\n\nOrder: <code>${escapeHtml(order.orderNumber)}</code>\nYour order has been delivered successfully.`;
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: user.telegramChatId,
        text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: { inline_keyboard: [[{ text: `🎮 Open ${settings?.siteName || "SharuStore"}`, url: `${baseUrl}${path}` }]] },
      }),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Telegram returned HTTP ${response.status}`);
    await prisma.customerTelegramNotification.update({ where: { id: existing.id }, data: { state: "SENT", sentAt: new Date() } });
  } catch (error) {
    await prisma.customerTelegramNotification.update({
      where: { id: existing.id },
      data: { state: "FAILED", lastError: error instanceof Error ? error.message.slice(0, 500) : "Telegram send failed" },
    }).catch(() => {});
  }
}
