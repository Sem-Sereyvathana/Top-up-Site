"use client";

import ShopCartPage from "@/components/ShopCartPage";
import { useLocalizedText } from "@/components/LanguageProvider";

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
