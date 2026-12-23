import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import JsonLd from "@/components/seo/JsonLd";
import { buildBreadcrumbJsonLd, buildPageMetadata } from "@/lib/seo";
import { getCategories, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "دسته‌بندی‌های کفش ورزشی",
  description:
    "مرور دسته‌بندی‌های کفش ورزشی، کفش بسکتبال، کفش رانینگ و کفش تمرینی در فروشگاه اینترنتی KATONI PURE.",
  path: "/categories",
});

export default async function CategoriesIndexPage() {
  const [categories, settings] = await Promise.all([
    getCategories(),
    getStoreSettings(),
  ]);
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "خانه", path: "/" },
          { name: "دسته‌بندی محصولات", path: "/categories" },
        ])}
      />
      <Storefront
        initialCategoriesData={categories}
        initialCategories={categories ?? undefined}
        initialSettings={settings}
      />
    </>
  );
}
