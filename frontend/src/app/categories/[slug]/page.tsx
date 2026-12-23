import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Storefront from "@/components/Storefront";
import JsonLd from "@/components/seo/JsonLd";
import { getCategorySeoContent } from "@/lib/categorySeo";
import {
  NOINDEX_FOLLOW_ROBOTS,
  PRIVATE_ROBOTS,
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  categoryCanonicalPath,
} from "@/lib/seo";
import {
  findCategoryBySlug,
  getCategories,
  getShopInitialData,
  getStoreSettings,
  hasNoindexQuery,
  normalizeSearchParams,
  safeDecodeParam,
} from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

type Props = {
  params: { slug: string };
  searchParams?: Record<string, string | string[] | undefined>;
};

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const slug = safeDecodeParam(params.slug);
  const categories = await getCategories();
  const category = findCategoryBySlug(categories, slug);
  if (categories !== null && !category) {
    return {
      title: "دسته‌بندی کفش ورزشی پیدا نشد",
      robots: PRIVATE_ROBOTS,
    };
  }
  if (!category) {
    return buildPageMetadata({
      title: "دسته‌بندی کفش ورزشی",
      description:
        "محصولات دسته‌بندی‌شده فروشگاه تخصصی کفش ورزشی KATONI PURE.",
      path: categoryCanonicalPath(slug || params.slug || ""),
    });
  }
  const content = getCategorySeoContent(category);
  const paramsQs = normalizeSearchParams(searchParams);
  const hasFilters = hasNoindexQuery(paramsQs);
  return buildPageMetadata({
    title: content.metaTitle,
    description: content.metaDescription,
    path: categoryCanonicalPath(category.slug),
    image: category.image || undefined,
    imageAlt: `${content.h1} — KATONI PURE`,
    ...(hasFilters ? { robots: NOINDEX_FOLLOW_ROBOTS } : {}),
  });
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const decodedSlug = safeDecodeParam(params.slug);
  const [categories, settings] = await Promise.all([
    getCategories(),
    getStoreSettings(),
  ]);
  const category = findCategoryBySlug(categories, decodedSlug);
  if (categories !== null && !category) {
    notFound();
  }
  const categorySlug = category?.slug || decodedSlug;
  const initialShop = await getShopInitialData({
    categorySlug,
    searchParams,
  });
  const content = category ? getCategorySeoContent(category) : null;
  const breadcrumbs = buildBreadcrumbJsonLd([
    { name: "خانه", path: "/" },
    { name: "دسته‌بندی‌ها", path: "/categories" },
    {
      name: category?.name || content?.h1 || "دسته‌بندی",
      path: categoryCanonicalPath(categorySlug),
    },
  ]);
  return (
    <>
      <JsonLd data={breadcrumbs} />
      <Storefront
        initialShop={initialShop}
        initialSettings={settings}
        initialCategories={categories ?? undefined}
      />
    </>
  );
}
