import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import JsonLd from "@/components/seo/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
} from "@/lib/seo";
import { getCategories, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: 'حریم خصوصی',
  description:
    'نحوه دریافت، استفاده و حفاظت از اطلاعات شخصی مشتریان در فروشگاه اینترنتی KATONI PURE.',
  path: '/privacy',
});

export default async function Page() {
  const [settings, categories] = await Promise.all([
    getStoreSettings(),
    getCategories(),
  ]);
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "خانه", path: "/" },
          { name: 'حریم خصوصی', path: '/privacy' },
        ])}
      />
      <Storefront
        initialSettings={settings}
        initialCategories={categories ?? undefined}
      />
    </>
  );
}
