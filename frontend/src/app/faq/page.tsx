import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import JsonLd from "@/components/seo/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  buildPageMetadata,
} from "@/lib/seo";
import { getFaqItems } from "@/lib/legalContent";
import { getCategories, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: 'سوالات متداول',
  description:
    'پاسخ پرسش\u200cهای رایج درباره خرید، پرداخت، ارسال، تعویض و مرجوعی در فروشگاه KATONI PURE.',
  path: '/faq',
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
          { name: 'سوالات متداول', path: '/faq' },
        ])}
      />
      <JsonLd data={buildFaqJsonLd(getFaqItems(settings))} />
      <Storefront
        initialSettings={settings}
        initialCategories={categories ?? undefined}
      />
    </>
  );
}
