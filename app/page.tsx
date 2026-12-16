import { getPublicStorefrontCatalog } from "@/lib/publicCatalog";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import GameFilterBar from "@/components/GameFilterBar";
import HeroCarousel from "@/components/HeroCarousel";
import { getGameIdConfig } from "@/lib/gameIdConfig";
import WelcomeMarqueeItems from "@/components/WelcomeMarqueeItems";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [games, banners] = await getPublicStorefrontCatalog();

  const telegramPremium = games.find((game) => game.slug === "telegram-premium");
  const telegramStars = games.find((game) => game.slug === "telegram-stars");
  const gamesForFilter = [
    ...games
      .filter((game) => game.slug !== "telegram-premium" && game.slug !== "telegram-stars")
      .map((game) => ({
        id: game.id,
        slug: game.slug,
        name: game.name,
        publisher: game.publisher,
        currencyName: game.currencyName,
        imageUrl: game.imageUrl,
        featured: game.featured,
        active: game.active,
        hasServer: !!getGameIdConfig(game.slug)?.needsServer,
      })),
    ...(telegramPremium && telegramStars
      ? [{
          id: "telegram-combined",
          slug: "telegram",
          name: telegramPremium.name,
          publisher: telegramPremium.publisher || "Telegram",
          currencyName: telegramPremium.currencyName,
          imageUrl: telegramPremium.imageUrl,
          featured: telegramPremium.featured || telegramStars.featured,
          active: telegramPremium.active && telegramStars.active,
          hasServer: false,
        }]
      : []),
  ];

  return (
    <>
      <Header />

      {/* 1. Running Marquee Welcome Banner */}
      <div className="relative overflow-hidden bg-gradient-to-r from-blue-600 via-purple-600 to-blue-600 py-2.5 text-white font-bold text-xs sm:text-sm tracking-wide shadow-md">
        <div
          className="flex w-max animate-marquee space-x-8 whitespace-nowrap"
          style={{ animationDuration: "60s" }}
        >
          {/* Short text, so it's repeated enough times to fill wide screens
              and loop seamlessly (the animation shifts by exactly half). */}
          <WelcomeMarqueeItems count={20} />
        </div>
      </div>

      {/* 2. Display Ad Banner Carousel */}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
        <HeroCarousel banners={banners} />
      </section>

      {/* 3. Game categories: filter pills + grid */}
      <section id="games" className="relative mx-auto max-w-7xl px-4 pt-6 pb-16 sm:px-6 lg:px-8">
        {games.length === 0 ? (
          <div className="text-center py-16 text-fox-muted">
            <p>
              No games available. Run{" "}
              <code className="text-fox-primary font-mono">npm run db:seed</code> to populate.
            </p>
          </div>
        ) : (
          <GameFilterBar games={gamesForFilter} />
        )}
      </section>

      <Footer />
    </>
  );
}