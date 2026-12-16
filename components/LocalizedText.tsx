"use client";

import { useLocalizedText } from "./LanguageProvider";

// Inline one-language label for places where calling the hook directly is
// awkward (deeply nested JSX, conditional blocks). Follows the toggle.
export default function T({ en, km }: { en: string; km: string }) {
  const text = useLocalizedText();
  return <>{text(en, km)}</>;
}
