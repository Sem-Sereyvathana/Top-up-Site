"use client";

import { createContext, useCallback, useContext, useMemo } from "react";

interface CurrencyContextValue {
  format: (usd: number) => string;
}

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const format = useCallback((usd: number) => `$${usd.toFixed(2)}`, []);
  const value = useMemo(() => ({ format }), [format]);
  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error("useCurrency must be used within a CurrencyProvider");
  return ctx;
}
