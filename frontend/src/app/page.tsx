import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { buildPageMetadata } from "@/lib/seo";
import { getHomeInitialData, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "KATONI PURE | فروشگاه اینترنتی کفش ورزشی و کتونی بسکتبال",
  description:
    "KATONI PURE؛ فروشگاه اینترنتی تخصصی کفش ورزشی، کفش بسکتبال، رانینگ، تمرینی و کتونی اسپرت. خرید آنلاین با ضمانت اصالت و راهنمای انتخاب سایز — MOVE BEYOND LIMITS.",
  path: "/",
  absoluteTitle: true,
  keywords: [
    "KATONI PURE",
    "کتونی پیور",
    "کتونی پور",
    "Katoni Pure Shoes",
    "خرید کفش ورزشی",
    "خرید کتونی ورزشی",
    "کتونی اسپرت",
    "کفش بسکتبال",
    "کفش رانینگ",
    "کفش تمرینی",
  ],
});

export default async function HomePage() {
  const [homeData, settings] = await Promise.all([
    getHomeInitialData(),
    getStoreSettings(),
  ]);
  return (
    <Storefront
      initialHome={homeData}
      initialSettings={settings}
      initialCategories={homeData?.categories ?? undefined}
    />
  );
}
