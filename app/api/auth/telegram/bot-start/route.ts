import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rateLimit";
import { getClientIp } from "@/lib/clientIp";
import { botLoginCreate } from "@/lib/telegramLoginTokens";
import { getTelegramBotUsername } from "@/lib/telegramLogin";
import { toTelegramUrl } from "@/lib/telegramLink";

export const dynamic = "force-dynamic";

// Mints a one-time bot-login token for the current browser and returns the
// deep link to open the bot with. Called by the sign-in button just before
// opening Telegram. Rate-limited per IP (fail-closed — it's auth-adjacent).
//
// When the bot webhook isn't enabled (no token saved), returns
// configured: false so the client can fall back to the login widget instead
// of sending customers into a bot that won't answer.
export async function POST(req: NextRequest) {
  if (!(await checkRateLimit(`bot-login-start:${getClientIp(req)}`, 10, 60 * 1000, { failClosed: true }))) {
    return NextResponse.json(
      { error: "Too many attempts. Please wait a minute and try again." },
      { status: 429 }
    );
  }

  const username = await getTelegramBotUsername();
  if (!username) {
    return NextResponse.json({ configured: false }, { status: 200 });
  }

  const token = await botLoginCreate();
  const handle = `@${username}`;
  const url = toTelegramUrl(handle);
  if (!url) {
    // A valid bot username always passes toTelegramUrl — this is belt-and-braces.
    return NextResponse.json({ configured: false }, { status: 200 });
  }
  const sep = url.includes("?") ? "&" : "?";
  return NextResponse.json({ configured: true, url: `${url}${sep}start=${token}` });
}
