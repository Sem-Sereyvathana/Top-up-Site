"use client";

import { useLocalizedText } from "./LanguageProvider";

// Delivery-time label on the game page badge. One language at a time,
// following the language toggle.
export default function DeliveryBadgeText({ quickLogin }: { quickLogin: boolean }) {
  const text = useLocalizedText();
  return (
    <>
      {quickLogin
        ? text("2-3 minutes", "2-3 នាទី")
        : text("Instant delivery", "ដឹកជញ្ជូនភ្លាមៗ")}
    </>
  );
}
