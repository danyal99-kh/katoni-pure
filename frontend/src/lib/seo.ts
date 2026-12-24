import type { Metadata } from "next";

export const SITE_NAME = "KATONI PURE";
export const SITE_NAME_FA = "کتونی پیور";
export const SITE_BRAND = `${SITE_NAME_FA} (${SITE_NAME})`;
export const CANONICAL_ORIGIN = "https://katoni-pure.ir";
export const SITE_TAGLINE = "MOVE BEYOND LIMITS";
export const HOME_PAGE_TITLE = `${SITE_BRAND} | فروشگاه اینترنتی کفش ورزشی و کتونی بسکتبال`;
export const HOME_PAGE_DESCRIPTION =
  `${SITE_BRAND}؛ فروشگاه اینترنتی تخصصی کفش ورزشی و کتونی بسکتبال. خرید آنلاین با نمایش رنگ‌ها، سایزها و موجودی واقعی — MOVE BEYOND LIMITS.`;
export const DEFAULT_OG_IMAGE = "/assets/hero/hero-basketball.jpg";
export const DEFAULT_OG_IMAGE_ALT =
  `${SITE_BRAND} — فروشگاه تخصصی کفش ورزشی و بسکتبال`;

/**
 * دامنهٔ اصلی و کانونیکال سایت همیشه https://katoni-pure.ir است.
 * این مقدار ثابت است تا حتی در صورت تنظیم اشتباه متغیر محیطی
 * (http، IP، localhost، www یا دامنهٔ دیگر) هیچ‌گاه Canonical اشتباه تولید نشود.
 */
export function getSiteUrl(): string {
  return CANONICAL_ORIGIN;
}

export function absoluteUrl(path = "/"): string {
  const base = getSiteUrl();
  if (!path) return base;
  if (/^https?:\/\//i.test(path)) return path;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

export function cleanText(value: unknown, maxLength?: number): string {
  const text = String(value ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!maxLength || text.length <= maxLength) return text;
  const sliced = text.slice(0, Math.max(maxLength - 1, 1)).trim();
  const lastSpace = sliced.lastIndexOf(" ");
  const safe = lastSpace > maxLength * 0.6 ? sliced.slice(0, lastSpace) : sliced;
  return `${safe.replace(/[،,.;؛:]+$/, "")}…`;
}

export function formatToman(value?: number | null): string {
  const amount = Number(value || 0);
  if (!Number.isFinite(amount) || amount <= 0) return "";
  return `${amount.toLocaleString("fa-IR").replace(/٬/g, "،")} تومان`;
}

type PageMetadataInput = {
  title: string;
  description: string;
  path?: string | null;
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "article";
  robots?: Metadata["robots"];
  keywords?: string | string[];
  absoluteTitle?: boolean;
};

export function buildPageMetadata({
  title,
  description,
  path = "/",
  image,
  imageAlt,
  type = "website",
  robots,
  keywords,
  absoluteTitle = false,
}: PageMetadataInput): Metadata {
  const canonical = path ? absoluteUrl(path) : undefined;
  const ogImage = absoluteUrl(image || DEFAULT_OG_IMAGE);
  const titleHasBrand =
    title.includes(SITE_NAME_FA) || title.includes(SITE_NAME);
  const fullTitle = titleHasBrand ? title : `${title} | ${SITE_BRAND}`;
  return {
    title:
      absoluteTitle || titleHasBrand
        ? { absolute: fullTitle }
        : title,
    description,
    ...(keywords ? { keywords } : {}),
    ...(canonical ? { alternates: { canonical } } : {}),
    ...(robots ? { robots } : {}),
    openGraph: {
      title: fullTitle,
      description,
      type,
      locale: "fa_IR",
      siteName: SITE_BRAND,
      ...(canonical ? { url: canonical } : {}),
      images: [
        {
          url: ogImage,
          alt: imageAlt || DEFAULT_OG_IMAGE_ALT,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [ogImage],
    },
  };
}

export const PRIVATE_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: false,
};

export const NOINDEX_FOLLOW_ROBOTS: Metadata["robots"] = {
  index: false,
  follow: true,
};

type BreadcrumbEntry = {
  name: string;
  path: string;
};

export function buildBreadcrumbJsonLd(entries: BreadcrumbEntry[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: entries.map((entry, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: entry.name,
      item: absoluteUrl(entry.path),
    })),
  };
}

type OrganizationSettingsInput = {
  instagram?: string | null;
  telegram?: string | null;
  phone?: string | null;
  email?: string | null;
};

function socialProfileUrl(
  kind: "instagram" | "telegram",
  value?: string | null
): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  const handle = raw.replace(/^@/, "");
  if (kind === "telegram") {
    return /^[A-Za-z0-9_]{4,}$/.test(handle)
      ? `https://t.me/${handle}`
      : null;
  }
  if (/^[A-Za-z0-9._]{2,}$/.test(handle)) {
    return `https://instagram.com/${handle}`;
  }
  return null;
}

export function buildOrganizationJsonLd(
  settings?: OrganizationSettingsInput | null
) {
  const sameAs = [
    socialProfileUrl("instagram", settings?.instagram),
    socialProfileUrl("telegram", settings?.telegram),
  ].filter(
    (url, index, list): url is string =>
      Boolean(url) && list.indexOf(url) === index
  );
  const phone = String(settings?.phone || "").trim();
  const email = String(settings?.email || "").trim();
  const contactPoint =
    phone || email
      ? {
          "@type": "ContactPoint",
          contactType: "customer service",
          ...(phone ? { telephone: phone } : {}),
          ...(email ? { email } : {}),
          availableLanguage: ["fa"],
        }
      : null;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${getSiteUrl()}/#organization`,
    name: SITE_NAME_FA,
    alternateName: SITE_NAME,
    description:
      `${SITE_BRAND}؛ فروشگاه اینترنتی کفش‌های ورزشی و کتونی بسکتبال با نمایش رنگ‌ها، سایزها و موجودی واقعی محصولات.`,
    url: getSiteUrl(),
    slogan: SITE_TAGLINE,
    logo: {
      "@type": "ImageObject",
      url: absoluteUrl("/assets/logo-katoni.png"),
      width: 512,
      height: 512,
    },
    ...(sameAs.length ? { sameAs } : {}),
    ...(contactPoint ? { contactPoint } : {}),
  };
}

export function buildWebsiteJsonLd() {
  const site = getSiteUrl();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${site}/#website`,
    name: SITE_NAME_FA,
    alternateName: SITE_NAME,
    url: site,
    inLanguage: "fa-IR",
    publisher: { "@id": `${site}/#organization` },
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${site}/shop?search={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function productCanonicalPath(slug: string): string {
  return `/products/${encodeURIComponent(slug)}`;
}

export function categoryCanonicalPath(slug: string): string {
  return `/categories/${encodeURIComponent(slug)}`;
}

export function absoluteMediaUrl(value?: string | null): string | null {
  const raw = String(value || "").trim();
  if (!raw) return null;
  if (raw.startsWith("/assets/placeholder-product.svg")) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("/")) return absoluteUrl(raw);
  return absoluteUrl(`/${raw}`);
}

export function buildFaqJsonLd(items: Array<{ question: string; answer: string }>) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items
      .filter((item) => item.question && item.answer)
      .map((item) => ({
        "@type": "Question",
        name: cleanText(item.question),
        acceptedAnswer: {
          "@type": "Answer",
          text: cleanText(item.answer),
        },
      })),
  };
}

export function buildArticleJsonLd(input: {
  headline: string;
  description: string;
  path: string;
  section?: string;
}) {
  const site = getSiteUrl();
  const url = absoluteUrl(input.path);
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: cleanText(input.headline),
    description: cleanText(input.description),
    inLanguage: "fa-IR",
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    author: { "@id": `${site}/#organization` },
    publisher: { "@id": `${site}/#organization` },
    image: [absoluteUrl(DEFAULT_OG_IMAGE)],
    ...(input.section ? { articleSection: input.section } : {}),
  };
}

type ProductJsonInput = {
  name: string;
  slug: string;
  description?: string | null;
  short_description?: string | null;
  category_name?: string | null;
  category_slug?: string | null;
  brand_name?: string | null;
  brand_slug?: string | null;
  primary_image?: string | null;
  image?: string | null;
  final_price?: number | null;
  base_price?: number | null;
  in_stock?: boolean | null;
  is_purchasable?: boolean | null;
  available_stock?: number | null;
  variants?: Array<{
    final_price?: number | null;
    available_stock?: number | null;
    sku?: string | null;
    is_active?: boolean | null;
  }>;
};

export function buildProductJsonLd(product: ProductJsonInput) {
  const site = getSiteUrl();
  const path = productCanonicalPath(product.slug);
  const url = absoluteUrl(path);
  const variants = (product.variants || []).filter((v) => v.is_active !== false);
  const prices = variants
    .map((v) => Number(v.final_price || 0))
    .filter((value) => Number.isFinite(value) && value > 0);
  const fallbackPrice = Number(product.final_price ?? product.base_price ?? 0);
  if (fallbackPrice > 0) prices.push(fallbackPrice);
  const lowPriceToman = prices.length ? Math.min(...prices) : 0;
  const highPriceToman = prices.length ? Math.max(...prices) : 0;
  const variantsAvailable = variants.some(
    (v) => v.is_active !== false && Number(v.available_stock || 0) > 0
  );
  const inStock =
    variants.length > 0
      ? variantsAvailable
      : product.in_stock !== false &&
        product.is_purchasable !== false &&
        (product.in_stock === true ||
          Number(product.available_stock ?? 0) > 0);
  const images = [
    absoluteMediaUrl(product.primary_image),
    absoluteMediaUrl(product.image),
  ].filter((item, index, list): item is string => Boolean(item) && list.indexOf(item) === index);
  const description =
    cleanText(product.short_description) ||
    cleanText(product.description) ||
    `${product.name}${product.brand_name ? ` از برند ${product.brand_name}` : ""}${product.category_name ? ` در دسته ${product.category_name}` : ""}`;
  const brandName = cleanText(product.brand_name);
  const categoryName = cleanText(product.category_name);
  const sku =
    variants.find((v) => v.sku && String(v.sku).trim())?.sku || undefined;
  // قیمت‌های فروشگاه به تومان ذخیره می‌شوند؛ قیمت رسمی اسکیما به ریال (IRR) است.
  const toRial = (toman: number) => Math.round(toman * 10);
  const offers =
    lowPriceToman > 0
      ? {
          "@type": "AggregateOffer",
          url,
          priceCurrency: "IRR",
          lowPrice: toRial(lowPriceToman),
          highPrice: toRial(highPriceToman || lowPriceToman),
          offerCount: Math.max(variants.length, 1),
          availability: inStock
            ? "https://schema.org/InStock"
            : "https://schema.org/OutOfStock",
          itemCondition: "https://schema.org/NewCondition",
          seller: { "@id": `${site}/#organization` },
        }
      : null;

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: cleanText(product.name),
    description,
    url,
    ...(sku ? { sku } : {}),
    ...(images.length ? { image: images } : {}),
    ...(brandName
      ? { brand: { "@type": "Brand", name: brandName } }
      : {}),
    ...(categoryName ? { category: categoryName } : {}),
    ...(offers ? { offers } : {}),
  };
}

export function defaultProductSeoDescription(input: {
  name: string;
  brand?: string;
  category?: string;
}): string {
  const parts = [`خرید ${cleanText(input.name)}`];
  if (input.brand) parts.push(`از برند ${cleanText(input.brand)}`);
  if (input.category) parts.push(`در دسته ${cleanText(input.category)}`);
  return `${parts.join(" ")} از کتونی پیور (KATONI PURE)؛ مشاهده مشخصات، رنگ‌ها، سایزهای موجود و قیمت.`;
}
