import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkRateLimit } from "@/lib/rateLimit";
import { getClientIp } from "@/lib/clientIp";
import { createUserSession, setUserSessionCookie } from "@/lib/userAuth";
import { linkGuestOrdersAfterLogin } from "@/lib/guestOrders";
import { botLoginState } from "@/lib/telegramLoginTokens";

export const dynamic = "force-dynamic";

// Polled by the waiting login page while the customer finishes "Start" in
// the Telegram bot. When the token is consumed, this request finally signs
// the browser in: it looks the user up (or creates the account), issues the
// session, sets the cookie ON THIS RESPONSE and reports consumed — so the
// session lands on the same browser that holds the token, not on the bot's
// server-to-server webhook call.
export async function GET(req: NextRequest) {
  const token = (req.nextUrl.searchParams.get("token") || "").trim();

  if (!(await checkRateLimit(`bot-login-poll:${getClientIp(req)}`, 120, 60 * 1000))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a minute." }, { status: 429 });
  }

  const state = await botLoginState(token);
  switch (state.state) {
    case "pending":
      return NextResponse.json({ state: "pending" });
    case "expired":
      return NextResponse.json({ state: "expired" });
    case "not_found":
      return NextResponse.json({ state: "expired" });
    case "consumed": {
      const user = await prisma.user.findUnique({ where: { telegramId: state.telegramId } });
      if (!user || !user.active) {
        return NextResponse.json(
          { state: "error", error: "This Telegram account can't sign in." },
          { status: 403 }
        );
      }
      const session = await createUserSession({
        userId: user.id,
        email: user.email,
        phone: user.phone,
        name: user.name,
      });
      await setUserSessionCookie(session);
      await linkGuestOrdersAfterLogin(user.id);
      return NextResponse.json({
        state: "consumed",
        user: { id: user.id, name: user.name, points: Number(user.points) },
      });
    }
  }
}
