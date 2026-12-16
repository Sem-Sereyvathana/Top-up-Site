import { NextRequest, NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth";
import { syncTelegramTopics } from "@/lib/telegram";

export const dynamic = "force-dynamic";

/** Admin-only setup: creates the six forum topics and returns their IDs. */
export async function POST(req: NextRequest) {
  const gate = await requireAdminApi();
  if (!gate.ok) return gate.response;

  const body = await req.json().catch(() => ({}));
  const chatId = typeof body?.chatId === "string" ? body.chatId.trim() : "";
  if (!/^-?\d+$/.test(chatId)) {
    return NextResponse.json({ error: "Provide a numeric forum supergroup chat ID." }, { status: 400 });
  }

  try {
    const topics = await syncTelegramTopics(chatId);
    return NextResponse.json({ ok: true, chatId, topics });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create Telegram topics." },
      { status: 502 },
    );
  }
}
