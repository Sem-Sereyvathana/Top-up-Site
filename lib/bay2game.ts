// Bay2Game supplier client — mirror of lib/fazercards.ts safety rules:
//   * Every purchase carries a unique `reference` (their idempotency key).
//     Retrying the same reference never buys twice.
//   * "Definitely did not charge us" is a hard failure; "not sure"
//     (timeout, 5xx) is NEVER treated as failure — the order waits and is
//     re-checked with the same reference.
//
// Config: BAY2GAME_API_KEY env var (never committed). Base URL overridable
// for tests via BAY2GAME_BASE_URL.
const BASE_URL = (process.env.BAY2GAME_BASE_URL || "https://api.bay2game.com/api").replace(/\/+$/, "");

export function isBay2GameConfigured(): boolean {
  const k = (process.env.BAY2GAME_API_KEY || "").trim();
  return k.length > 0 && !k.toLowerCase().startsWith("put-your");
}

export class B2gError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export type B2gFailure = "nofunds" | "soldout" | "rejected" | "ambiguous";

const NO_FUNDS = ["insufficient", "balance", "no funds", "not enough"];
const NO_STOCK = ["out of stock", "sold out", "unavailable", "not available", "inactive"];

export function classifyB2gError(err: unknown): B2gFailure {
  if (!(err instanceof B2gError)) return "ambiguous";
  const text = err.message.toLowerCase();
  if (err.status === 429) return "ambiguous";
  if (err.status === 402 || NO_FUNDS.some((w) => text.includes(w))) return "nofunds";
  if ([400, 401, 403, 404].includes(err.status)) {
    return NO_STOCK.some((w) => text.includes(w)) ? "soldout" : "rejected";
  }
  return "ambiguous";
}

async function b2g(path: string, params: Record<string, string>, timeoutMs = 20000): Promise<any> {
  const url = new URL(BASE_URL + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res: Response;
  try {
    res = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json", "User-Agent": "sharustore-site" },
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (err: any) {
    throw new B2gError(0, err?.name === "AbortError" ? "timeout" : String(err?.message || err));
  } finally {
    clearTimeout(timer);
  }

  const text = await res.text().catch(() => "");
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message = (typeof data?.message === "string" && data.message) || `HTTP ${res.status}`;
    throw new B2gError(res.status, message);
  }
  // Bay2Game signals business failures in-body: {status:"ERROR"|"FAILED", message}
  if (data && (data.status === "ERROR" || data.status === "FAILED")) {
    throw new B2gError(res.status === 200 ? 400 : res.status, String(data.message || "supplier error"));
  }
  return data;
}

function key(): string {
  return (process.env.BAY2GAME_API_KEY || "").trim();
}

// ---------------------------------------------------------------- API surface

export interface B2gCategory {
  game_code: string;
  name: string;
  description: string | null;
  image_url: string | null;
  type: string; // "api_recharge" | "giftcard"
  game_fields: string[]; // e.g. ["userid","serverid"]
}

export async function b2gProfile(): Promise<{ balance: number; total_orders: number } | null> {
  const d = await b2g("/profile", { api_key: key() });
  return d?.user ? { balance: Number(d.user.balance), total_orders: Number(d.user.total_orders) } : null;
}

export async function b2gCategories(): Promise<B2gCategory[]> {
  const d = await b2g("/categories", { api_key: key() });
  return Array.isArray(d?.categories) ? d.categories : [];
}

export interface B2gProduct {
  id: number;
  product_code: string;
  name: string;
  sell_price: number; // USD, what ONE unit costs us
  status: string;
}

export async function b2gProducts(gameCode: string): Promise<B2gProduct[]> {
  const d = await b2g("/products", { api_key: key(), game_code: gameCode });
  return Array.isArray(d?.products) ? d.products : [];
}

export interface B2gOrderResult {
  reference: string;
  status: "success" | "failed" | "pending";
  amount: number | null;
  productName: string | null;
  transactionId: string | null;
  raw: any;
}

/** Place a top-up order. `reference` must be unique per purchase attempt (idempotency). */
export async function b2gCreateOrder(opts: {
  productCode: string;
  gameUserId: string;
  gameZoneId?: string | null;
  reference: string;
}): Promise<B2gOrderResult> {
  const params: Record<string, string> = {
    api_key: key(),
    product_code: opts.productCode,
    game_user_id: opts.gameUserId,
    reference: opts.reference,
  };
  if (opts.gameZoneId) params.game_zone_id = opts.gameZoneId;
  const d = await b2g("/create_order", params);
  // SUCCESS -> completed instantly (or async; check_order is the truth).
  // FAILED -> a definite refusal (e.g. insufficient balance).
  const status = String(d?.status || "").toUpperCase();
  return {
    reference: String(d?.reference || opts.reference),
    status: status === "SUCCESS" ? "success" : status === "FAILED" ? "failed" : "pending",
    amount: d?.amount != null ? Number(d.amount) : null,
    productName: d?.product_name ? String(d.product_name) : null,
    transactionId: d?.transaction_id ? String(d.transaction_id) : null,
    raw: d,
  };
}

/** Poll order status by reference. Never throws for "not found yet" — returns pending. */
export async function b2gCheckOrder(reference: string): Promise<B2gOrderResult> {
  try {
    const d = await b2g("/check_order", { api_key: key(), reference });
    const s = String(d?.order?.status || d?.status || "").toLowerCase();
    return {
      reference,
      status: s === "success" ? "success" : s === "failed" ? "failed" : "pending",
      amount: d?.order?.amount != null ? Number(d.order.amount) : null,
      productName: d?.order?.product_name ? String(d.order.product_name) : null,
      transactionId: d?.order?.transaction_id ? String(d.order.transaction_id) : null,
      raw: d,
    };
  } catch (err) {
    if (err instanceof B2gError && err.status === 400 && /not found/i.test(err.message)) {
      return { reference, status: "pending", amount: null, productName: null, transactionId: null, raw: null };
    }
    throw err;
  }
}
