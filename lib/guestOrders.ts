// Guest checkout constants + helpers, shared by the order-create route
// (app/api/orders), the order-status routes and the sign-in linking step.
//
// Model: a guest top-up stores a random one-time token on the order and in
// an httpOnly cookie. If the visitor signs in on this browser within the
// retention window, sign-in links every order matching the cookie to their
// account. Unlinked orders expire: paid guests keep 30 days (disputes),
// unpaid ones 7 days (abandoned checkouts) — see guestExpiresAt.
import { prisma } from "./prisma";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const GUEST_COOKIE = "sharustore_guest";
export const GUEST_COOKIE_TTL = 60 * 60 * 24 * 30;
export const GUEST_PAID_RETENTION_DAYS = 30;
export const GUEST_UNPAID_RETENTION_DAYS = 7;

export function guestExpiresAt(paid: boolean): Date {
  const days = paid ? GUEST_PAID_RETENTION_DAYS : GUEST_UNPAID_RETENTION_DAYS;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

// Writes the guest token cookie onto a response. httpOnly so page scripts
// can't read it; SameSite=Lax so it survives the KHPay redirect back.
export function setGuestCookie(res: NextResponse, token: string, paid: boolean) {
  res.cookies.set(GUEST_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: paid ? GUEST_COOKIE_TTL : GUEST_UNPAID_RETENTION_DAYS * 24 * 60 * 60,
    path: "/",
  });
}

/**
 * Attach any guest orders still on this browser's guest cookie to the user
 * who just signed in / registered.
 *
 * Runs after a successful login, register, Telegram or Google sign-in. Only
 * top-up orders are guest-checkout-able today, so only the Order table is
 * touched. Linking does NOT award loyalty points (those stay login-and-buy
 * only — no retroactive credit) and does not touch wallet / reseller state.
 *
 * Never throws: a failed link is not a reason to fail the sign-in.
 */
export async function linkGuestOrdersAfterLogin(userId: string): Promise<number> {
  try {
    const token = (await cookies()).get(GUEST_COOKIE)?.value;
    if (!token) return 0;

    const result = await prisma.order.updateMany({
      where: {
        guestToken: token,
        userId: null,
        guestExpiresAt: { gt: new Date() },
      },
      data: {
        userId,
        // Guest purchases never earn loyalty points. Mark them as already
        // settled so the order-recovery job and awardPointsForOrder don't
        // pick them up retroactively once they have a userId.
        pointsAwarded: true,
        guestToken: null,
        guestEmail: null,
        guestPhone: null,
        guestExpiresAt: null,
      },
    });

    // Linked (or nothing left to link) — the cookie has served its purpose.
    // Clear it so a future guest order on this device starts a new token
    // instead of silently attaching to this user forever.
    (await cookies()).delete(GUEST_COOKIE);

    return result.count;
  } catch {
    // A linking failure must never break sign-in.
    return 0;
  }
}
