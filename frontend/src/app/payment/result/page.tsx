import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";
import { getCategories, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "نتیجه پرداخت",
  description: "وضعیت نتیجه پرداخت سفارش در فروشگاه KATONI PURE",
  path: "/payment/result",
  robots: PRIVATE_ROBOTS,
});

export default async function PaymentResultPage() {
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
