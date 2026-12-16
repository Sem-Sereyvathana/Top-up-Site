import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { revalidateTag } from "next/cache";
import { PUBLIC_SETTINGS_CACHE_TAG } from "@/lib/publicSettings";

const settingsSchema = z.object({
  siteName: z.string().min(1).optional(),
  logoUrl: z
    .string()
    .url()
    .refine((value) => /^https?:\/\//i.test(value), "Logo URL must use http or https")
    .nullable()
    .optional(),
  supportTelegram: z.string().optional(),
  supportChannel: z.string().nullable().optional(),
  supportEmail: z.string().optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().nullable().optional(),
  announcement: z.string().nullable().optional(),
  announcementTone: z.enum(["info", "warning", "promo"]).nullable().optional(),
  telegramBotToken: z.string().nullable().optional(),
  telegramChatId: z.string().nullable().optional(),
  // Proof-channel receipts: destination chat id (uses the same bot token).
  receiptTelegramChatId: z.string().nullable().optional(),
  // "How to redeem" video for gift-card orders (direct URL).
  redeemVideoUrl: z.string().nullable().optional(),
  pointsPerUsd: z.number().min(0).optional(),
  pointsRedeemRate: z.number().positive().optional(),
  minRedeemPoints: z.number().int().min(0).optional(),
});

/**
 * Anything that is not a plain (optionally negative) number is treated as a
 * channel/user username. The leading "@" is optional so "@proof" and "proof"
 * both work.
 */
function isUsernameDestination(value: string): boolean {
  const raw = value.trim();
  return raw !== "" && !/^-?\d+$/.test(raw);
}

/**
 * Telegram accepts a channel/supergroup username ("@name") OR a numeric chat
 * id in sendMessage, but numeric ids are more reliable (and required for
 * private chats). If the admin typed a username, resolve it to the numeric
 * chat id via bot.getChat. Throws with a human-readable message when the bot
 * cannot see the chat (not a member / wrong username / bot just started).
 */
async function resolveChatUsername(token: string, value: string): Promise<string> {
  const raw = value.trim();
  if (!isUsernameDestination(raw)) return raw; // already a numeric id
  const username = raw.startsWith("@") ? raw : `@${raw}`;

  const res = await fetch(
    `https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(username)}`,
    { cache: "no-store" }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok || !data.result?.id) {
    const desc = data?.description || `HTTP ${res.status}`;
    throw new Error(
      `Could not resolve ${username}: ${desc}. Make sure the bot is a member / admin of that channel (or group) and the username is correct.`
    );
  }
  return String(data.result.id);
}

export async function GET() {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const settings = await prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
  // NEVER send the bot token to the browser — the settings page is read by
  // the admin, but any XSS or accidental copy would leak a live Telegram
  // bot credential. The client sends "" to mean "leave unchanged"; a real
  // new value means "replace".
  const { telegramBotToken, ...rest } = settings;
  return NextResponse.json({
    ...rest,
    telegramBotToken: null,
    telegramBotTokenSet: Boolean(telegramBotToken),
  });
}

export async function PATCH(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => ({}));
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid" }, { status: 400 });
  }

  // "" (or an omitted field) = leave the stored token untouched; null would
  // have wiped it on every save of unrelated settings, and a non-empty
  // string replaces it. The token can also simply come from the
  // TELEGRAM_BOT_TOKEN env variable (lib/telegram.ts prefers the DB value
  // but falls back to the env var), so clearing here is safe.
  const { telegramBotToken, telegramChatId, receiptTelegramChatId, ...rest } = parsed.data;

  // Resolve "@username" destinations to numeric chat ids so the admin never
  // has to hunt for a -100… id. The token to use is the one being saved now,
  // the one already stored, or the env fallback — whichever is live.
  let alertChatId = telegramChatId;
  let receiptChatId = receiptTelegramChatId;
  const needsResolve =
    (alertChatId ? isUsernameDestination(alertChatId) : false) ||
    (receiptChatId ? isUsernameDestination(receiptChatId) : false);
  if (needsResolve) {
    const stored = await prisma.settings.findUnique({ where: { id: 1 } }).catch(() => null);
    const token =
      telegramBotToken || stored?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "";
    if (!token) {
      return NextResponse.json(
        { error: "Save a bot token first — it is needed to look up the channel username." },
        { status: 400 }
      );
    }
    try {
      if (alertChatId && isUsernameDestination(alertChatId)) {
        alertChatId = await resolveChatUsername(token, alertChatId);
      }
      if (receiptChatId && isUsernameDestination(receiptChatId)) {
        receiptChatId = await resolveChatUsername(token, receiptChatId);
      }
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Could not resolve the channel username." },
        { status: 400 }
      );
    }
  }

  const updateData = {
    ...rest,
    ...(telegramBotToken === undefined || telegramBotToken === ""
      ? {}
      : { telegramBotToken }),
    ...(alertChatId !== undefined ? { telegramChatId: alertChatId } : {}),
    ...(receiptChatId !== undefined ? { receiptTelegramChatId: receiptChatId } : {}),
  };

  const settings = await prisma.settings.upsert({
    where: { id: 1 },
    update: updateData,
    create: { id: 1, ...updateData },
  });
  const { telegramBotToken: _stored, ...safe } = settings;
  revalidateTag(PUBLIC_SETTINGS_CACHE_TAG);
  return NextResponse.json({
    ...safe,
    telegramBotToken: null,
    telegramBotTokenSet: Boolean(_stored),
  });
}
