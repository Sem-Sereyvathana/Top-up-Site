"use client";

import ShopCartPage from "@/components/ShopCartPage";
import { useLocalizedText } from "@/components/LanguageProvider";

// Per-request rendering: see the CSP nonce note in app/admin/login/page.tsx.
export const dynamic = "force-dynamic";

export default function GameItemsCartPage() {
  const text = useLocalizedText();
  return (
    <ShopCartPage
      kind="items"
      title={text("Your selected items", "ទំនិញដែលអ្នកបានជ្រើសរើស")}
      backHref="/game-items"
      allowQuantity
    />
  );
}
