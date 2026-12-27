import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";
import { getCategories, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "سبد خرید",
  description: "سبد خرید شما در فروشگاه KATONI PURE — MOVE BEYOND LIMITS",
  path: "/cart",
  robots: PRIVATE_ROBOTS,
});

export default async function CartPage() {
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
