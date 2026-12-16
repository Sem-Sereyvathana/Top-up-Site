"use client";

import GameCard from "@/components/GameCard";
import TrendingGameCard from "@/components/TrendingGameCard";
import { useLocalizedText } from "./LanguageProvider";

interface GameForFilter {
  id: string;
  slug: string;
  name: string;
  publisher: string | null;
  currencyName: string;
  imageUrl: string;
  featured: boolean;
  active: boolean;
  hasServer: boolean;
}

function categoryFor(game: GameForFilter): "MLBB" | "Free Fire" | "Valorant" | "Others" {
  const slug = game.slug.toLowerCase();
  const name = game.name.toLowerCase();
  if (slug.startsWith("mobile-legends") || slug === "full-ticket" || name.includes("mobile legends")) return "MLBB";
  if (slug.startsWith("free-fire") || name.includes("free fire")) return "Free Fire";
  if (slug.startsWith("valorant") || name.includes("valorant")) return "Valorant";
  return "Others";
}

const CATEGORY_ORDER: Array<"MLBB" | "Free Fire" | "Valorant" | "Others"> = ["Others", "MLBB", "Free Fire", "Valorant"];

export default function GameFilterBar({ games }: { games: GameForFilter[] }) {
  const text = useLocalizedText();
  const trending = games.filter((g) => g.featured).slice(0, 12);

  return (
    <div>
      {trending.length > 0 && (
        <div className="mb-8">
          <div className="mb-3 flex items-center gap-2">
            <span className="text-fox-gold" aria-hidden>★</span>
            <h2 className="font-display text-base font-bold sm:text-lg">{text("Trending", "កំពុងពេញនិយម")}</h2>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
            {trending.map((game, i) => (
              <div key={game.id} className="fade-up" style={{ animationDelay: `${Math.min(i, 8) * 50}ms` }}>
                <TrendingGameCard
                  slug={game.slug}
                  name={game.name}
                  imageUrl={game.imageUrl}
                  active={game.active}
                  priority={i < 4}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-10">
        {CATEGORY_ORDER.map((category) => {
          const categoryGames = games.filter((game) => categoryFor(game) === category && !game.featured && (category === "MLBB" || !game.hasServer));
          if (categoryGames.length === 0) return null;
          return (
            <section key={category}>
              <div className="mb-3 flex items-center gap-2">
                <span className="text-fox-primary" aria-hidden>🎮</span>
                <h2 className="font-display text-base font-bold sm:text-lg">{text(category, category === "MLBB" ? "MLBB" : category === "Free Fire" ? "Free Fire" : category === "Valorant" ? "Valorant" : "ផ្សេងៗ")}</h2>
              </div>
              <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
                {categoryGames.map((game, i) => (
                  <div key={game.id} className="fade-up" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
                    <GameCard slug={game.slug} name={game.name} publisher={game.publisher} currencyName={game.currencyName} imageUrl={game.imageUrl} featured={game.featured} active={game.active} priority={i < 4} />
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {games.filter((game) => !game.featured && game.hasServer && categoryFor(game) !== "MLBB").length > 0 && (
          <section>
            <div className="mb-3 flex items-center gap-2">
              <span className="text-fox-primary" aria-hidden>🌐</span>
              <h2 className="font-display text-base font-bold sm:text-lg">{text("Games with Servers", "ហ្គេមដែលមាន Server")}</h2>
            </div>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
              {games.filter((game) => !game.featured && game.hasServer && categoryFor(game) !== "MLBB").map((game, i) => (
                <div key={game.id} className="fade-up" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
                  <GameCard slug={game.slug} name={game.name} publisher={game.publisher} currencyName={game.currencyName} imageUrl={game.imageUrl} featured={game.featured} active={game.active} priority={i < 4} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>

      {games.length === 0 && (
        <div className="text-center py-16 text-fox-muted">
          <p>{text("No games available yet.", "មិនទាន់មានហ្គេមទេ។")}</p>
        </div>
      )}
    </div>
  );
}
