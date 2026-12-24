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
  title: 'تماس با کتونی پیور (KATONI PURE)',
  description:
    'راه\u200cهای ارتباط با پشتیبانی کتونی پیور (KATONI PURE)؛ تلفن، ایمیل، نشانی، ساعات پاسخگویی و پیام\u200cرسان\u200cهای فروشگاه.',
  path: '/contact',
});

export default async function Page() {
  const settings = await getStoreSettings();
  return (
    <>
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "خانه", path: "/" },
          { name: 'تماس با ما', path: '/contact' },
        ])}
      />
      <Storefront initialSettings={settings} />
    </>
  );
}
