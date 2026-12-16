"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type Language = "en" | "km";

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
}

const STORAGE_KEY = "sharustore-language";
const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === "en" || saved === "km") setLanguageState(saved);
    } catch {
      // Private browsing or blocked storage: English remains the safe fallback.
    }
  }, []);

  function setLanguage(next: Language) {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The preference still applies for this session.
    }
  }

  const value = useMemo(() => ({ language, setLanguage }), [language]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}

/** Select customer-facing copy for the active storefront language. */
export function useLocalizedText() {
  const { language } = useLanguage();
  return (english: string, khmer: string) => language === "km" ? khmer : english;
}

// Customer-facing API error codes -> [English, Khmer]. The server sends a
// stable `code`; the page picks the language from the toggle.
const API_ERROR_TEXT: Record<string, [string, string]> = {
  PRODUCT_PAUSED: [
    "Ordering this product is temporarily paused. We'll reopen it soon.",
    "ការបញ្ជាទិញផលិតផលនេះកំពុងផ្អាកជាបណ្តោះអាសន្ន។ យើងនឹងបើកវិញឆាប់ៗនេះ។",
  ],
  SOLD_OUT: ["Sold out", "អស់ហើយ"],
  STOCK_NOT_ENOUGH: ["Stock is not enough", "ស្តុកមិនគ្រប់គ្រាន់ទេ"],
  WALLET_INSUFFICIENT: [
    "Your wallet balance is not enough. Please top up or pay with QR.",
    "សមតុល្យ Wallet មិនគ្រប់គ្រាន់ទេ។ សូម Top up ឬបង់តាម QR។",
  ],
  PROMO_LIMIT_REACHED: [
    "That promo code just reached its usage limit. Please continue without it.",
    "កូដ promo នេះបានដល់ចំនួនកំណត់ហើយ។ សូមបន្តដោយមិនប្រើវា។",
  ],
  POINTS_CHANGED: [
    "Your points balance changed. Please refresh and try again.",
    "ពិន្ទុរបស់អ្នកបានផ្លាស់ប្តូរ។ សូម refresh ហើយព្យាយាមម្តងទៀត។",
  ],
};

type ApiErrorBody = { error?: string; code?: string; productName?: string } | null | undefined;

/** Turn an API error response into one-language text for the active toggle. */
export function useLocalizedApiError() {
  const { language } = useLanguage();
  return (data: ApiErrorBody, fallbackEnglish: string, fallbackKhmer: string) => {
    const entry = data?.code ? API_ERROR_TEXT[data.code] : undefined;
    if (entry) {
      if (data?.code === "SOLD_OUT" && data.productName) {
        return language === "km" ? `"${data.productName}" អស់ហើយ` : `"${data.productName}" is sold out`;
      }
      return language === "km" ? entry[1] : entry[0];
    }
    return data?.error || (language === "km" ? fallbackKhmer : fallbackEnglish);
  };
}

export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage } = useLanguage();
  return (
    <div
      className={`inline-flex items-center rounded-xl border border-fox-border/70 bg-fox-card/70 p-1 ${compact ? "gap-0.5" : "gap-1"}`}
      role="group"
      aria-label={language === "km" ? "ភាសា" : "Language"}
    >
      <button
        type="button"
        onClick={() => setLanguage("en")}
        aria-pressed={language === "en"}
        className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
          language === "en" ? "bg-fox-primary text-black" : "text-fox-muted hover:text-fox-text"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage("km")}
        aria-pressed={language === "km"}
        className={`min-h-8 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
          language === "km" ? "bg-fox-primary text-black" : "text-fox-muted hover:text-fox-text"
        }`}
      >
        ខ្មែរ
      </button>
    </div>
  );
}
