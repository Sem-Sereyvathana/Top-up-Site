// Parses whatever an admin types into the "Add reseller" box into something
// the server can resolve against Telegram.
//
// Accepts: "123456789", "@someone", "someone", "t.me/someone",
//          "https://telegram.me/someone", "tg://user?id=123456789"
// Rejects: invite links ("t.me/+AbCdEf"), message links ("t.me/user/123")
//          and anything else we can't confidently resolve — because granting
//          reseller prices to the WRONG person is a real money loss.
//
// Pure data — safe to import from client and server, unit-tested in
// tests/telegram-ref.test.ts.

export type TelegramRef =
  | { kind: "id"; id: string }
  | { kind: "username"; username: string }
  | { kind: "invalid"; reason: "empty" | "invite-link" | "unrecognized" };

// Telegram usernames: 5–32 chars, letters/digits/underscore, must start with
// a letter (no leading digit or underscore — those are reserved/expensive
// usernames the Bot API can't resolve).
const USERNAME_RE = /^[A-Za-z][A-Za-z0-9_]{4,31}$/;

// Telegram user ids never start with 0 (that also means a Cambodian phone
// number typed by mistake — "012345678" — is not mistaken for an id). Real
// ids are long, so keep a sane floor: 5+ digits. A stray "1" or "12" is
// almost certainly a typo, and granting reseller prices to the wrong person
// costs real money.
const ID_RE = /^[1-9]\d{4,14}$/;

/** Strip schemes/prefixes/suffixes down to the bare handle or id. */
function strip(raw: string): string {
  let v = (raw ?? "").trim();
  if (!v) return "";

  // tg://user?id=123456789
  const tg = /^tg:\/\/user\?id=(\d+)$/i.exec(v);
  if (tg) return tg[1];

  // t.me/x , https://t.me/x , telegram.me/x , www. variant
  v = v.replace(/^(?:https?:\/\/)?(?:www\.)?(?:t|telegram)\.me\//i, "");
  v = v.replace(/[?#].*$/, ""); // query/hash
  v = v.replace(/\/+$/, "");
  v = v.replace(/^@/, "");
  return v.trim();
}

export function parseTelegramRef(raw: string): TelegramRef {
  const v = strip(raw);
  if (!v) return { kind: "invalid", reason: "empty" };

  if (ID_RE.test(v)) return { kind: "id", id: v };

  // t.me/+AbCdEf (private invite) and t.me/joinchat/AbCdEf can't be resolved
  // to a person, so never pretend they did.
  if (v.startsWith("+") || /^joinchat\//i.test(v)) {
    return { kind: "invalid", reason: "invite-link" };
  }
  // Leftover slash = a message link (t.me/name/123) or something malformed.
  if (v.includes("/")) return { kind: "invalid", reason: "unrecognized" };

  if (USERNAME_RE.test(v)) return { kind: "username", username: v };

  return { kind: "invalid", reason: "unrecognized" };
}

/** Human-readable explanation of a rejected ref, for the admin UI. */
export function telegramRefError(ref: TelegramRef): string {
  if (ref.kind !== "invalid") return "";
  switch (ref.reason) {
    case "empty":
      return "Enter a Telegram ID, @username or t.me link.";
    case "invite-link":
      return "That is a private invite link. Use the person's numeric Telegram ID or their @username instead.";
    default:
      return "Could not read that. Use a numeric Telegram ID (e.g. 123456789), an @username, or a t.me/username link.";
  }
}
