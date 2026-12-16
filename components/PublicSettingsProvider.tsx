"use client";

import { createContext, useContext } from "react";

export interface PublicSettingsValue {
  logoUrl: string | null;
  siteName: string;
  supportTelegram: string | null;
  supportChannel: string | null;
  announcement: string | null;
  announcementTone: string | null;
}

const PublicSettingsContext = createContext<PublicSettingsValue | null>(null);

export function PublicSettingsProvider({
  value,
  children,
}: {
  value: PublicSettingsValue;
  children: React.ReactNode;
}) {
  return (
    <PublicSettingsContext.Provider value={value}>
      {children}
    </PublicSettingsContext.Provider>
  );
}

export function usePublicSettings() {
  const value = useContext(PublicSettingsContext);
  if (!value) {
    throw new Error("usePublicSettings must be used inside PublicSettingsProvider");
  }
  return value;
}
