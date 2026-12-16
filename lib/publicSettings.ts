import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";

export const PUBLIC_SETTINGS_CACHE_TAG = "public-store-settings";

// Public storefront settings are shared by the root layout and announcement
// bar. Cache them briefly so every page request does not open another database
// query. Admin writes invalidate the tag immediately; the TTL remains a safe
// fallback for changes made outside the admin API.
export const getPublicSettings = unstable_cache(
  async () =>
    prisma.settings
      .findUnique({
        where: { id: 1 },
        select: {
          logoUrl: true,
          siteName: true,
          supportTelegram: true,
          supportChannel: true,
          announcement: true,
          announcementTone: true,
        },
      })
      .catch(() => null),
  [PUBLIC_SETTINGS_CACHE_TAG],
  { revalidate: 30, tags: [PUBLIC_SETTINGS_CACHE_TAG] },
);
