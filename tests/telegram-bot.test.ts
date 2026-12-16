import assert from "node:assert/strict";
import {
  buildBotReply,
  normalizeCommand,
  telegramWebhookSecret,
  verifyTelegramWebhookSecret,
} from "../lib/telegramBot";
import { toTelegramUrl } from "../lib/telegramLink";

// Unit tests for the Telegram bot command logic (lib/telegramBot.ts).
// Deliberately DB-free and env-driven — run with: tsx tests/telegram-bot.test.ts

// ── normalizeCommand ────────────────────────────────────────────────────────

assert.equal(normalizeCommand("/start"), "/start");
assert.equal(normalizeCommand("/START"), "/start");
assert.equal(normalizeCommand("/start@my_store_bot"), "/start");
assert.equal(normalizeCommand("/MyId@OtherBot"), "/myid");
assert.equal(normalizeCommand("/myid 555"), "/myid"); // arguments dropped
assert.equal(normalizeCommand("/setup_topics"), "/setup_topics");
assert.equal(normalizeCommand("  /help  "), "/help");
assert.equal(normalizeCommand("hello"), "hello"); // plain text passes through
assert.equal(normalizeCommand(""), "");

// ── Webhook secret derivation ───────────────────────────────────────────────

process.env.JWT_SECRET = "x".repeat(32);
const secret = telegramWebhookSecret();
assert.ok(secret && secret.length === 64, "secret is a 64-char hex HMAC");
assert.equal(verifyTelegramWebhookSecret(secret), true, "header matching secret verifies");
assert.equal(verifyTelegramWebhookSecret("deadbeef"), false, "wrong secret rejected");
assert.equal(verifyTelegramWebhookSecret(null), false, "missing header rejected");

process.env.JWT_SECRET = "short";
assert.equal(telegramWebhookSecret(), null, "weak JWT_SECRET disables the webhook");
delete process.env.JWT_SECRET;
assert.equal(telegramWebhookSecret(), null, "missing JWT_SECRET disables the webhook");

// ── /start ──────────────────────────────────────────────────────────────────

const privateCtx = {
  command: "/start",
  fromId: 123456789,
  fromUsername: "customer_one",
  chatId: 123456789,
  isPrivate: true,
  siteName: "SharuStore",
  siteUrl: "https://sharustore.onrender.com",
  channelUrl: "https://t.me/sharustore",
};

const start = buildBotReply(privateCtx);
assert.ok(start, "/start gets a reply in private chat");
assert.ok(start!.text.includes("SharuStore"), "welcome names the site");
assert.ok(start!.text.includes("<b>SharuStore</b>"), "site name is HTML-bolded");
assert.deepEqual(start!.keyboard, [
  [
    { text: "🎮 Visit SharuStore", url: "https://sharustore.onrender.com" },
    { text: "📢 Join Channel", url: "https://t.me/sharustore" },
  ],
]);

assert.equal(buildBotReply({ ...privateCtx, isPrivate: false }), null,
  "/start is ignored in groups (no spam)");

// Buttons hide when the URL isn't configured
const startNoUrls = buildBotReply({ ...privateCtx, siteUrl: null, channelUrl: null });
assert.deepEqual(startNoUrls!.keyboard, [], "no URLs → no buttons");

// HTML-escaping: a malicious site name can't inject markup
const evil = buildBotReply({ ...privateCtx, siteName: '<b>x</b><script src="e">' });
assert.ok(!evil!.text.includes("<script"), "site name is escaped");
assert.ok(evil!.text.includes("&lt;script"), "escaped site name renders as text");

// ── /help ───────────────────────────────────────────────────────────────────

const help = buildBotReply({ ...privateCtx, command: "/help" });
assert.ok(help, "/help gets a reply");
assert.ok(help!.text.includes("/myid"), "help lists /myid");
assert.ok(help!.keyboard.length === 1, "help carries the menu buttons");

// ── /myid ───────────────────────────────────────────────────────────────────

const myid = buildBotReply({ ...privateCtx, command: "/myid" });
assert.ok(myid!.text.includes("<code>123456789</code>"), "private /myid shows the user id");
assert.ok(myid!.text.includes("@customer_one"), "username shown");
assert.ok(!myid!.text.includes("Chat ID"), "no chat id line in private chat");
assert.deepEqual(myid!.keyboard, [], "/myid has no buttons");

const groupMyid = buildBotReply({ ...privateCtx, command: "/myid", isPrivate: false, chatId: -1001234567890 });
assert.ok(groupMyid!.text.includes("<code>-1001234567890</code>"), "group /myid shows the chat id");

// Username containing HTML stays inert
const myidEvil = buildBotReply({ ...privateCtx, command: "/myid", fromUsername: '<i>x</i>' });
assert.ok(!myidEvil!.text.includes("<i>"), "username is escaped");
assert.ok(myidEvil!.text.includes("@&lt;i&gt;x&lt;/i&gt;"), "escaped username present");

// ── Unknown command / edge cases ────────────────────────────────────────────

assert.equal(buildBotReply({ ...privateCtx, command: "/buy" }), null, "unknown command ignored");
assert.equal(buildBotReply({ ...privateCtx, command: "" }), null, "empty command ignored");

// ── Channel URL helper (already covered upstream, sanity only) ──────────────

assert.equal(toTelegramUrl("@sharustore"), "https://t.me/sharustore");
assert.equal(toTelegramUrl("https://t.me/+AbCdEf123"), "https://t.me/+AbCdEf123");

console.log("✓ all telegram-bot tests passed");
