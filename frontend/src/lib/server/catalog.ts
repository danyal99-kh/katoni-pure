import "server-only";

import type {
  Banner,
  BannerSlide,
  BasketballBanner,
  Brand,
  Category,
  HomeSection,
  PaginatedResponse,
  ProductDetail,
  ProductListItem,
} from "@/lib/api/catalog";
import type { PublicStoreSettings } from "@/lib/api/settings";
import {
  normalizeBannerPlacement,
  normalizeBasketballBanner,
} from "@/lib/api/catalog";
import type { HomeInitialData, ShopInitialData } from "@/lib/storefront-types";

function backendUrl(): string {
  return (process.env.BACKEND_URL || "http://localhost:8000").replace(/\/+$/, "");
}

async function fetchBackend<T>(
  path: string,
  revalidate = 60
): Promise<T | null> {
  try {
    const res = await fetch(`${backendUrl()}${path}`, {
      headers: {
        Accept: "application/json",
        // Django در تولید SECURE_SSL_REDIRECT دارد؛ این درخواست داخلی روی HTTP است
        // اما پشت پروکسی TLS انجام می‌شود و باید HTTPS تلقی شود.
        "X-Forwarded-Proto": "https",
      },
      next: { revalidate },
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export function safeDecodeParam(value?: string | null): string {
  const raw = String(value ?? "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function normalizeSearchParams(
  input?: Record<string, string | string[] | undefined> | null
): URLSearchParams {
  const result = new URLSearchParams();
  if (!input) return result;
  for (const [key, raw] of Object.entries(input)) {
    if (raw === undefined) continue;
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (value !== undefined) result.set(key, value);
  }
  return result;
}

export async function getStoreSettings(): Promise<PublicStoreSettings | null> {
  const data = await fetchBackend<{
    success?: boolean;
    settings?: PublicStoreSettings;
  }>("/api/store/settings/", 300);
  return data?.settings || null;
}

export async function getProducts(
  params: Record<string, string | number | undefined | null> = {},
  revalidate = 60
): Promise<PaginatedResponse<ProductListItem> | null> {
  return fetchBackend<PaginatedResponse<ProductListItem>>(
    `/api/catalog/products/${buildQuery({ page_size: 12, ...params })}`,
    revalidate
  );
}

export async function getAllProducts(revalidate = 120): Promise<ProductListItem[]> {
  const all: ProductListItem[] = [];
  let nextPath: string | null = null;
  for (let page = 1; page <= 100; page += 1) {
    const requestPath: string =
      nextPath || `/api/catalog/products/${buildQuery({ page, page_size: 100 })}`;
    const data: PaginatedResponse<ProductListItem> | null =
      await fetchBackend<PaginatedResponse<ProductListItem>>(requestPath, revalidate);
    if (!data) return all;
    all.push(...(data.results || []));
    if (!data.next) break;
    try {
      const parsed = new URL(data.next);
      nextPath = `${parsed.pathname}${parsed.search}`;
    } catch {
      nextPath = null;
    }
    if (!nextPath) break;
  }
  return all;
}

export async function getProductResult(
  slug: string
): Promise<{ product: ProductDetail | null; status: number }> {
  const cleanSlug = safeDecodeParam(slug);
  if (!cleanSlug) return { product: null, status: 404 };
  try {
    const res = await fetch(
      `${backendUrl()}/api/catalog/products/${encodeURIComponent(cleanSlug)}/`,
      {
        headers: {
          Accept: "application/json",
          "X-Forwarded-Proto": "https",
        },
        next: { revalidate: 60 },
      }
    );
    if (res.status === 404) return { product: null, status: 404 };
    if (!res.ok) return { product: null, status: res.status };
    const product = (await res.json()) as ProductDetail;
    return { product, status: 200 };
  } catch {
    return { product: null, status: 0 };
  }
}

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  const result = await getProductResult(slug);
  return result.product;
}

export async function getCategories(): Promise<Category[] | null> {
  const all: Category[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const data = await fetchBackend<PaginatedResponse<Category>>(
      `/api/catalog/categories/${buildQuery({ page, page_size: 100 })}`,
      120
    );
    if (!data) return page === 1 ? null : all;
    all.push(...(data.results || []));
    if (!data.next) break;
  }
  return all;
}

export async function getBrands(): Promise<Brand[] | null> {
  const data = await fetchBackend<PaginatedResponse<Brand>>(
    "/api/catalog/brands/?page_size=100",
    120
  );
  return data ? data.results || [] : null;
}

export async function getActiveBanners(): Promise<Banner[] | null> {
  const data = await fetchBackend<{ banners?: Banner[] }>(
    "/api/banners/active/",
    120
  );
  if (!data) return null;
  return (data.banners || []).map((banner) => {
    const rawSlides = Array.isArray(banner.slides) && banner.slides.length
      ? banner.slides
      : [banner];
    const slides: BannerSlide[] = rawSlides.map((raw) => {
      const slide = raw as Partial<BannerSlide> & Partial<Banner>;
      const desktop = slide.image_desktop || slide.image_mobile || "";
      const mobile = slide.image_mobile || desktop;
      return {
        id: slide.id ?? banner.id,
        title: slide.title || "",
        display_title: slide.display_title || "",
        description: slide.description || "",
        button_text: slide.button_text || "",
        image_desktop: desktop,
        image_mobile: mobile,
        link_url: slide.link_url || "",
        sort_order: slide.sort_order,
        priority: slide.priority,
      };
    });
    const first = slides[0];
    const interval = Number(banner.interval_ms);
    return {
      ...banner,
      placement: normalizeBannerPlacement(banner.placement),
      title: banner.title || first.title,
      display_title: banner.display_title ?? first.display_title,
      description: banner.description ?? first.description,
      button_text: banner.button_text ?? first.button_text,
      image_desktop: banner.image_desktop || first.image_desktop,
      image_mobile:
        banner.image_mobile || banner.image_desktop || first.image_mobile,
      link_url: banner.link_url || "",
      interval_ms:
        Number.isFinite(interval) && interval >= 1000 ? interval : 5000,
      slides,
    };
  });
}

export async function getBasketballBanner(): Promise<BasketballBanner> {
  // بدون کش: تغییرات پنل مدیریت بلافاصله در صفحه اصلی دیده می‌شود.
  const data = await fetchBackend<{ banner?: Partial<BasketballBanner> }>(
    "/api/banners/basketball-section/",
    0
  );
  return normalizeBasketballBanner(data?.banner ?? null);
}

export async function getHomeSections(): Promise<HomeSection[] | null> {
  const data = await fetchBackend<{ sections?: HomeSection[] }>(
    "/api/catalog/home/",
    60
  );
  return data ? data.sections || [] : null;
}

export async function getHomeInitialData(): Promise<HomeInitialData | null> {
  const [banners, sections, categories, brands, basketball, discounted, basketballBanner] =
    await Promise.all([
      getActiveBanners(),
      getHomeSections(),
      getCategories(),
      getBrands(),
      getProducts({ search: "بسکتبال", page_size: 8 }),
      getProducts({ discount: "true", ordering: "newest", page_size: 8 }),
      getBasketballBanner(),
    ]);
  if (
    banners === null &&
    sections === null &&
    categories === null &&
    brands === null &&
    basketball === null &&
    discounted === null
  ) {
    return null;
  }
  return {
    banners: banners ?? [],
    sections: sections ?? [],
    categories: categories ?? [],
    brands: brands ?? [],
    basketballProducts: basketball?.results ?? [],
    discountedProducts: discounted?.results ?? [],
    basketballBanner: basketballBanner ?? normalizeBasketballBanner(null),
  };
}

export function findCategoryBySlug(
  categories: Category[] | null | undefined,
  slug: string
): Category | undefined {
  if (!categories || !slug) return undefined;
  const decoded = safeDecodeParam(slug);
  return categories.find((category) => {
    if (!category || !category.slug) return false;
    if (category.slug === slug || category.slug === decoded) return true;
    try {
      return decodeURIComponent(category.slug) === decoded;
    } catch {
      return false;
    }
  });
}

export async function getShopInitialData(input: {
  categorySlug?: string;
  searchParams?: Record<string, string | string[] | undefined> | null;
}): Promise<ShopInitialData | null> {
  const params = normalizeSearchParams(input.searchParams);
  const qs = params.toString();
  const queryKey = `${input.categorySlug || ""}|${qs}`;

  const search = params.get("search") || "";
  const selectedCategory = input.categorySlug || params.get("category") || "";
  const selectedCategoryId = input.categorySlug ? "" : params.get("category_id") || "";
  const selectedBrand = params.get("brand") || "";
  const selectedGender = params.get("gender") || "";
  const selectedSize = params.get("size") || "";
  const rawSection = params.get("section") || "";
  const legacyDiscountSection = rawSection === "discounted";
  const selectedSection = legacyDiscountSection ? "" : rawSection;
  const selectedDiscount =
    params.get("discount") === "true" || legacyDiscountSection;
  const priceMin = params.get("price_min") || "";
  const priceMax = params.get("price_max") || "";
  const inStock = params.get("in_stock") === "true";
  const explicitOrdering = params.get("ordering") || "";
  const page = Math.max(parseInt(params.get("page") || "1", 10) || 1, 1);

  const [productsRes, categoriesRes, brandsRes] = await Promise.all([
    getProducts({
      search: search || undefined,
      category: selectedCategory || undefined,
      category_id: selectedCategoryId || undefined,
      brand: selectedBrand || undefined,
      gender: selectedGender || undefined,
      size: selectedSize || undefined,
      price_min: priceMin || undefined,
      price_max: priceMax || undefined,
      in_stock: inStock ? "true" : undefined,
      discount: selectedDiscount ? "true" : undefined,
      section: selectedSection || undefined,
      ordering: explicitOrdering || undefined,
      page,
      page_size: 12,
    }),
    getCategories(),
    getBrands(),
  ]);

  if (!productsRes && !categoriesRes && !brandsRes) return null;

  return {
    products: productsRes?.results ?? [],
    total: productsRes?.count ?? 0,
    categories: categoriesRes ?? [],
    brands: brandsRes ?? [],
    queryKey,
  };
}

const FILTER_QUERY_KEYS = [
  "search",
  "category",
  "category_id",
  "brand",
  "gender",
  "size",
  "color",
  "price_min",
  "price_max",
  "in_stock",
  "discount",
  "section",
  "ordering",
  "is_featured",
  "is_bestseller",
  "is_new",
];

export function hasNoindexQuery(params: URLSearchParams): boolean {
  for (const key of FILTER_QUERY_KEYS) {
    if (params.has(key)) return true;
  }
  const page = params.get("page");
  return Boolean(page && page !== "1");
}
