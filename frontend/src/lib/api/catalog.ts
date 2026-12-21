import api from "../api";

export type Category = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  image?: string;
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
}): Promise<PaginatedResponse<ProductListItem>> {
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
    `/catalog/products/?${searchParams.toString()}`
  );
  return data;
}

/**
 * جزئیات یک محصول بر اساس slug
 */
export async function fetchProductDetail(slug: string): Promise<ProductDetail> {
  const { data } = await api.get<ProductDetail>(`/catalog/products/${slug}/`);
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
