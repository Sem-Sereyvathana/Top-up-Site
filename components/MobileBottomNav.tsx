"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import AccountMenu from "./AccountMenu";
import { LanguageToggle } from "./LanguageProvider";
import { House, Gamepad2, ReceiptText, Store, User, X } from "lucide-react";

const TABS = [
  { href: "/", label: "Home", Icon: House },
  { href: "/game-items", label: "Item", Icon: Gamepad2 },
  { href: "/accounts", label: "Account", Icon: Store },
  { href: "/history", label: "Orders", Icon: ReceiptText },
  { href: "/account", label: "Profile", Icon: User },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function MobileBottomNav() {
  const pathname = usePathname() || "";
  const [mounted, setMounted] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const tabs = [
    { href: "/", label: "Home", Icon: House },
    { href: "/game-items", label: "Item", Icon: Gamepad2 },
    { href: "/accounts", label: "Account", Icon: Store },
    { href: "/history", label: "Orders", Icon: ReceiptText },
    { href: "/account", label: "Profile", Icon: User },
  ];

  useEffect(() => setMounted(true), []);

  if (pathname.startsWith("/admin")) return null;

  return (
    <>
      {profileOpen && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Profile menu">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60" onClick={() => setProfileOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 rounded-t-3xl border-t border-fox-border bg-fox-bg p-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">Profile</h2>
              <button type="button" aria-label="Close" onClick={() => setProfileOpen(false)} className="rounded-lg p-2 text-fox-muted hover:bg-fox-card hover:text-fox-text">
                <X className="h-5 w-5" />
              </button>
            </div>
            <AccountMenu inline onNavigate={() => setProfileOpen(false)} className="mb-3" />
            <div className="flex items-center justify-between rounded-xl border border-fox-border/70 bg-fox-card/60 px-4 py-3">
              <span className="text-sm font-medium">Language</span>
              <LanguageToggle />
            </div>
          </div>
        </div>
      )}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-fox-border/70 bg-fox-bg/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <ul className="mx-auto flex max-w-md items-stretch justify-around px-2 py-1.5">
          {tabs.map(({ href, label, Icon }) => {
            const active = mounted && isActive(pathname, href);
            const profile = href === "/account";
            return (
              <li key={href} className="flex-1">
                {profile ? (
                  <button
                    type="button"
                    onClick={() => setProfileOpen(true)}
                    aria-expanded={profileOpen}
                    className={`flex w-full flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${profileOpen || active ? "text-fox-primary" : "text-fox-muted hover:text-fox-text"}`}
                  >
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full transition-all ${profileOpen || active ? "bg-fox-primary/15 shadow-[0_0_14px] shadow-fox-primary/40" : ""}`}>
                      <Icon className="h-5 w-5" strokeWidth={profileOpen || active ? 2.5 : 2} />
                    </span>
                    {label}
                  </button>
                ) : (
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${active ? "text-fox-primary" : "text-fox-muted hover:text-fox-text"}`}
                  >
                    <span className={`flex h-9 w-9 items-center justify-center rounded-full transition-all ${active ? "bg-fox-primary/15 shadow-[0_0_14px] shadow-fox-primary/40" : ""}`}>
                      <Icon className="h-5 w-5" strokeWidth={active ? 2.5 : 2} />
                    </span>
                    {label}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
