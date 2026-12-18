import crypto from "crypto";
import { prisma } from "./prisma";

// One-time sign-in tokens for bot-primary login.
//
// Flow: the site mints a token for the browser (botLoginStart), the customer
// presses Start in the bot with ?start=<token>, the webhook redeems it
// (botLoginConsume — binds the token to that Telegram account), and the
// waiting page polls (botLoginStatus) until the token is consumed, at which
// point the server sets the session cookie on that poll response.
//
// Security model: signing in requires BOTH halves — the browser's token
// (single-use, 5-minute TTL) and control of the Telegram chat that redeems
// it (only the account owner can press Start in their own chat). Either
// half alone is worthless.
//
// All DB work is defensive here: the polling route runs on every login, so
// a transient DB error must read as "not yet" (the UI keeps polling), while
// consume() failing is surfaced to the webhook as an error reply.

const TOKEN_TTL_MS = 5 * 60 * 1000; // five minutes, then the token is dead
const TOKEN_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"; // unambiguous, URL-safe
const TOKEN_LENGTH = 32;

export const TELEGRAM_LOGIN_TTL_MS = TOKEN_TTL_MS;

function randomToken(): string {
  let out = "";
  for (let i = 0; i < TOKEN_LENGTH; i++) {
    out += TOKEN_CHARS[crypto.randomInt(0, TOKEN_CHARS.length)];
  }
  return out;
}

/** Mint a fresh one-time token. Returns the opaque string to put in ?start=. */
export async function botLoginCreate(): Promise<string> {
  const token = randomToken();
  await prisma.telegramLoginToken.create({
    data: { token, expiresAt: new Date(Date.now() + TOKEN_TTL_MS) },
  });
  // Opportunistic sweep: expired rows are worthless; keep the table tiny
  // (same trick as the rate limiter's cleanup — ~1 in 50 writes).
  if (Math.random() < 0.02) {
    prisma.telegramLoginToken
      .deleteMany({ where: { expiresAt: { lt: new Date(Date.now() - TOKEN_TTL_MS) } } })
      .catch(() => {});
  }
  return token;
}

export type BotLoginState =
  | { state: "pending" }
  | { state: "consumed"; telegramId: string }
  | { state: "expired" }
  | { state: "not_found" };

/** Read the token's state for the waiting page's poller. Never throws. */
export async function botLoginState(token: string): Promise<BotLoginState> {
  if (!/^[A-Za-z0-9]{20,64}$/.test(token)) return { state: "not_found" };
  try {
    const row = await prisma.telegramLoginToken.findUnique({
      where: { token },
      select: { consumed: true, expiresAt: true, telegramId: true },
    });
    if (!row) return { state: "not_found" };
    if (row.consumed) return { state: "consumed", telegramId: row.telegramId || "" };
    if (row.expiresAt.getTime() < Date.now()) return { state: "expired" };
    return { state: "pending" };
  } catch {
    // Transient DB error: keep the poller polling rather than failing the UI.
    return { state: "pending" };
  }
}

/**
 * Redeem a token for a Telegram user inside the webhook. Single-use is
 * enforced with an atomic conditional update: the row flips to consumed only
 * if it was unconsumed and unexpired — two racing Start presses (or two
 * different Telegram accounts racing to redeem the same leaked token) can
 * never both win. Returns the token's state after the attempt.
 */
export async function botLoginConsume(
  token: string,
  telegramId: string,
  telegramUsername: string | null
): Promise<
  | { ok: true }
  | { ok: false; reason: "not_found" | "expired" | "used" }
> {
  if (!/^[A-Za-z0-9]{20,64}$/.test(token)) return { ok: false, reason: "not_found" };
  try {
    const updated = await prisma.telegramLoginToken.updateMany({
      where: {
        token,
        consumed: false,
        expiresAt: { gt: new Date() },
      },
      data: { consumed: true, telegramId, telegramUsername },
    });
    if (updated.count === 1) return { ok: true };
    // Distinguish the failure cause for a helpful bot reply.
    const row = await prisma.telegramLoginToken.findUnique({
      where: { token },
      select: { consumed: true, expiresAt: true },
    });
    if (!row) return { ok: false, reason: "not_found" };
    if (row.consumed) return { ok: false, reason: "used" };
    return { ok: false, reason: "expired" };
  } catch {
    return { ok: false, reason: "not_found" };
  }
}

/** Delete a token outright (unused today; tests + future revocation). */
export async function botLoginDelete(token: string): Promise<void> {
  await prisma.telegramLoginToken.deleteMany({ where: { token } }).catch(() => {});
}
