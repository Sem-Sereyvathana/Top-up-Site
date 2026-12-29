import { prisma } from "@/lib/prisma";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import TopUpForm from "@/components/TopUpForm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Zap } from "lucide-react";
import ProductImage from "@/components/ProductImage";
import { getCurrentUser } from "@/lib/userAuth";
import { buyerIsReseller, unitPriceForBuyerWithRates } from "@/lib/reseller";
import { getResellerRates } from "@/lib/resellerRates";
import { isFirstTopUpOffer } from "@/lib/utils";

export const dynamic = "force-dynamic";

function formProducts(game: any, isReseller: boolean, rates: any, category: string) {
  return game.products.map((p: any) => ({
    id: p.id,
    gameId: game.id,
    category,
    name: p.name,
    amount: p.amount,
    bonus: p.bonus,
    isFirstTopUp: isFirstTopUpProduct(p.supplierOfferId, p.name),
    priceUsd: unitPriceForBuyerWithRates(p, isReseller, game, rates ?? {
      resellerRobuxSendRate: null,
      costRobuxSendRate: null,
      resellerQuickLoginRate: null,
      costQuickLoginRate: null,
    }),
    badge: p.badge,
    imageUrl: p.imageUrl,
    stock: p.stock,
    sortOrder: p.sortOrder,
  }));
}

function TelegramSection({ premium, stars, isReseller, rates }: { premium: any; stars: any; isReseller: boolean; rates: any }) {
  const products = [
    ...formProducts(premium, isReseller, rates, "Premium"),
    ...formProducts(stars, isReseller, rates, "Stars"),
  ];
  const displayName = premium.name || stars.name || "Telegram";
  const displayCurrency = premium.currencyName || stars.currencyName || "Premium & Stars";

  return (
    <TopUpForm
      game={{ id: premium.id, slug: "telegram", name: "Telegram", currencyName: "Stars & Premium", uidLabel: premium.uidLabel || "Telegram Username", uidExample: premium.uidExample || "@username", supplierSlug: "telegram_stars" }}
      products={products}
    />
  );
}

export default async function TelegramPage() {
  const [games, session] = await Promise.all([
    prisma.game.findMany({
      where: { slug: { in: ["telegram-premium", "telegram-stars"] }, active: true },
      include: { products: { where: { active: true }, orderBy: [{ priceUsd: "asc" }, { sortOrder: "asc" }] } },
    }),
    getCurrentUser(),
  ]);
  const premium = games.find((g) => g.slug === "telegram-premium");
  const stars = games.find((g) => g.slug === "telegram-stars");
  if (!premium || !stars) notFound();

  const isReseller = await buyerIsResellerSession(session);
  const rates = isReseller ? await getResellerRates() : null;

  return (
    <>
      <Header />
      <section className="relative overflow-hidden border-b border-fox-border">
        <div className="absolute inset-0 bg-gradient-to-t from-fox-bg via-fox-bg/90 to-fox-bg/70" />
        <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
          <Link href="/#games" className="mb-4 inline-flex items-center gap-2 text-sm text-fox-muted hover:text-fox-primary sm:mb-6">
            <ArrowLeft className="h-4 w-4" /> All games
          </Link>
          <div className="flex items-center gap-4 sm:gap-6">
            <ProductImage
              src={premium.imageUrl}
              alt="Telegram"
              width={224}
              height={224}
              priority
              sizes="112px"
              className="h-20 w-20 rounded-2xl border-2 border-fox-border object-cover shadow-xl sm:h-28 sm:w-28"
            />
            <div>
              <h1 className="font-display text-2xl font-bold sm:text-3xl lg:text-4xl">{premium.name || stars.name || "Telegram"}</h1>
              <div className="mt-2 inline-flex items-center gap-1 rounded-full border border-green-400/30 bg-green-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-green-300">
                <Zap className="h-2.5 w-2.5" /> Instant delivery
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <span className="rounded-full border border-fox-primary/60 bg-fox-primary/10 px-4 py-2 text-sm font-semibold text-fox-primary">{premium.currencyName || stars.currencyName || "Premium + Stars"}</span>
              </div>
            </div>
          </div>
        </div>
      </section>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <TelegramSection premium={premium} stars={stars} isReseller={isReseller} rates={rates} />
      </main>
      <Footer />
    </>
  );
}

async function buyerIsResellerSession(session: { userId: string } | null) {
  return buyerIsReseller(session?.userId);
}
