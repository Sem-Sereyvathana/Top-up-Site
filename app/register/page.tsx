import { redirect } from "next/navigation";

// There's no separate "register" step anymore — connecting Telegram on
// /login creates the account automatically the first time. Keep this route
// so old links/bookmarks don't 404.

// Per-request rendering: see the CSP nonce note in app/admin/login/page.tsx.
export const dynamic = "force-dynamic";

export default function RegisterPage() {
  redirect("/login");
}
