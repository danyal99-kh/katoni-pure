import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { NOINDEX_FOLLOW_ROBOTS, buildPageMetadata } from "@/lib/seo";
import {
  getShopInitialData,
  getStoreSettings,
  hasNoindexQuery,
  normalizeSearchParams,
} from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

type Props = {
  searchParams?: Record<string, string | string[] | undefined>;
};

export function generateMetadata({ searchParams }: Props): Metadata {
  const params = normalizeSearchParams(searchParams);
  const hasFilters = hasNoindexQuery(params);
  return buildPageMetadata({
    title: "فروشگاه کفش ورزشی",
    description:
      "خرید آنلاین کفش بسکتبال و کفش ورزشی از کتونی پیور (KATONI PURE) با فیلتر قیمت، سایز، برند و جنسیت و نمایش موجودی واقعی.",
    path: "/shop",
    ...(hasFilters ? { robots: NOINDEX_FOLLOW_ROBOTS } : {}),
  });
}

export default async function ShopPage({ searchParams }: Props) {
  const [initialShop, settings] = await Promise.all([
    getShopInitialData({ searchParams }),
    getStoreSettings(),
  ]);
  return (
    <Storefront
      initialShop={initialShop}
      initialSettings={settings}
      initialCategories={initialShop?.categories ?? undefined}
    />
  );
}
