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
  title: 'درباره کتونی پیور (KATONI PURE)',
  description:
    'آشنایی با کتونی پیور (KATONI PURE)، فروشگاه اینترنتی تخصصی کفش\u200cهای ورزشی و بسکتبال؛ حوزه فعالیت، ارزش\u200cها و اهداف ما.',
  path: '/about',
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
          { name: 'درباره ما', path: '/about' },
        ])}
      />
      <Storefront
        initialSettings={settings}
        initialCategories={categories ?? undefined}
      />
    </>
  );
}
