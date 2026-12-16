// Telegram bot webhook — pure logic for the customer-facing bot commands.
//
// The bot answers three commands:
//   /start — welcome + inline buttons (Visit site / Join channel)
//   /help  — command list (same buttons)
//   /myid  — echoes the sender's Telegram ID (also works in groups, where it
//            additionally shows the group's chat id — handy for filling in
//            the "Alert chat" field in Admin → Settings)
//
// Static URL buttons cost nothing and never reach the webhook again, so the
// whole feature is one lightweight POST handler (see
// app/api/telegram/webhook/route.ts) — no polling process, which matters on
// the single-service Render Starter plan.
//
// This module is deliberately DB-free: the route reads Settings, resolves the
// URLs and passes them in as plain values. That keeps every decision here
// unit-testable without a database (see tests/telegram-bot.test.ts).

import { createHmac, timingSafeEqual } from "crypto";
import { escapeHtml } from "./telegram";

// ── Webhook secret ──────────────────────────────────────────────────────────
// Telegram lets a webhook carry a secret token which it echoes back in the
// X-Telegram-Bot-Api-Secret-Token header on every update. Rather than ask the
// admin to invent (and store) yet another credential, we derive it with HMAC
// from JWT_SECRET, which every deployment already has (render.yaml
// generateValue: true). No new env var, no Settings column, no migration —
// and the build command (`npm ci && npm run build`) never runs `prisma db
// push`, so a schema-based secret would risk breaking production Settings on
// a forgotten push. Rotating JWT_SECRET rotates the webhook secret with it:
// re-register the webhook once from Admin → Settings and Telegram picks up
// the new header value.

const SECRET_LABEL = "sharustore:telegram-webhook:v1";
const MIN_JWT_SECRET_LEN = 32; // same bar the fazer-watch cron secret enforces

/**
 * The secret to hand to setWebhook, or null when JWT_SECRET is missing/weak.
 */
export function telegramWebhookSecret(): string | null {
  const key = process.env.JWT_SECRET || "";
  if (key.length < MIN_JWT_SECRET_LEN) return null;
  return createHmac("sha256", key).update(SECRET_LABEL).digest("hex");
}

/** Constant-time check of the header Telegram sent against the derived secret. */
export function verifyTelegramWebhookSecret(
  headerValue: string | null | undefined
): boolean {
  const expected = telegramWebhookSecret();
  if (!expected || !headerValue) return false;
  const a = Buffer.from(headerValue);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ── Command handling ────────────────────────────────────────────────────────

export interface BotReplyContext {
  /** Lower-cased command without arguments, e.g. "/start" (see normalizeCommand). */
  command: string;
  fromId: number | string;
  fromUsername?: string | null;
  chatId: number | string;
  messageThreadId?: number | null;
  isPrivate: boolean;
  siteName: string;
  /** Absolute https URL of the storefront; null hides the "Visit" button. */
  siteUrl: string | null;
  /** Absolute https URL of the channel (already through toTelegramUrl); null hides it. */
  channelUrl: string | null;
}

export interface InlineButton {
  text: string;
  url: string;
}

export interface BotReply {
  text: string;
  /** Rows of buttons (one row, side by side) for the inline keyboard. */
  keyboard: InlineButton[][];
}

/**
 * "/START@MyBot extra words" → "/start". Telegram appends @botname to
 * commands in groups, and users may use any casing.
 */
export function normalizeCommand(raw: string): string {
  const firstToken = raw.trim().split(/\s+/)[0] || "";
  return firstToken.split("@")[0].toLowerCase();
}

function menuKeyboard(
  siteName: string,
  siteUrl: string | null,
  channelUrl: string | null
): InlineButton[][] {
  const row: InlineButton[] = [];
  if (siteUrl) row.push({ text: `🎮 Visit ${siteName}`, url: siteUrl });
  if (channelUrl) row.push({ text: "📢 Join Channel", url: channelUrl });
  return row.length ? [row] : [];
}

/**
 * Build the reply for one incoming message, or null when the message needs
 * no answer (unknown command, non-text, /start in a group, …). All dynamic
 * strings are HTML-escaped — the text is sent with parse_mode: "HTML".
 */
export function buildBotReply(ctx: BotReplyContext): BotReply | null {
  const siteName = ctx.siteName || "SharuStore";

  switch (ctx.command) {
    case "/start": {
      if (!ctx.isPrivate) return null; // don't spam groups
      return {
        text:
          `👋 Welcome to <b>${escapeHtml(siteName)}</b>!\n\n` +
          `Top up games, buy gift cards and accounts — fast delivery, 24/7.\n\n` +
          `What would you like to do?`,
        keyboard: menuKeyboard(siteName, ctx.siteUrl, ctx.channelUrl),
      };
    }

    case "/help": {
      if (!ctx.isPrivate) return null;
      return {
        text:
          `🤖 <b>${escapeHtml(siteName)}</b> — bot commands\n\n` +
          `/start — main menu\n` +
          `/myid — show your Telegram ID\n` +
          `/help — this message`,
        keyboard: menuKeyboard(siteName, ctx.siteUrl, ctx.channelUrl),
      };
    }

    case "/myid": {
      const lines = ["🆔 <b>Your Telegram ID</b>", `<code>${ctx.fromId}</code>`];
      if (ctx.fromUsername) lines.push(`Username: @${escapeHtml(ctx.fromUsername)}`);
      // In groups the member needs the group's chat id (negative number) —
      // that's the value to paste into Admin → Settings "Alert chat".
      if (!ctx.isPrivate) lines.push(`Chat ID: <code>${ctx.chatId}</code>`);
      if (!ctx.isPrivate && ctx.messageThreadId) lines.push(`Topic ID: <code>${ctx.messageThreadId}</code>`);
      return { text: lines.join("\n"), keyboard: [] };
    }

    default:
      return null;
  }
}
