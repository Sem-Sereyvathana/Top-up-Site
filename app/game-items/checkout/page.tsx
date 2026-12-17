"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// The old Game-Items-only checkout is gone: every buy button now routes to
// the COMBINED checkout (/cart/checkout), which sums both marketplace carts
// into one payment. This page just forwards anyone with the old URL saved.

// Per-request rendering: see the CSP nonce note in app/admin/login/page.tsx.
export const dynamic = "force-dynamic";

export default function GameItemsCheckoutRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/cart/checkout");
  }, [router]);
  return null;
}
