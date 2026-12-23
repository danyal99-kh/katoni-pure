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
  title: 'قوانین و مقررات',
  description:
    'قوانین و مقررات خرید از KATONI PURE شامل شرایط ثبت سفارش، پرداخت، لغو سفارش و استفاده از فروشگاه.',
  path: '/terms',
});

export default async function Page() {
  const settings = await getStoreSettings();
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "خانه", path: "/" },
          { name: 'قوانین و مقررات', path: '/terms' },
        ])}
      />
      <Storefront initialSettings={settings} />
    </>
  );
}
