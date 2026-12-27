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
  title: 'شرایط تعویض و مرجوعی',
  description:
    'شرایط تعویض سایز، بازگشت کالا، حق انصراف قانونی ۷ روزه و بازپرداخت وجه در KATONI PURE.',
  path: '/returns',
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
          { name: 'شرایط تعویض و مرجوعی', path: '/returns' },
        ])}
      />
      <Storefront
        initialSettings={settings}
        initialCategories={categories ?? undefined}
      />
    </>
  );
}
