import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { writeAudit } from "@/lib/audit";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth";
import { parseTelegramRef, telegramRefError } from "@/lib/telegramRef";

// Admin: registered user accounts (the /admin/users page).
//
//   GET  ?q=   → list accounts, or search by telegram id / @username /
//                 name / email / phone when q is present.
//   POST       → manual points adjustment (audited + points ledger).
//   PATCH      → grant/revoke reseller prices by userId (audited).
//   PUT        → add a reseller by Telegram ref (numeric ID, @username or
//                 t.me link). Promotes the account if it exists; otherwise
//                 resolves the ref through the bot (getChat) and creates the
//                 account already flagged as a reseller, so they land as a
//                 reseller the first time they sign in with Telegram.
//
// Wallet adjustments live in /api/admin/wallet (they need a note + ledger).

const USER_SELECT = {
  id: true,
  name: true,
  email: true,
  phone: true,
  telegramId: true,
  telegramUsername: true,
  avatarUrl: true,
  points: true,
  active: true,
  isReseller: true,
  walletCents: true,
  createdAt: true,
  updatedAt: true,
  lastLoginAt: true,
  _count: { select: { orders: true } },
} as const;

export async function GET(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  // Users is the reseller-management endpoint by default. Customers uses
  // scope=customers for normal registered accounts; filtering is server-side.
  const scope = req.nextUrl.searchParams.get("scope") === "customers" ? "customers" : "resellers";
  const where = {
    isReseller: scope === "resellers",
    ...(q
      ? {
          OR: [
            { telegramId: { contains: q, mode: "insensitive" as const } },
            { telegramUsername: { contains: q.replace(/^@/, ""), mode: "insensitive" as const } },
            { name: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
            { phone: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  } as const;

  const users = await prisma.user.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    take: 1000,
    select: USER_SELECT,
  });

  return NextResponse.json({ users });
}

const adjustSchema = z.object({
  userId: z.string().min(1),
  delta: z.number().refine((v) => v !== 0, "delta must be non-zero"),
  note: z.string().max(200).optional(),
});

// Manual points adjustment (grant a bonus, correct a mistake, etc). Always
// logged to both the audit log and the user's own points ledger.
export async function POST(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => ({}));
  const parsed = adjustSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const newBalance = Number(user.points) + parsed.data.delta;
  if (newBalance < 0) {
    return NextResponse.json({ error: "Adjustment would make balance negative" }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { points: newBalance } }),
    prisma.pointsLedger.create({
      data: {
        userId: user.id,
        type: "ADJUST",
        points: parsed.data.delta,
        note: parsed.data.note || "Manual admin adjustment",
      },
    }),
  ]);

  await writeAudit({
    action: "user.points.adjust",
    targetType: "user",
    targetId: user.id,
    details: `${parsed.data.delta > 0 ? "+" : ""}${parsed.data.delta} pts — ${parsed.data.note || "no note"}`,
  });

  return NextResponse.json({ points: newBalance });
}

const resellerSchema = z.object({
  userId: z.string().min(1),
  isReseller: z.boolean(),
});

// Grant/revoke reseller prices directly on a known account. Takes effect on
// the buyer's very next request (buyerIsReseller re-reads the flag every
// time) — no logout needed. Every change is audited.
export async function PATCH(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => ({}));
  const parsed = resellerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  if (user.isReseller !== parsed.data.isReseller) {
    await prisma.user.update({
      where: { id: user.id },
      data: { isReseller: parsed.data.isReseller },
    });
    await writeAudit({
      action: parsed.data.isReseller ? "user.reseller.granted" : "user.reseller.revoked",
      targetType: "user",
      targetId: user.id,
      details: `${user.email || user.phone || user.telegramId || user.id}`,
    });
  }

  return NextResponse.json({ isReseller: parsed.data.isReseller });
}

const addByRefSchema = z.object({ ref: z.string().min(1) });

interface TelegramChatResult {
  id?: number;
  username?: string;
  first_name?: string;
  last_name?: string;
}

async function botToken(): Promise<string> {
  const settings = await prisma.settings
    .findUnique({ where: { id: 1 }, select: { telegramBotToken: true } })
    .catch(() => null);
  return settings?.telegramBotToken || process.env.TELEGRAM_BOT_TOKEN || "";
}

/**
 * Resolve a Telegram ID via the bot for enrichment (real name / username).
 * Best-effort: returns nulls when the bot can't see the user — never throws.
 */
async function enrichById(token: string, id: string): Promise<TelegramChatResult | null> {
  try {
    const res = await fetch(
      `https://api.telegram.org/bot${token}/getChat?chat_id=${encodeURIComponent(id)}`,
      { cache: "no-store" }
    );
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.ok && data.result) return data.result as TelegramChatResult;
  } catch {
    /* optional */
  }
  return null;
}

// Add a reseller by Telegram ref. The ref parser (lib/telegramRef.ts) rejects
// anything ambiguous — invite links, message links, typo-short ids — because
// granting reseller prices to the wrong person is a real money loss.
export async function PUT(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => ({}));
  const parsed = addByRefSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });

  const ref = parseTelegramRef(parsed.data.ref);
  if (ref.kind === "invalid") {
    return NextResponse.json({ error: telegramRefError(ref) }, { status: 400 });
  }

  const token = await botToken();
  let telegramId: string | null = null;
  let tgUsername: string | null = null;
  let displayName: string | null = null;

  if (ref.kind === "id") {
    telegramId = ref.id;
    const chat = token ? await enrichById(token, ref.id) : null;
    if (chat) {
      tgUsername = chat.username || null;
      displayName =
        [chat.first_name, chat.last_name].filter(Boolean).join(" ") || null;
    }
  } else {
    // Username → getChat. REQUIRES the bot to see the user (they messaged the
    // bot or share a group); otherwise fail with guidance to use the numeric
    // ID (which /myid gives them).
    if (!token) {
      return NextResponse.json({ error: "No bot token saved (Admin → Settings)." }, { status: 400 });
    }
    const chat = await enrichById(token, "@" + ref.username);
    if (!chat?.id) {
      return NextResponse.json(
        {
          error:
            `Could not resolve @${ref.username} — the bot can only see users who have messaged it ` +
            `(or who share a group with it). Prefer their numeric Telegram ID (from /myid).`,
        },
        { status: 400 }
      );
    }
    telegramId = String(chat.id);
    tgUsername = chat.username || ref.username;
    displayName = [chat.first_name, chat.last_name].filter(Boolean).join(" ") || null;
  }

  // 1) Existing account with this telegramId? Promote it.
  const existing = telegramId
    ? await prisma.user.findUnique({ where: { telegramId } })
    : null;

  if (existing) {
    if (!existing.active) {
      return NextResponse.json({ error: "That account is banned/inactive." }, { status: 400 });
    }
    if (existing.isReseller) {
      return NextResponse.json({ error: "Already a reseller." }, { status: 409 });
    }
    const updated = await prisma.user.update({
      where: { id: existing.id },
      data: {
        isReseller: true,
        telegramUsername: tgUsername ?? existing.telegramUsername,
        name: existing.name ?? displayName ?? existing.telegramUsername,
      },
      select: USER_SELECT,
    });
    await writeAudit({
      action: "user.reseller.granted",
      targetType: "user",
      targetId: existing.id,
      details: `${existing.email || existing.phone || existing.telegramId || existing.id} (promoted existing account)`,
    });
    return NextResponse.json({ added: "existing", user: updated });
  }

  // 2) No account yet — create one already flagged as a reseller, linked to
  //    the same telegramId forever (the login callback findUnique attaches).
  const created = await prisma.user.create({
    data: {
      telegramId: telegramId!,
      telegramUsername: tgUsername,
      name: displayName || tgUsername,
      isReseller: true,
    },
    select: USER_SELECT,
  });
  await writeAudit({
    action: "user.reseller.granted",
    targetType: "user",
    targetId: created.id,
    details: `Created Telegram account ${telegramId} as reseller`,
  });
  return NextResponse.json({ added: "created", user: created });
}
