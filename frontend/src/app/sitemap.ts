import type { MetadataRoute } from "next";
import { GUIDES } from "@/lib/guides";
import { absoluteUrl, getSiteUrl } from "@/lib/seo";
import { getAllProducts, getCategories } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

function validDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const site = getSiteUrl();
  const staticEntries: Array<{
    path: string;
    priority: number;
    changeFrequency: "daily" | "weekly" | "monthly";
  }> = [
    { path: "/", priority: 1, changeFrequency: "daily" },
    { path: "/shop", priority: 0.9, changeFrequency: "daily" },
    { path: "/categories", priority: 0.8, changeFrequency: "weekly" },
    { path: "/guides", priority: 0.7, changeFrequency: "monthly" },
    { path: "/size-guide", priority: 0.7, changeFrequency: "monthly" },
    { path: "/faq", priority: 0.6, changeFrequency: "monthly" },
    { path: "/about", priority: 0.5, changeFrequency: "monthly" },
    { path: "/contact", priority: 0.5, changeFrequency: "monthly" },
    { path: "/shipping", priority: 0.5, changeFrequency: "monthly" },
    { path: "/returns", priority: 0.5, changeFrequency: "monthly" },
    { path: "/terms", priority: 0.4, changeFrequency: "monthly" },
    { path: "/privacy", priority: 0.4, changeFrequency: "monthly" },
  ];

  const entries: MetadataRoute.Sitemap = staticEntries.map((entry) => ({
    url: `${site}${entry.path === "/" ? "/" : entry.path}`,
    lastModified: now,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));

  const [products, categories] = await Promise.all([
    getAllProducts(300),
    getCategories(),
  ]);

  const seenProducts = new Set<string>();
  for (const product of products || []) {
    if (!product?.slug || seenProducts.has(product.slug)) continue;
    seenProducts.add(product.slug);
    const updated =
      validDate((product as { updated_at?: string }).updated_at) || now;
    entries.push({
      url: absoluteUrl(`/products/${encodeURIComponent(product.slug)}`),
      lastModified: updated,
      changeFrequency: "weekly",
      priority: 0.8,
    });
  }

  const seenCategories = new Set<string>();
  for (const category of categories || []) {
    if (!category?.slug || category.is_active === false) continue;
    if (seenCategories.has(category.slug)) continue;
    seenCategories.add(category.slug);
    entries.push({
      url: absoluteUrl(`/categories/${encodeURIComponent(category.slug)}`),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.75,
    });
  }

  // راهنماها از منبع واحد محتوا خوانده می‌شوند تا با افزودن/حذف مقاله، نقشه سایت هم همگام بماند.
  for (const guide of GUIDES) {
    const path = `/guides/${guide.slug}`;
    if (entries.some((entry) => entry.url === `${site}${path}`)) continue;
    entries.push({
      url: `${site}${path}`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.65,
    });
  }

  return entries;
}
