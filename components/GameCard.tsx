"use client";

import Link from "next/link";
import ProductImage from "./ProductImage";
import { useLocalizedText } from "./LanguageProvider";

interface GameCardProps {
  slug: string;
  name: string;
  publisher?: string | null;
  currencyName: string;
  imageUrl: string;
  featured?: boolean;
  active?: boolean;
}

function GameCardContent({
  name,
  imageUrl,
  featured,
  active,
  priority = false,
}: {
  name: string;
  imageUrl: string;
  featured?: boolean;
  active: boolean;
  priority?: boolean;
}) {
  const text = useLocalizedText();
  return (
    <div className="relative flex h-full flex-col items-center rounded-2xl border border-fox-border/60 bg-fox-card p-2 sm:p-5 transition-all duration-500 group-hover:border-transparent group-hover:bg-fox-card/90">
      <div className="relative w-full aspect-square overflow-hidden rounded-xl bg-fox-surface mb-2 sm:mb-4">
        <div
          className={
            active
              ? "absolute inset-0 overflow-hidden bg-gradient-to-br from-fox-primary/20 to-fox-accent/10 transition-transform duration-700 ease-out group-hover:scale-110"
              : "absolute inset-0 overflow-hidden bg-gradient-to-br from-fox-primary/20 to-fox-accent/10 grayscale opacity-50"
          }
        >
          <ProductImage
            src={imageUrl}
            alt={name}
            width={480}
            height={480}
            sizes="(max-width: 640px) 30vw, (max-width: 1024px) 30vw, 220px"
            priority={priority}
            className="h-full w-full object-cover"
          />
        </div>

        {active && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
            <div className="absolute -inset-y-1 -left-full w-1/2 rotate-12 bg-gradient-to-r from-transparent via-white/25 to-transparent transition-all duration-700 ease-out group-hover:left-[150%]" />
          </div>
        )}

        {active && featured && (
          <div className="absolute top-2 left-2 badge-best flex items-center gap-1 text-[9px]">
            <svg className="h-2.5 w-2.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2l3 7h7l-5.5 4 2 7L12 16l-6.5 4 2-7L2 9h7z" />
            </svg>
            HOT
          </div>
        )}

        {!active && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50">
            <span className="rounded-full border border-fox-border/80 bg-fox-card/90 px-2 py-0.5 text-[9px] sm:px-3 sm:py-1 sm:text-[10px] font-bold uppercase tracking-wider text-fox-muted">
              {text("Coming Soon", "នឹងមកដល់ឆាប់ៗនេះ")}
            </span>
          </div>
        )}
      </div>

      <h3
        className={
          active
            ? "font-display font-bold text-xs sm:text-base text-center leading-tight mb-2 sm:mb-3 line-clamp-2 transition-colors duration-300 group-hover:text-fox-gold"
            : "font-display font-bold text-xs sm:text-base text-center leading-tight mb-2 sm:mb-3 line-clamp-2 text-fox-muted"
        }
      >
        {name}
      </h3>

      <button
        type="button"
        disabled={!active}
        className={
          active
            ? "mt-auto w-full rounded-xl bg-gradient-to-r from-fox-primary to-fox-accent py-1.5 text-[11px] sm:py-2.5 sm:text-sm font-bold text-black uppercase tracking-wider transition-all duration-300 group-hover:shadow-lg group-hover:shadow-fox-primary/40 group-hover:scale-[1.03] active:scale-[0.97]"
            : "mt-auto w-full cursor-not-allowed rounded-xl bg-fox-surface py-1.5 text-[11px] sm:py-2.5 sm:text-sm font-bold text-fox-muted uppercase tracking-wider"
        }
      >
        {active ? "Top Up" : text("Coming Soon", "នឹងមកដល់ឆាប់ៗនេះ")}
      </button>
    </div>
  );
}

export default function GameCard({ slug, name, publisher, currencyName, imageUrl, featured, active = true, priority = false }: GameCardProps & { priority?: boolean }) {
  const text = useLocalizedText();
  if (!active) {
    return (
      <div
        aria-disabled="true"
        title={name + " (" + text("Coming Soon", "នឹងមកដល់ឆាប់ៗនេះ") + ")"}
        className="game-card group relative block h-full cursor-not-allowed rounded-2xl opacity-70"
      >
        <GameCardContent name={name} imageUrl={imageUrl} featured={featured} active={false} priority={false} />
      </div>
    );
  }

  return (
    <Link
      href={"/games/" + slug}
      className="game-card group relative block h-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-fox-primary/60"
    >
      <span
        className="pointer-events-none absolute -inset-[1px] rounded-2xl bg-gradient-to-br from-fox-primary via-fox-accent to-fox-gold opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        aria-hidden
      />
      <GameCardContent
        name={name}
        imageUrl={imageUrl}
        featured={featured}
        active={true}
        priority={priority}
      />
      </Link>
  );
}
