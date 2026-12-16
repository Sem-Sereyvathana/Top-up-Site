export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdminApi } from "@/lib/auth";
import { resolvePublicUrl } from "@/lib/utils";
import { telegramWebhookSecret } from "@/lib/telegramBot";

// Admin control for the customer-facing Telegram bot (Admin → Settings →
// "Bot commands & buttons"). Registers/removes the webhook on
// /api/telegram/webhook using the same bot token the site already stores.
//
// The webhook secret is derived from JWT_SECRET (lib/telegramBot.ts) — no new
// env var and no Settings column. Rotating JWT_SECRET just means pressing
// "Enable" here again.

const WEBHOOK_PATH = "/api/telegram/webhook";

function telegramTokenError(): string {
  return "No bot token saved. Paste one in the Telegram Notifications section above first.";
}

async function callTelegram(
  token: string,
  method: string,
  payload?: Record<string, unknown>
): Promise<{ ok: boolean; description?: string; result?: unknown }> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload ?? {}),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}) as any);
  if (!res.ok || !data?.ok) {
    return { ok: false, description: data?.description || `HTTP ${res.status}` };
  }
  return { ok: true, result: data.result };
}

/** Webhooks only work on public https URLs — catch the localhost case with a readable error. */
function isPublicHttpsUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:") return false;
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1" || u.hostname === "0.0.0.0") {
      return false;
    }
    if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

async function botToken(): Promise<string> {
  const settings = await prisma.settings
    .findUnique({ where: { id: 1 }, select: { telegramBotToken: true } })
    .catch(() => null);
  return settings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "";
}

/** GET — current webhook status, shown on the settings page. */
export async function GET() {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const token = await botToken();
  if (!token) {
    return NextResponse.json({ error: telegramTokenError() }, { status: 400 });
  }
  const secret = telegramWebhookSecret();
  if (!secret) {
    return NextResponse.json(
      { error: "JWT_SECRET is missing or too short (min 32 chars) — cannot secure the webhook." },
      { status: 400 }
    );
  }
  const { ok, description, result } = await callTelegram(token, "getWebhookInfo");
  if (!ok) return NextResponse.json({ error: description }, { status: 502 });
  return NextResponse.json({ webhook: result });
}

/** POST — register the webhook + publish the command menu (/start /help /myid). */
export async function POST(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const token = await botToken();
  if (!token) {
    return NextResponse.json({ error: telegramTokenError() }, { status: 400 });
  }
  const secret = telegramWebhookSecret();
  if (!secret) {
    return NextResponse.json(
      { error: "JWT_SECRET is missing or too short (min 32 chars) — cannot secure the webhook." },
      { status: 400 }
    );
  }

  const url = `${resolvePublicUrl(req.nextUrl.origin)}${WEBHOOK_PATH}`;
  if (!isPublicHttpsUrl(url)) {
    return NextResponse.json(
      {
        error:
          "The site URL is not a public https address, so Telegram can't call it. Set PUBLIC_APP_URL to your live https domain first.",
      },
      { status: 400 }
    );
  }

  // secret_token: echoed back on every update; verified by the webhook route.
  // allowed_updates: only messages — inline-button taps with URLs never
  // generate updates anyway.
  const reg = await callTelegram(token, "setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message"],
    drop_pending_updates: false,
  });
  if (!reg.ok) {
    return NextResponse.json(
      { error: `Telegram refused the webhook: ${reg.description}` },
      { status: 502 }
    );
  }

  // Publish the command menu — this is what makes the "Menu" button appear in
  // the chat so users can tap /start /myid /help without typing.
  const menu = await callTelegram(token, "setMyCommands", {
    commands: [
      { command: "start", description: "Main menu" },
      { command: "myid", description: "Show your Telegram ID" },
      { command: "help", description: "Bot help" },
    ],
  });
  // Non-fatal: the webhook itself works even if the menu call fails.
  if (!menu.ok) {
    console.warn("[telegram-webhook-setup] setMyCommands failed:", menu.description);
  }

  return NextResponse.json({ ok: true, url });
}

/** DELETE — remove the webhook (bot stops responding; notifications keep working). */
export async function DELETE() {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const token = await botToken();
  if (!token) {
    return NextResponse.json({ error: telegramTokenError() }, { status: 400 });
  }
  const del = await callTelegram(token, "deleteWebhook", { drop_pending_updates: false });
  if (!del.ok) {
    return NextResponse.json({ error: `Telegram error: ${del.description}` }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
