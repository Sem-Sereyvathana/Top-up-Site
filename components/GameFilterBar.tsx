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

// Regional families: games with multiple server/region variants get their own
// named section; everything else lands in "Other Games". Order matters.
function isMlbb(game: GameForFilter): boolean {
  const slug = game.slug.toLowerCase();
  const name = game.name.toLowerCase();
  return slug.startsWith("mobile-legends") || name.includes("mobile legends");
}

function isFreeFire(game: GameForFilter): boolean {
  const slug = game.slug.toLowerCase();
  const name = game.name.toLowerCase();
  return slug.startsWith("free-fire") || name.includes("free fire");
}

function isValorant(game: GameForFilter): boolean {
  const slug = game.slug.toLowerCase();
  const name = game.name.toLowerCase();
  return slug.startsWith("valorant") || name.includes("valorant");
}

// Shorten regional names for the Valorant section: "Valorant (Philippines)" -> "Valorant PH"
const VALORANT_REGION: Record<string, string> = {
  kh: "KH", ph: "PH", vn: "VN", indonesia: "INDO", india: "IN", singapore: "SG", malaysia: "MY",
};
function shortValorantName(game: GameForFilter): string {
  const m = game.name.match(/valorant\s*\(([^)]+)\)/i);
  if (m) {
    const key = m[1].trim().toLowerCase();
    return VALORANT_REGION[key] ? `Valorant ${VALORANT_REGION[key]}` : game.name;
  }
  const slugSuffix = game.slug.toLowerCase().replace(/^valorant-/, "");
  return VALORANT_REGION[slugSuffix] ? `Valorant ${VALORANT_REGION[slugSuffix]}` : game.name;
}

export default function GameFilterBar({ games }: { games: GameForFilter[] }) {
  const text = useLocalizedText();
  const trending = games.filter((g) => g.featured).slice(0, 16);
  const mlbb = games.filter((g) => !g.featured && isMlbb(g));
  const freeFire = games.filter((g) => !g.featured && isFreeFire(g));
  const valorant = games.filter((g) => !g.featured && isValorant(g));
  const others = games.filter((g) => !g.featured && !isMlbb(g) && !isFreeFire(g) && !isValorant(g));

  const sections = [
    { key: "others", title: "Other Games", kh: "ហ្គេមផ្សេងៗ", games: others },
    { key: "mlbb", title: "MLBB", kh: "MLBB", games: mlbb },
    { key: "free-fire", title: "Free Fire", kh: "Free Fire", games: freeFire },
    { key: "valorant", title: "Valorant", kh: "វ៉ាឡង់ត", games: valorant },
  ].filter((s) => s.games.length > 0);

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
                  slug={game.slug === "telegram-premium" || game.slug === "telegram-stars" ? "telegram" : game.slug}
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
        {sections.map((section) => (
          <section key={section.key}>
            <div className="mb-3 flex items-center gap-2">
              <span className="text-fox-primary" aria-hidden>🎮</span>
              <h2 className="font-display text-base font-bold sm:text-lg">{text(section.title, section.kh)}</h2>
            </div>
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
              {section.games.map((game, i) => (
                <div key={game.id} className="fade-up" style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
                  <GameCard slug={game.slug} name={section.key === "valorant" ? shortValorantName(game) : game.name} publisher={game.publisher} currencyName={game.currencyName} imageUrl={game.imageUrl} featured={game.featured} active={game.active} priority={i < 4} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {games.length === 0 && (
        <div className="text-center py-16 text-fox-muted">
          <p>{text("No games available yet.", "មិនទាន់មានហ្គេមទេ។")}</p>
        </div>
      )}
    </div>
  );
}
