import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";

import { createUserSession, setUserSessionCookie } from "@/lib/userAuth";
import { isDemoMode } from "@/lib/simMode";
import { NextRequest, NextResponse } from "next/server";

// Demo sign-in for local testing when Telegram login can't be used (e.g.
// BotFather won't accept the local domain). Only available while demo mode
// is on; isDemoMode() refuses to return true in production (NODE_ENV),
// so this can never mint a session on a live site.
export async function GET(req: NextRequest) {
  if (!isDemoMode()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const next = req.nextUrl.searchParams.get("next") || "/account";
  const safeNext = next.startsWith("/") && !next.startsWith("//") ? next : "/account";

  let user = await prisma.user.findUnique({ where: { telegramId: "demo-000" } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        telegramId: "demo-000",
        telegramUsername: "demo_tester",
        name: "Demo User",
        lastLoginAt: new Date(),
      },
    });
  } else if (!user.active) {
    return NextResponse.json({ error: "Demo account is disabled" }, { status: 403 });
  } else {
    user = await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), name: user.name ?? "Demo User" },
    });
  }

  const token = await createUserSession({
    userId: user.id,
    email: user.email,
    phone: user.phone,
    name: user.name,
  });
  await setUserSessionCookie(token);

  return NextResponse.redirect(new URL(safeNext, req.url));
}
