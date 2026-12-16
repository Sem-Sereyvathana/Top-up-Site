"use client";

import ShopCartPage from "@/components/ShopCartPage";
import { useLocalizedText } from "@/components/LanguageProvider";

export default function AccountsCartPage() {
  const text = useLocalizedText();
  return (
    <ShopCartPage
      kind="accounts"
      title={text("Your selected items", "ទំនិញដែលអ្នកបានជ្រើសរើស")}
      backHref="/accounts"
      allowQuantity
    />
  );
}
