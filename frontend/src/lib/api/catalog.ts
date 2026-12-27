import api from "../api";

export type Category = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  image?: string | null;
  parent?: number | null;
  is_active: boolean;
  sort_order: number;
  children: Category[];
};

export type Brand = {
  id: number;
  name: string;
  slug: string;
  logo?: string;
  is_active: boolean;
};

export type ProductVariant = {
  id: number;
  color: string;
  color_hex?: string;
  size: string;
  sku?: string;
  stock?: number;
  reserved_stock?: number;
  available_stock: number;
  price_modifier?: number;
  final_price: number;
  original_price?: number;
  is_active: boolean;
  images: ProductImage[];
};

export type ProductImage = {
  id: number;
  variant: number;
  image?: string;
  image_url?: string;
  alt_text: string;
  is_primary: boolean;
  sort_order: number;
};

export type ProductAttributeValue = {
  id: number;
  attribute: number;
  attribute_code: string;
  value: string;
};

export type ProductListItem = {
  id: number;
  name: string;
  slug: string;
  short_description: string;
  base_price: number;
  category: number;
  category_name: string;
  category_slug?: string;
  brand: number;
  brand_name: string;
  brand_slug?: string;
  gender: string;
  status: string;
  is_featured: boolean;
  is_bestseller: boolean;
  is_new: boolean;
  discount_percent?: number;
  discount_starts_at?: string | null;
  discount_ends_at?: string | null;
  is_discounted?: boolean;
  final_price?: number;
  original_price?: number;
  in_stock?: boolean;
  is_purchasable?: boolean;
  available_stock?: number;
  favorite_count?: number;
  sales_count?: number;
  variants: ProductVariant[];
  primary_image?: string | null;
  created_at: string;
};

export type ProductDetail = Omit<ProductListItem, "category" | "brand"> & {
  description: string;
  attribute_values: ProductAttributeValue[];
  category: number | Category;
  brand: number | Brand;
  category_name?: string;
  brand_name?: string;
  primary_image?: string | null;
};

export type PaginatedResponse<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

/**
 * لیست محصولات با فیلتر و صفحه‌بندی
 */
export async function fetchProducts(params?: {
  category?: string;
  category_id?: string | number;
  brand?: string;
  gender?: string;
  is_featured?: string;
  is_bestseller?: string;
  is_new?: string;
  search?: string;
  page?: number;
  page_size?: number;
  ordering?: string;
  price_min?: string | number;
  price_max?: string | number;
  size?: string;
  color?: string;
  in_stock?: string;
  discount?: string;
  section?: string;
}, options?: { signal?: AbortSignal }): Promise<PaginatedResponse<ProductListItem>> {
  const searchParams = new URLSearchParams();
  if (params?.category) searchParams.set("category", params.category);
  if (params?.category_id) searchParams.set("category_id", String(params.category_id));
  if (params?.brand) searchParams.set("brand", params.brand);
  if (params?.gender) searchParams.set("gender", params.gender);
  if (params?.is_featured) searchParams.set("is_featured", params.is_featured);
  if (params?.is_bestseller) searchParams.set("is_bestseller", params.is_bestseller);
  if (params?.is_new) searchParams.set("is_new", params.is_new);
  if (params?.search) searchParams.set("search", params.search);
  if (params?.page) searchParams.set("page", String(params.page));
  if (params?.page_size) searchParams.set("page_size", String(params.page_size));
  if (params?.ordering) searchParams.set("ordering", params.ordering);
  if (params?.price_min !== undefined && params?.price_min !== "") searchParams.set("price_min", String(params.price_min));
  if (params?.price_max !== undefined && params?.price_max !== "") searchParams.set("price_max", String(params.price_max));
  if (params?.size) searchParams.set("size", params.size);
  if (params?.color) searchParams.set("color", params.color);
  if (params?.in_stock) searchParams.set("in_stock", params.in_stock);
  if (params?.discount) searchParams.set("discount", params.discount);
  if (params?.section) searchParams.set("section", params.section);

  const { data } = await api.get<PaginatedResponse<ProductListItem>>(
    `/catalog/products/?${searchParams.toString()}`,
    { signal: options?.signal }
  );
  return data;
}

/**
 * جزئیات یک محصول بر اساس slug
 */
export async function fetchProductDetail(
  slug: string,
  options?: { signal?: AbortSignal }
): Promise<ProductDetail> {
  const { data } = await api.get<ProductDetail>(
    `/catalog/products/${slug}/`,
    { signal: options?.signal }
  );
  return data;
}

/**
 * محصولات انتخاب‌شده مدیر (featured)
 */
export async function fetchFeaturedProducts(): Promise<ProductListItem[]> {
  const { data } = await api.get<PaginatedResponse<ProductListItem>>(
    "/catalog/products/featured/"
  );
  return data.results;
}

/**
 * پرفروش‌ها
 */
export async function fetchBestsellers(): Promise<ProductListItem[]> {
  const { data } = await api.get<PaginatedResponse<ProductListItem>>(
    "/catalog/products/bestsellers/"
  );
  return data.results;
}

/**
 * جدیدترین‌ها
 */
export async function fetchNewArrivals(): Promise<ProductListItem[]> {
  const { data } = await api.get<PaginatedResponse<ProductListItem>>(
    "/catalog/products/new/"
  );
  return data.results;
}

/**
 * دسته‌بندی‌ها
 */
export async function fetchCategories(): Promise<Category[]> {
  const all: Category[] = [];
  let page = 1;
  // API صفحه‌بندی‌شده است؛ همه صفحه‌ها را می‌خوانیم تا دسته‌بندی والد در صفحات بعدی جا نماند.
  while (page <= 50) {
    const { data } = await api.get<PaginatedResponse<Category>>(
      "/catalog/categories/",
      { params: { page, page_size: 100 } }
    );
    if (Array.isArray(data.results)) all.push(...data.results);
    if (!data.next) break;
    page += 1;
  }
  return all;
}

/**
 * برندها
 */
export async function fetchBrands(): Promise<Brand[]> {
  const { data } = await api.get<PaginatedResponse<Brand>>(
    "/catalog/brands/"
  );
  return data.results;
}

/**
 * بخش‌های داینامیک صفحه اصلی (مدیریت‌شده از پنل ادمین)
 */
export type HomeSection = {
  key: string;
  title: string;
  subtitle: string;
  is_active: boolean;
  is_manual: boolean;
  display_limit: number;
  sort_order: number;
  show_view_all: boolean;
  total_count: number;
  products: ProductListItem[];
};

export async function fetchHomeSections(): Promise<HomeSection[]> {
  const { data } = await api.get<{ success: boolean; sections: HomeSection[] }>(
    "/catalog/home/"
  );
  return data.sections || [];
}

export async function fetchHomeSection(
  sectionKey: string,
  limit?: number
): Promise<HomeSection> {
  const query = limit ? `?limit=${encodeURIComponent(String(limit))}` : "";
  const { data } = await api.get<{ success: boolean; section: HomeSection }>(
    `/catalog/home/${encodeURIComponent(sectionKey)}/${query}`
  );
  return data.section;
}

/**
 * ثبت/حذف واقعی علاقه‌مندی برای محاسبه بخش محبوب‌ترین‌ها
 */
export async function toggleProductFavorite(
  productSlug: string,
  visitorKey: string,
  action: "add" | "remove" | "toggle" = "toggle"
): Promise<{ success: boolean; favorited: boolean; favorite_count: number }> {
  const { data } = await api.post(
    `/catalog/products/${encodeURIComponent(productSlug)}/favorite/`,
    {
      visitor_key: visitorKey,
      action,
    }
  );
  return data;
}

/**
 * بنرهای فعال صفحه اصلی
 */
export type BannerPlacement = "HERO" | "PROMO_LEFT" | "PROMO_RIGHT" | "EDITORIAL";

export type BannerSlide = {
  id?: number;
  title: string;
  display_title?: string;
  description?: string;
  button_text?: string;
  image_desktop: string;
  image_mobile: string;
  link_url: string;
  sort_order?: number;
  priority?: number;
};

export type Banner = {
  id: number;
  title: string;
  display_title?: string;
  description?: string;
  button_text?: string;
  image_desktop: string;
  image_mobile: string;
  link_url: string;
  placement: BannerPlacement | string;
  start_date?: string;
  end_date?: string;
  sort_order?: number;
  priority?: number;
  interval_ms?: number;
  slides?: BannerSlide[];
};

const LEGACY_BANNER_PLACEMENTS: Record<string, BannerPlacement> = {
  home_hero: "HERO",
  hero: "HERO",
  home_side: "PROMO_LEFT",
  promo_left: "PROMO_LEFT",
  promo_right: "PROMO_RIGHT",
  editorial: "EDITORIAL",
};

export function normalizeBannerPlacement(value: string): BannerPlacement | string {
  const raw = String(value || "").trim();
  if (["HERO", "PROMO_LEFT", "PROMO_RIGHT", "EDITORIAL"].includes(raw)) return raw;
  return LEGACY_BANNER_PLACEMENTS[raw.toLowerCase()] || raw;
}

function normalizeBannerSlide(
  raw: Partial<BannerSlide> & Partial<Banner>,
  fallbackId?: number
): BannerSlide {
  const desktop = raw.image_desktop || raw.image_mobile || "";
  const mobile = raw.image_mobile || desktop;
  return {
    id: raw.id ?? fallbackId,
    title: raw.title || "",
    display_title: raw.display_title || "",
    description: raw.description || "",
    button_text: raw.button_text || "",
    image_desktop: desktop,
    image_mobile: mobile,
    link_url: raw.link_url || "",
    sort_order: raw.sort_order,
    priority: raw.priority,
  };
}

export async function fetchActiveBanners(): Promise<Banner[]> {
  const { data } = await api.get<{ banners: Banner[] }>("/banners/active/");
  return (data.banners || []).map((banner) => {
    const slides =
      Array.isArray(banner.slides) && banner.slides.length
        ? banner.slides.map((slide) => normalizeBannerSlide(slide, banner.id))
        : [normalizeBannerSlide(banner, banner.id)];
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

/* ==================== BASKETBALL CATEGORY BANNER ==================== */

export type BasketballBannerLogoPosition = "top" | "bottom" | "media";
export type BasketballBannerAlign = "start" | "center";
export type BasketballBannerMediaPosition = "start" | "end";

export type BasketballBanner = {
  id: number | null;
  is_active: boolean;
  eyebrow: string;
  title: string;
  description: string;
  tags: string[];
  cta_text: string;
  cta_link: string;
  secondary_cta_text: string;
  secondary_cta_link: string;
  show_eyebrow: boolean;
  show_title: boolean;
  show_description: boolean;
  show_tags: boolean;
  show_cta: boolean;
  show_secondary_cta: boolean;
  show_product_count: boolean;
  image: string;
  logo: string;
  logo_position: BasketballBannerLogoPosition;
  logo_height: number;
  background_color: string;
  title_color: string;
  text_color: string;
  min_height: number;
  border_radius: number;
  content_align: BasketballBannerAlign;
  media_position: BasketballBannerMediaPosition;
  updated_at?: string;
};

/** تصویر پیش‌فرض بنر بسکتبال زمانی که تصویری در پنل آپلود نشده باشد. */
export const DEFAULT_BASKETBALL_IMAGE = "/assets/collections/basketball-collection.jpg";

/**
 * مقادیر پیش‌فرض بنر بخش دسته‌بندی بسکتبال؛ دقیقاً همان طراحی فعلی سایت.
 * این مقادیر فقط زمانی استفاده می‌شوند که API داده‌ای برنگرداند.
 */
export const DEFAULT_BASKETBALL_BANNER: BasketballBanner = {
  id: null,
  is_active: true,
  eyebrow: "BASKETBALL COLLECTION",
  title: "بازی رو [متفاوت] شروع کن.",
  description:
    "کفش‌های بسکتبال کتونی پیور (KATONI PURE) با پشتیبانی مچ، زیره چسبنده و واکنش سریع ساخته شده‌اند تا در هر دریبل، پرش و شوت یک قدم جلوتر باشی.",
  tags: ["پشتیبانی حرفه‌ای", "واکنش سریع", "چسبندگی بالا"],
  cta_text: "کالکشن بسکتبال",
  cta_link: "/shop?search=%D8%A8%D8%B3%DA%A9%D8%AA%D8%A8%D8%A7%D9%84",
  secondary_cta_text: "پرفروش‌ترین‌ها",
  secondary_cta_link: "/shop?section=bestsellers",
  show_eyebrow: true,
  show_title: true,
  show_description: true,
  show_tags: true,
  show_cta: true,
  show_secondary_cta: true,
  show_product_count: true,
  image: "",
  logo: "",
  logo_position: "top",
  logo_height: 56,
  background_color: "",
  title_color: "#FFFFFF",
  text_color: "#C2CEE0",
  min_height: 420,
  border_radius: 22,
  content_align: "start",
  media_position: "start",
  updated_at: "",
};

function keep<T>(value: T | null | undefined, fallback: T): T {
  return value === null || value === undefined ? fallback : value;
}

function keepText(value: string | null | undefined, fallback: string): string {
  if (typeof value !== "string") return fallback;
  return value;
}

/** نرمال‌سازی پاسخ API بنر بسکتبال و اعمال مقادیر پیش‌فرض در صورت خالی بودن. */
export function normalizeBasketballBanner(
  raw?: Partial<BasketballBanner> | null
): BasketballBanner {
  if (!raw) return { ...DEFAULT_BASKETBALL_BANNER, tags: [...DEFAULT_BASKETBALL_BANNER.tags] };
  const base = DEFAULT_BASKETBALL_BANNER;
  const logoHeight = Number(raw.logo_height);
  const minHeight = Number(raw.min_height);
  const radius = Number(raw.border_radius);
  const rawTags = Array.isArray(raw.tags)
    ? raw.tags.map((tag) => String(tag || "").trim()).filter(Boolean)
    : [];
  return {
    id: keep(raw.id, base.id),
    is_active: keep(raw.is_active, base.is_active),
    eyebrow: keepText(raw.eyebrow, base.eyebrow),
    title: keepText(raw.title, base.title),
    description: keepText(raw.description, base.description),
    tags: rawTags,
    cta_text: keepText(raw.cta_text, base.cta_text),
    cta_link: keepText(raw.cta_link, ""),
    secondary_cta_text: keepText(raw.secondary_cta_text, base.secondary_cta_text),
    secondary_cta_link: keepText(raw.secondary_cta_link, ""),
    show_eyebrow: keep(raw.show_eyebrow, base.show_eyebrow),
    show_title: keep(raw.show_title, base.show_title),
    show_description: keep(raw.show_description, base.show_description),
    show_tags: keep(raw.show_tags, base.show_tags),
    show_cta: keep(raw.show_cta, base.show_cta),
    show_secondary_cta: keep(raw.show_secondary_cta, base.show_secondary_cta),
    show_product_count: keep(raw.show_product_count, base.show_product_count),
    image: keepText(raw.image, ""),
    logo: keepText(raw.logo, ""),
    logo_position: keep(raw.logo_position, base.logo_position),
    logo_height: Number.isFinite(logoHeight) && logoHeight > 0 ? logoHeight : base.logo_height,
    background_color: keepText(raw.background_color, ""),
    title_color: keepText(raw.title_color, base.title_color) || base.title_color,
    text_color: keepText(raw.text_color, base.text_color) || base.text_color,
    min_height: Number.isFinite(minHeight) && minHeight > 0 ? minHeight : base.min_height,
    border_radius:
      Number.isFinite(radius) && radius >= 0 ? radius : base.border_radius,
    content_align: keep(raw.content_align, base.content_align),
    media_position: keep(raw.media_position, base.media_position),
    updated_at: raw.updated_at || "",
  };
}

export async function fetchBasketballBanner(): Promise<BasketballBanner> {
  try {
    const { data } = await api.get<{ banner?: Partial<BasketballBanner> }>(
      "/banners/basketball-section/"
    );
    return normalizeBasketballBanner(data?.banner ?? null);
  } catch {
    return normalizeBasketballBanner(null);
  }
}
