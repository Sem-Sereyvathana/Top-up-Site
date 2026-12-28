export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { notifyTelegram } from "@/lib/telegram";
import { toTelegramUrl } from "@/lib/telegramLink";
import { resolvePublicUrl } from "@/lib/utils";
import {
  buildBotReply,
  normalizeCommand,
  verifyTelegramWebhookSecret,
} from "@/lib/telegramBot";

// Customer-facing Telegram bot webhook.
//
// Telegram POSTs one JSON update per message here. Registering the webhook is
// done from Admin → Settings → "Bot commands & buttons" (see
// app/api/admin/telegram/webhook/route.ts), which calls setWebhook pointing at
// this path with the HMAC(JWT_SECRET) secret — this route verifies that
// secret in the X-Telegram-Bot-Api-Secret-Token header on every update.
//
// Cost profile on the Render Starter plan: this is the only bot component (no
// polling process), each update is a tiny JSON POST, and /start//help//myid
// never touch the database — the Settings row is read only to build the
// buttons, and static URL buttons don't come back to the webhook at all.

// ── Telegram update shapes (only the fields we consume) ────────────────────

interface TgUser {
  id: number;
  username?: string;
}

interface TgChat {
  id: number;
  type?: string;
}

interface TgMessage {
  message_id: number;
  from?: TgUser;
  chat: TgChat;
  message_thread_id?: number;
  text?: string;
}

interface TgUpdate {
  update_id: number;
  message?: TgMessage;
}

export async function POST(req: NextRequest) {
  // Reject anything that isn't Telegram calling with the agreed secret.
  if (!verifyTelegramWebhookSecret(req.headers.get("x-telegram-bot-api-secret-token"))) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const update: TgUpdate = await req.json().catch(() => ({}) as TgUpdate);
  const msg = update.message;
  const text = (msg?.text || "").trim();
  if (!msg || !text) return NextResponse.json({ ok: true });

  const command = normalizeCommand(text);
  // Only the implemented commands; anything else (plain chatter, stickers,
  // photos) gets a 200 and is ignored.
  if (!["/start", "/help", "/myid", "/setup_topics"].includes(command)) {
    return NextResponse.json({ ok: true });
  }

  // Build the reply. Settings (site name, channel) is the only DB read.
  const settings = await prisma.settings
    .findUnique({ where: { id: 1 } })
    .catch(() => null);

  const isPrivate = msg.chat.type === "private";

  // Bot-primary sign-in: "/start <token>" with a 32-char one-time login
  // token (minted by /api/auth/telegram/bot-start when the customer pressed
  // the site's Sign in button). Consume it, find-or-create the account, bind
  // notifications — the waiting browser picks the session up on its next
  // poll of /api/auth/telegram/bot-status. Tokens are 32 unambiguous
  // alphanumerics, so a plain "/start" never matches; length-checked before
  // the DB is touched.
  const startPayload = text.replace(/^\/start(?:@\S+)?\s*:?/i, "").trim();
  if (command === "/start" && isPrivate && msg.from?.id && startPayload.length >= 20) {
    const { botLoginConsume } = await import("@/lib/telegramLoginTokens");
    const outcome = await botLoginConsume(
      startPayload,
      String(msg.from.id),
      msg.from.username || null
    );

    const token = settings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "";
    const siteUrl = resolvePublicUrl(req.nextUrl.origin);
    // Always give the customer a tap-to-return button instead of making them
    // find the browser tab themselves. Success → the site root (the session
    // is already set on the polling browser); failures → the login page for
    // a fresh token.
    const keyboard = {
      inline_keyboard: [
        [
          outcome.ok
            ? { text: "🛍 Open SharuStore", url: siteUrl }
            : { text: "🔑 Try signing in again", url: `${siteUrl}/login` },
        ],
      ],
    };
    const replyText =
      outcome.ok
        ? `✅ Signed in!\n\nTap the button below to go back to the site — you're already logged in there.\n\nYou'll also get order updates here. Send /start anytime for the menu.`
        : outcome.reason === "used"
          ? "That sign-in link was already used. Tap the button below and press the sign-in button again for a fresh one."
          : "That sign-in link has expired. Tap the button below and press the sign-in button again.";

    try {
      if (token) {
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: msg.chat.id,
            text: replyText,
            parse_mode: "HTML",
            reply_markup: keyboard,
          }),
          cache: "no-store",
        });
      }
    } catch (err) {
      console.warn("[telegram-webhook] bot-login reply failed:", err);
    }
    return NextResponse.json({ ok: true });
  }

  if (command === "/start" && isPrivate && msg.from?.id) {
    const linked = await prisma.user.findUnique({ where: { telegramId: String(msg.from.id) }, select: { id: true } });
    if (linked) {
      await prisma.user.update({ where: { id: linked.id }, data: { telegramChatId: String(msg.chat.id), telegramNotifications: true, telegramStartedAt: new Date(), ...(msg.from.username ? { telegramUsername: msg.from.username } : {}) } });
    }
  }

  // /setup_topics is intentionally group-only and restricted to operator IDs
  // listed in TELEGRAM_ADMIN_IDS (comma-separated Telegram user IDs).
  if (command === "/setup_topics") {
    const allowed = new Set((process.env.TELEGRAM_ADMIN_IDS || "").split(",").map((id) => id.trim()).filter(Boolean));
    if (msg.chat.type !== "supergroup" || !msg.from?.id || !allowed.has(String(msg.from.id))) {
      return NextResponse.json({ ok: true });
    }
    const { syncTelegramTopics } = await import("@/lib/telegram");
    try {
      const topics = await syncTelegramTopics(String(msg.chat.id));
      const lines = Object.values(topics).map((topic) => `• ${topic.name} — ${topic.created ? "created" : "reused"}`);
      const token = settings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "";
      if (token) {
        await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ chat_id: msg.chat.id, text: "<b>Telegram topics synchronized</b>\n\n" + lines.join("\n"), parse_mode: "HTML" }),
          cache: "no-store",
        });
      }
    } catch (error) {
      console.warn("[telegram-webhook] topic sync failed:", error);
    }
    return NextResponse.json({ ok: true });
  }

  const reply = buildBotReply({
    command,
    fromId: msg.from?.id ?? msg.chat.id,
    fromUsername: msg.from?.username ?? null,
    chatId: msg.chat.id,
    messageThreadId: msg.message_thread_id ?? null,
    isPrivate,
    siteName: settings?.siteName || "SharuStore",
    siteUrl: resolvePublicUrl(req.nextUrl.origin) || null,
    channelUrl: toTelegramUrl(settings?.supportChannel ?? null),
  });

  if (!reply) return NextResponse.json({ ok: true });

  // notifyTelegram sends to a fixed alert chat, so the bot's own replies go
  // through the raw API with the caller's chat id instead. Never throws.
  try {
    const token = settings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "";
    if (!token) return NextResponse.json({ ok: true });

    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: msg.chat.id,
        text: reply.text,
        parse_mode: "HTML",
        ...(reply.keyboard.length ? { reply_markup: { inline_keyboard: reply.keyboard } } : {}),
        ...(msg.message_thread_id ? { message_thread_id: msg.message_thread_id } : {}),
      }),
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      console.warn("[telegram-webhook] reply failed:", res.status, body.slice(0, 200));
    }
  } catch (err) {
    console.warn("[telegram-webhook] error:", err);
  }

  return NextResponse.json({ ok: true });
}
