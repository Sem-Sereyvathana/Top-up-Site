import CombinedCartPage from "@/components/CombinedCartPage";

// Per-request rendering: see the CSP nonce note in app/admin/login/page.tsx.
export const dynamic = "force-dynamic";

export default function CartPage() {
  return <CombinedCartPage />;
}
