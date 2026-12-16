import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";

export const getPublicStorefrontCatalog = unstable_cache(
  async () =>
    Promise.all([
      prisma.game.findMany({
        select: {
          id: true,
          slug: true,
          name: true,
          publisher: true,
          currencyName: true,
          imageUrl: true,
          featured: true,
          active: true,
        },
        orderBy: [{ active: "desc" }, { featured: "desc" }, { sortOrder: "asc" }],
      }),
      prisma.heroBanner.findMany({
        select: {
          id: true,
          title: true,
          subtitle: true,
          imageUrl: true,
          linkUrl: true,
          ctaLabel: true,
        },
        where: { active: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]),
  ["public-storefront-catalog"],
  { revalidate: 30 },
);
