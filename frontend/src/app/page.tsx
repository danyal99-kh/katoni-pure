import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import {
  HOME_PAGE_DESCRIPTION,
  HOME_PAGE_TITLE,
  buildPageMetadata,
} from "@/lib/seo";
import { getHomeInitialData, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: HOME_PAGE_TITLE,
  description: HOME_PAGE_DESCRIPTION,
  path: "/",
  absoluteTitle: true,
  keywords: [
    "KATONI PURE",
    "کتونی پیور",
    "خرید کفش ورزشی",
    "خرید کتونی ورزشی",
    "کفش بسکتبال",
    "کتونی بسکتبال",
  ],
});

const normalizeBrandCopy = (value?: string | null) =>
  String(value || "").replace(/کاتونی\s*پیور/g, "کتونی پیور");

export default async function HomePage() {
  const [homeData, settings] = await Promise.all([
    getHomeInitialData(),
    getStoreSettings(),
  ]);
  const normalizedHomeData = homeData
    ? {
        ...homeData,
        sections: homeData.sections.map((section) => ({
          ...section,
          title: normalizeBrandCopy(section.title),
          subtitle: normalizeBrandCopy(section.subtitle),
        })),
        banners: homeData.banners.map((banner) => ({
          ...banner,
          title: normalizeBrandCopy(banner.title),
          display_title: banner.display_title
            ? normalizeBrandCopy(banner.display_title)
            : banner.display_title,
          description: banner.description
            ? normalizeBrandCopy(banner.description)
            : banner.description,
          button_text: banner.button_text
            ? normalizeBrandCopy(banner.button_text)
            : banner.button_text,
          slides: banner.slides?.map((slide) => ({
            ...slide,
            title: normalizeBrandCopy(slide.title),
            display_title: slide.display_title
              ? normalizeBrandCopy(slide.display_title)
              : slide.display_title,
            description: slide.description
              ? normalizeBrandCopy(slide.description)
              : slide.description,
            button_text: slide.button_text
              ? normalizeBrandCopy(slide.button_text)
              : slide.button_text,
          })),
        })),
      }
    : homeData;
  return (
    <Storefront
      initialHome={normalizedHomeData}
      initialSettings={settings}
      initialCategories={normalizedHomeData?.categories ?? undefined}
    />
  );
}
