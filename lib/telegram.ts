import { prisma } from "./prisma";

export type TelegramTopic =
  | "orders"
  | "reports"
  | "payment-review"
  | "daily-revenue"
  | "monthly-revenue"
  | "general";

const TOPIC_ENV: Record<TelegramTopic, string> = {
  orders: "TELEGRAM_ORDERS_THREAD_ID",
  reports: "TELEGRAM_REPORTS_THREAD_ID",
  "payment-review": "TELEGRAM_PAYMENT_REVIEW_THREAD_ID",
  "daily-revenue": "TELEGRAM_DAILY_REVENUE_THREAD_ID",
  "monthly-revenue": "TELEGRAM_MONTHLY_REVENUE_THREAD_ID",
  general: "TELEGRAM_GENERAL_THREAD_ID",
};

const TOPIC_SETTINGS: Record<TelegramTopic, keyof Pick<{
  telegramOrdersThreadId: number | null;
  telegramReportsThreadId: number | null;
  telegramPaymentReviewThreadId: number | null;
  telegramDailyRevenueThreadId: number | null;
  telegramMonthlyRevenueThreadId: number | null;
  telegramGeneralThreadId: number | null;
},
  | "telegramOrdersThreadId"
  | "telegramReportsThreadId"
  | "telegramPaymentReviewThreadId"
  | "telegramDailyRevenueThreadId"
  | "telegramMonthlyRevenueThreadId"
  | "telegramGeneralThreadId">> = {
  orders: "telegramOrdersThreadId",
  reports: "telegramReportsThreadId",
  "payment-review": "telegramPaymentReviewThreadId",
  "daily-revenue": "telegramDailyRevenueThreadId",
  "monthly-revenue": "telegramMonthlyRevenueThreadId",
  general: "telegramGeneralThreadId",
};

export const TELEGRAM_TOPIC_NAMES: Record<TelegramTopic, string> = {
  orders: "Orders",
  reports: "Reports",
  "payment-review": "Payment Review",
  "daily-revenue": "Daily Revenue",
  "monthly-revenue": "Monthly Revenue",
  general: "General",
};

async function telegramDestination(): Promise<{ token: string; chatId: string; settings: any } | null> {
  const settings = await prisma.settings.findUnique({ where: { id: 1 } }).catch(() => null);
  const token = settings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "";
  const chatId =
    process.env.TELEGRAM_OPERATIONS_CHAT_ID ||
    settings?.telegramChatId ||
    process.env.TELEGRAM_CHAT_ID ||
    "";
  return token && chatId ? { token, chatId, settings } : null;
}

/** Send to the configured plain destination, preserving legacy behavior. */
export async function notifyTelegram(text: string): Promise<boolean> {
  return sendTelegram(text);
}

/** Send to a forum topic when its thread ID is configured; otherwise fall back to the plain chat. */
export async function notifyTelegramTopic(topic: TelegramTopic, text: string): Promise<boolean> {
  return sendTelegram(text, topic);
}

async function sendTelegram(text: string, topic?: TelegramTopic): Promise<boolean> {
  try {
    const destination = await telegramDestination();
    if (!destination) return false;
    const storedThread = topic ? destination.settings?.[TOPIC_SETTINGS[topic]] : null;
    const envThread = topic ? process.env[TOPIC_ENV[topic]]?.trim() : "";
    const thread = storedThread ? String(storedThread) : envThread;
    const body: Record<string, unknown> = {
      chat_id: destination.chatId,
      text,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    };
    if (thread && /^\d+$/.test(thread)) body.message_thread_id = Number(thread);

    const res = await fetch(`https://api.telegram.org/bot${destination.token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    if (!res.ok) {
      const responseBody = await res.text().catch(() => "");
      console.warn("[telegram] send failed:", res.status, responseBody.slice(0, 200));
      return false;
    }
    return true;
  } catch (err) {
    console.warn("[telegram] error:", err);
    return false;
  }
}

/**
 * Create missing topics and persist their IDs. Telegram cannot list forum topics,
 * so topics created/recorded by this command are reused on later runs; existing
 * manually-created topics must be entered once through the admin settings/API.
 */
export async function syncTelegramTopics(chatId: string): Promise<Record<TelegramTopic, { id: number; name: string; created: boolean }>> {
  const destination = await telegramDestination();
  if (!destination) throw new Error("Telegram bot token is not configured");
  const result = {} as Record<TelegramTopic, { id: number; name: string; created: boolean }>;
  const data: Record<string, number> = {};
  for (const [topic, name] of Object.entries(TELEGRAM_TOPIC_NAMES) as [TelegramTopic, string][]) {
    const key = TOPIC_SETTINGS[topic];
    const existing = destination.settings?.[key];
    if (existing) {
      result[topic] = { id: Number(existing), name, created: false };
      data[key] = Number(existing);
      continue;
    }
    const res = await fetch(`https://api.telegram.org/bot${destination.token}/createForumTopic`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, name }),
      cache: "no-store",
    });
    const response = await res.json().catch(() => null);
    if (!res.ok || !response?.ok || !response.result?.message_thread_id) {
      throw new Error(`Could not create topic "${name}": ${response?.description || `HTTP ${res.status}`}`);
    }
    const id = Number(response.result.message_thread_id);
    result[topic] = { id, name, created: true };
    data[key] = id;
  }
  await prisma.settings.upsert({
    where: { id: 1 },
    update: { telegramChatId: chatId, ...data },
    create: { id: 1, telegramChatId: chatId, ...data },
  });
  return result;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
