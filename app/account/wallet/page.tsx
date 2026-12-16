import { redirect } from "next/navigation";

export default async function WalletPage({
  searchParams,
}: {
  searchParams: Promise<{ topup?: string }>;
}) {
  const { topup } = await searchParams;
  redirect(topup ? `/account?topup=${encodeURIComponent(topup)}` : "/account");
}
