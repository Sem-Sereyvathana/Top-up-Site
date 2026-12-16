import assert from "node:assert/strict";
import { parseTelegramRef, telegramRefError } from "../lib/telegramRef";

// Unit tests for the Telegram ref parser (lib/telegramRef.ts).
// Run with: tsx tests/telegram-ref.test.ts

// ── Numeric IDs ─────────────────────────────────────────────────────────────

assert.deepEqual(parseTelegramRef("123456789"), { kind: "id", id: "123456789" });
assert.deepEqual(parseTelegramRef(" 123456789 "), { kind: "id", id: "123456789" });
assert.deepEqual(parseTelegramRef("tg://user?id=123456789"), { kind: "id", id: "123456789" });

// Real Telegram ids are long (9–10 digits) — very short numbers are almost
// always typos, and granting reseller prices to the wrong person is costly.
assert.equal(parseTelegramRef("tg://user?id=1").kind, "invalid");
assert.equal(parseTelegramRef("1234").kind, "invalid");
assert.deepEqual(parseTelegramRef("12345"), { kind: "id", id: "12345" });

// Zero-leading numbers are phone numbers, not Telegram ids — never match.
assert.equal(parseTelegramRef("012345678").kind, "invalid");

// ── Usernames / handles ─────────────────────────────────────────────────────

assert.deepEqual(parseTelegramRef("@sharustore"), { kind: "username", username: "sharustore" });
assert.deepEqual(parseTelegramRef("sharustore"), { kind: "username", username: "sharustore" });
assert.deepEqual(parseTelegramRef("t.me/sharustore"), { kind: "username", username: "sharustore" });
assert.deepEqual(parseTelegramRef("https://t.me/sharustore"), { kind: "username", username: "sharustore" });
assert.deepEqual(parseTelegramRef("https://telegram.me/sharustore"), { kind: "username", username: "sharustore" });
assert.deepEqual(parseTelegramRef("https://www.t.me/sharustore"), { kind: "username", username: "sharustore" });

// Usernames must start with a letter and be 5–32 chars.
assert.equal(parseTelegramRef("_underscore").kind, "invalid");
assert.equal(parseTelegramRef("1number").kind, "invalid");
assert.equal(parseTelegramRef("abcd").kind, "invalid"); // too short

// ── Invite / message links are rejected ─────────────────────────────────────

assert.equal(parseTelegramRef("https://t.me/+AbCdEf123").kind, "invalid");
assert.equal(parseTelegramRef("t.me/+AbCdEf").kind, "invalid");
assert.equal(parseTelegramRef("https://t.me/joinchat/AbCdEf123").kind, "invalid");
assert.equal(parseTelegramRef("https://t.me/sharustore/123").kind, "invalid"); // message link
assert.equal(parseTelegramRef("").kind, "invalid");
assert.equal(parseTelegramRef("   ").kind, "invalid");

// ── Error messages are human-readable ───────────────────────────────────────

assert.ok(telegramRefError({ kind: "invalid", reason: "empty" }).length > 0);
assert.ok(telegramRefError({ kind: "invalid", reason: "invite-link" }).length > 0);
assert.ok(telegramRefError({ kind: "invalid", reason: "unrecognized" }).length > 0);
assert.equal(telegramRefError({ kind: "id", id: "1" }), "");

console.log("✓ all telegram-ref tests passed");
