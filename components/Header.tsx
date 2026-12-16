"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import AccountMenu from "./AccountMenu";
import HeaderSearch from "./HeaderSearch";
import CombinedCartButton from "./CombinedCartButton";
import { splitBrandName } from "@/lib/siteBrand";
import { usePublicSettings } from "./PublicSettingsProvider";
import { LanguageToggle } from "./LanguageProvider";


export default function Header() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const isHome = mounted && pathname === "/";
  const [scrolled, setScrolled] = useState(false);
  const { logoUrl, siteName } = usePublicSettings();

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Branding is loaded once by the server-rendered root layout and shared via
  // PublicSettingsProvider, so the header never waits for /api/settings after hydration.

  // First nav item toggles label based on route, but always links home
  const homeItem = { href: "/", label: isHome ? "Home" : "Top up" };
  const NAV = [
    { href: "/game-items", label: "Game" },
    { href: "/accounts", label: "Account" },
    { href: "/history", label: "History" },
  ];
  const fullNav = [homeItem, ...NAV];

  const [brandMain, brandAccent] = splitBrandName(siteName);

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 ${
        scrolled
          ? "border-b border-fox-border/80 bg-fox-bg/80 backdrop-blur-xl shadow-lg shadow-black/30"
          : "border-b border-transparent bg-fox-bg/40 backdrop-blur-md"
      }`}
    >
      {/* Gradient top hairline */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-fox-primary/70 to-transparent opacity-60" />

      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2 group">
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoUrl}
              alt={siteName}
              className="h-16 w-16 shrink-0 rounded-2xl object-contain transition-transform duration-300 group-hover:scale-110"
            />
          ) : (
            <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-fox-primary to-fox-accent shadow-lg shadow-fox-primary/30 transition-all duration-300 group-hover:scale-110 group-hover:rotate-6 group-hover:shadow-fox-primary/60">
              <span className="absolute inset-0 rounded-xl bg-gradient-to-br from-fox-primary to-fox-accent opacity-60 blur-lg transition-opacity duration-300 group-hover:opacity-90 -z-10" />
              <svg viewBox="0 0 24 24" fill="none" className="h-9 w-9 text-black">
                <path
                  d="M12 2L3 7v6c0 5 3.5 9 9 10 5.5-1 9-5 9-10V7l-9-5z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <circle cx="9" cy="11" r="1.5" fill="currentColor" />
                <circle cx="15" cy="11" r="1.5" fill="currentColor" />
                <path
                  d="M9 15s1 2 3 2 3-2 3-2"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                />
              </svg>
            </div>
          )}
          <div className="flex flex-col leading-none">
            <span className="font-display text-xl font-bold tracking-tight uppercase">
              {brandMain}
              {brandAccent && <span className="text-fox-primary">{brandAccent}</span>}
            </span>
            <span className="text-[10px] text-fox-muted tracking-widest">
              INSTANT · SECURE · 24/7
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1 rounded-full border border-fox-border/70 bg-fox-card/50 px-2 py-1.5 backdrop-blur-md">
          {fullNav.map((item) => {
            const active = mounted && (
              item.href === "/"
                ? pathname === "/"
                : pathname?.startsWith(item.href)
            );            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative px-4 py-1.5 text-sm font-medium rounded-full transition-all duration-300 ${
                  active
                    ? "text-black"
                    : "text-fox-text/80 hover:text-fox-primary"
                }`}
              >
                {active && (
                  <span className="absolute inset-0 rounded-full bg-gradient-to-r from-fox-primary to-fox-accent shadow-md shadow-fox-primary/40 -z-0" />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          {/* Site-wide search — games, game items and accounts. Same round
              icon + floating panel on every screen size (the old mobile
              full-width bar squeezed the header and looked broken). */}
          <HeaderSearch />
          {/* Combined cart button — its badge adds up BOTH marketplace carts
              (Game Items + Accounts) since they're paid together now. */}
          {(pathname?.startsWith("/game-items") || pathname?.startsWith("/accounts")) && (
            <CombinedCartButton />
          )}
          <span className="hidden md:inline-flex">
            <LanguageToggle compact />
          </span>
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
