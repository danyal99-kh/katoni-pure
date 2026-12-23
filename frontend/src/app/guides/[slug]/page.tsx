import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Storefront from "@/components/Storefront";
import JsonLd from "@/components/seo/JsonLd";
import { getGuide } from "@/lib/guides";
import {
  PRIVATE_ROBOTS,
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildPageMetadata,
} from "@/lib/seo";
import { getCategories, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

export function generateMetadata({ params }: Props): Metadata {
  const guide = getGuide(params.slug);
  if (!guide) {
    return {
      title: "راهنما پیدا نشد",
      robots: PRIVATE_ROBOTS,
    };
  }
  return buildPageMetadata({
    title: guide.metaTitle,
    description: guide.metaDescription,
    path: `/guides/${guide.slug}`,
    type: "article",
  });
}

export default async function GuidePage({ params }: Props) {
  const guide = getGuide(params.slug);
  if (!guide) {
    notFound();
  }
  const [settings, categories] = await Promise.all([
    getStoreSettings(),
    getCategories(),
  ]);
  return (
    <>
      <JsonLd
        data={buildArticleJsonLd({
          headline: guide.h1,
          description: guide.metaDescription,
          path: `/guides/${guide.slug}`,
          section: "راهنمای کفش ورزشی",
        })}
      />
      <JsonLd
        data={buildBreadcrumbJsonLd([
          { name: "خانه", path: "/" },
          { name: "راهنمای خرید کفش ورزشی", path: "/guides" },
          { name: guide.title, path: `/guides/${guide.slug}` },
        ])}
      />
      <Storefront
        initialSettings={settings}
        initialCategories={categories ?? undefined}
        guideSlug={guide.slug}
      />
    </>
  );
}
