import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import JsonLd from "@/components/seo/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildPageMetadata,
} from "@/lib/seo";
import { getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: 'شرایط ارسال سفارش',
  description:
    'روش\u200cها، هزینه، زمان تقریبی تحویل و نحوه پیگیری ارسال سفارش در فروشگاه KATONI PURE.',
  path: '/shipping',
});

export default async function Page() {
  const settings = await getStoreSettings();
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "خانه", path: "/" },
          { name: 'شرایط ارسال سفارش', path: '/shipping' },
        ])}
      />
      <Storefront initialSettings={settings} />
    </>
  );
}
