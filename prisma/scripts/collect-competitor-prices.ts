import { chromium, type Page } from "@playwright/test";
import fs from "node:fs/promises";
import path from "node:path";

const stores = [
  { key: "kiraga", url: "https://kiragamestore.com", maxPages: 80 },
  { key: "moonmlbb", url: "https://moonmlbb.com", maxPages: 120 },
  { key: "pumakh", url: "https://pumakh.com", maxPages: 120 },
  { key: "sabaytopup", url: "https://sabaytopup.com", maxPages: 120 },
  { key: "sabaystore", url: "https://sabaystore.com", maxPages: 160 },
] as const;

type Store = (typeof stores)[number];
type Link = { text: string; href: string };
type OfferCard = { label: string; price: number; soldOut: boolean };
type PageRecord = {
  store: string;
  url: string;
  status: number | null;
  title: string;
  blocked: boolean;
  links: Link[];
  priceTokens: string[];
  offers: OfferCard[];
  text: string;
  collectedAt: string;
};

const sameHost = (a: string, b: string) => {
  try {
    return new URL(a).hostname.replace(/^www\./, "") === new URL(b).hostname.replace(/^www\./, "");
  } catch {
    return false;
  }
};

const normaliseUrl = (href: string) => {
  const url = new URL(href);
  url.hash = "";
  return url.toString().replace(/\/$/, "") || url.origin;
};

async function inspect(page: Page, store: Store, url: string): Promise<PageRecord> {
  let status: number | null = null;
  try {
    const response = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 });
    status = response?.status() ?? null;
    await page.waitForTimeout(1_500);
  } catch {
    // The record is still useful when a page times out after rendering partial content.
  }
  const clean = (value: string | null | undefined) => (value || "").replace(/\s+/g, " ").trim();
  const title = await page.title();
  const text = clean(await page.locator("body").innerText().catch(() => ""));
  const hrefs = await page.locator("a[href]").evaluateAll((elements) => elements.map((element) => ({
    text: (element.textContent || "").replace(/\s+/g, " ").trim(),
    href: (element as HTMLAnchorElement).href,
  })));
  const offers = await page.locator("[data-topup-offer], .package-card, button[data-name][data-price], button:has(.line-clamp-2)").evaluateAll((elements) => elements.map((element) => {
    const el = element as HTMLElement;
    const text = (el.innerText || "").replace(/\s+/g, " ").trim();
    const dataName = el.getAttribute("data-name") || "";
    const dataPrice = el.getAttribute("data-price") || "";
    const labelNode = el.querySelector(".package-card-titletext, .line-clamp-2");
    const priceNode = el.querySelector(".package-card-price");
    const label = (dataName || labelNode?.textContent || text).replace(/\s+/g, " ").trim();
    const priceText = dataPrice || priceNode?.textContent || (text.match(/\$\s*\d+(?:\.\d{1,2})?/) || [""])[0];
    const price = Number((priceText.match(/\d+(?:\.\d{1,2})?/) || [""])[0]);
    return { label, price, soldOut: el.hasAttribute("disabled") || /sold.?out|អស់ស្តុក/i.test(text) };
  }).filter((x) => x.label && x.price > 0));
  const matches = text.match(/(?:USD\s*)?\$\s*\d+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?\s*USD/gi) || [];
  const priceTokens = Array.from(new Set(matches));
  const data = { title, text, links: hrefs, priceTokens, offers };
  const blocked = status === 403 || /security verification|just a moment|checking your browser/i.test(data.text);
  return {
    store: store.key,
    url,
    status,
    title: data.title,
    blocked,
    links: data.links.filter((link) => link.href.startsWith("http") && sameHost(link.href, store.url)).slice(0, 300),
    priceTokens: data.priceTokens,
    offers: data.offers,
    text: data.text.slice(0, 30_000),
    collectedAt: new Date().toISOString(),
  };
}

async function main() {
  const output = path.resolve(process.cwd(), "tmp-research", "competitor-prices.json");
  const browser = await chromium.launch({ headless: true });
  const records: PageRecord[] = [];
  try {
    for (const store of stores) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
      const queue = [store.url];
      const seen = new Set<string>();
      while (queue.length && seen.size < store.maxPages) {
        const candidate = queue.shift()!;
        let url: string;
        try {
          url = normaliseUrl(candidate);
        } catch {
          continue;
        }
        if (!sameHost(url, store.url) || seen.has(url)) continue;
        seen.add(url);
        const record = await inspect(page, store, url);
        records.push(record);
        if (record.blocked) break;
        for (const link of record.links) {
          if (!seen.has(link.href) && queue.length < store.maxPages * 2) queue.push(link.href);
        }
        console.log(`${store.key}: ${seen.size}/${store.maxPages} ${record.status ?? "ERR"} ${url}`);
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, JSON.stringify({ generatedAt: new Date().toISOString(), records }, null, 2));
  const summary = stores.map((store) => {
    const rows = records.filter((record) => record.store === store.key);
    return { store: store.key, pages: rows.length, blocked: rows.some((row) => row.blocked), pagesWithPrices: rows.filter((row) => row.priceTokens.length).length };
  });
  console.log(JSON.stringify({ output, summary }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
