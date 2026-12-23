import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Storefront from "@/components/Storefront";
import JsonLd from "@/components/seo/JsonLd";
import {
  PRIVATE_ROBOTS,
  absoluteMediaUrl,
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  buildProductJsonLd,
  cleanText,
  defaultProductSeoDescription,
  productCanonicalPath,
} from "@/lib/seo";
import {
  getCategories,
  getProductResult,
  getStoreSettings,
  safeDecodeParam,
} from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

function productCategory(product: Awaited<ReturnType<typeof getProductResult>>["product"]) {
  if (!product) return { name: "", slug: "" };
  const categoryObj =
    product.category && typeof product.category === "object" ? product.category : null;
  return {
    name: cleanText(product.category_name || categoryObj?.name || ""),
    slug: cleanText(
      product.category_slug ||
        (categoryObj && "slug" in categoryObj ? categoryObj.slug : "") ||
        ""
    ),
  };
}

function productBrand(product: Awaited<ReturnType<typeof getProductResult>>["product"]) {
  if (!product) return { name: "", slug: "" };
  const brandObj =
    product.brand && typeof product.brand === "object" ? product.brand : null;
  return {
    name: cleanText(product.brand_name || brandObj?.name || ""),
    slug: cleanText(
      product.brand_slug ||
        (brandObj && "slug" in brandObj ? brandObj.slug : "") ||
        ""
    ),
  };
}

function productDescription(product: NonNullable<Awaited<ReturnType<typeof getProductResult>>["product"]>) {
  const raw = cleanText(
    product.short_description || product.description || "",
    165
  );
  if (raw.length >= 25) return raw;
  const category = productCategory(product);
  const brand = productBrand(product);
  return defaultProductSeoDescription({
    name: product.name,
    brand: brand.name,
    category: category.name,
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = safeDecodeParam(params.slug);
  const { product, status } = await getProductResult(slug);
  if (status === 404) {
    return {
      title: "محصول پیدا نشد",
      robots: PRIVATE_ROBOTS,
    };
  }
  if (!product) {
    return buildPageMetadata({
      title: "جزئیات محصول",
      description:
        "مشاهده مشخصات، رنگ‌ها، سایزها و قیمت محصول در فروشگاه کفش ورزشی KATONI PURE.",
      path: productCanonicalPath(slug || params.slug || ""),
      robots: { index: false, follow: true },
    });
  }
  const category = productCategory(product);
  const brand = productBrand(product);
  const titleParts = [cleanText(product.name)];
  if (brand.name) titleParts.push(`از ${brand.name}`);
  const image = absoluteMediaUrl(product.primary_image) || undefined;
  return buildPageMetadata({
    title: titleParts.join(" "),
    description: productDescription(product),
    path: productCanonicalPath(product.slug || slug),
    image,
    imageAlt: `${product.name}${brand.name ? ` از برند ${brand.name}` : ""}${category.name ? ` — ${category.name}` : ""}`,
    keywords: [product.name, brand.name, category.name, "KATONI PURE"].filter(Boolean),
  });
}

export default async function ProductPage({ params }: Props) {
  const slug = safeDecodeParam(params.slug);
  const [result, settings, categories] = await Promise.all([
    getProductResult(slug),
    getStoreSettings(),
    getCategories(),
  ]);
  if (result.status === 404) {
    notFound();
  }
  const product = result.product;
  if (!product) {
    return (
      <Storefront
        initialSettings={settings}
        initialCategories={categories ?? undefined}
      />
    );
  }
  const category = productCategory(product);
  const categorySlug = category.slug;
  const brand = productBrand(product);
  const jsonLd: Array<Record<string, unknown>> = [
    buildProductJsonLd({
      ...product,
      category_name: category.name,
      category_slug: categorySlug,
      brand_name: brand.name,
      brand_slug: brand.slug,
    }),
    buildBreadcrumbJsonLd([
      { name: "خانه", path: "/" },
      { name: "فروشگاه", path: "/shop" },
      ...(category.name && categorySlug
        ? [
            {
              name: category.name,
              path: `/categories/${encodeURIComponent(categorySlug)}`,
            },
          ]
        : []),
      {
        name: cleanText(product.name),
        path: productCanonicalPath(product.slug || slug),
      },
    ]),
  ];
  return (
    <>
      <JsonLd data={jsonLd} />
      <Storefront
        initialProduct={product}
        initialSettings={settings}
        initialCategories={categories ?? undefined}
      />
    </>
  );
}
