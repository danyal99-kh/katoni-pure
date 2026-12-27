import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";
import { getCategories, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "علاقه‌مندی‌ها",
  description: "فهرست محصولات مورد علاقه شما در فروشگاه KATONI PURE",
  path: "/wishlist",
  robots: PRIVATE_ROBOTS,
});

export default async function WishlistPage() {
  const [settings, categories] = await Promise.all([
    getStoreSettings(),
    getCategories(),
  ]);
  return (
    <Storefront
      initialSettings={settings}
      initialCategories={categories ?? undefined}
    />
  );
}
