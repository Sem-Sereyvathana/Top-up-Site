"use client";

import { useLocalizedText } from "./LanguageProvider";

// Repeated welcome message for the home marquee. Shows ONE language at a
// time, following the language toggle.
export default function WelcomeMarqueeItems({ count = 20 }: { count?: number }) {
  const text = useLocalizedText();
  const message = text("Welcome to Sharu Store", "សូមស្វាគមន៍មកកាន់ Sharu Store");
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <span key={i}>{message}</span>
      ))}
    </>
  );
}
