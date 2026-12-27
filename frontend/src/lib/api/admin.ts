import api from "../api";
import type { OrderItem, Shipment, StatusHistoryItem, TimelineItem } from "./orders";
import {
  normalizeBasketballBanner,
  type BasketballBanner,
} from "./catalog";

export type AdminUser = {
  id: number;
  mobile: string;
  email: string;
  first_name: string;
  last_name: string;
  is_staff: boolean;
  is_superuser: boolean;
  date_joined: string;
};

export type AdminLoginResponse = {
  access: string;
  refresh: string;
  user: AdminUser;
};

export type AdminOrderStatus = {
  key: string;
  label: string;
  color: string;
};

/**
 * پاسخ لیست صفحه‌بندی‌شده
 */
type AdminPaginated<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

/**
 * پاسخ دیشبورد
 */
type DashboardStatsResponse = {
  success: boolean;
  stats: DashboardStats;
};

/**
 * ورود مدیر به پنل مدیریت
 */
export async function adminLogin(data: {
  mobile: string;
  password: string;
}): Promise<AdminLoginResponse> {
  const { data: response } = await api.post<AdminLoginResponse>(
    "/auth/login/",
    data
  );
  if (!response?.user?.is_staff) {
    await adminLogout();
    throw new Error("شما دسترسی مدیر سیستم را ندارید.");
  }
  if (response.access) {
    localStorage.setItem("admin_access_token", response.access);
    localStorage.setItem("admin_refresh_token", response.refresh);
    localStorage.setItem("admin_user", JSON.stringify(response.user));
  }
  return response;
}

/**
 * خروج مدیر
 */
export async function adminLogout(): Promise<void> {
  localStorage.removeItem("admin_access_token");
  localStorage.removeItem("admin_refresh_token");
  localStorage.removeItem("admin_user");
}

/**
 * دریافت مشخصات مدیر فعلی از localStorage
 */
export function getAdminUser(): AdminUser | null {
  if (typeof localStorage === "undefined") return null;
  const raw = localStorage.getItem("admin_user");
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * خواندن توکن مدیریت
 */
export function getAdminToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem("admin_access_token");
}

/**
 * بررسی مدیر به لاگ رسیده باشد
 */
export function isAdminAuthenticated(): boolean {
  const token = getAdminToken();
  const user = getAdminUser();
  return !!token && !!user && !!user.is_staff;
}

/**
 * آمار دیشبورد مدیریت
 */
export type DashboardStats = {
  total_orders: number;
  orders_24h: number;
  orders_7d: number;
  pending_orders: number;
  total_sales: number;
  total_products: number;
  published_products: number;
  total_variants: number;
  total_users: number;
  active_discounts: number;
  active_banners: number;
};

export async function fetchDashboardStats(): Promise<DashboardStats> {
  const { data } = await api.get<DashboardStatsResponse>(
    "/admin/dashboard-stats/"
  );
  return data.stats;
}

/**
 * سفارش‌ها برای پنل مدیریت
 */
export type AdminOrder = {
  id: number;
  order_number: string;
  guest_name?: string;
  guest_mobile?: string;
  guest_province?: string;
  guest_city?: string;
  guest_address?: string;
  guest_postal_code?: string;
  user?: number | null;
  user_mobile?: string | null;
  user_name?: string | null;
  user_email?: string | null;
  status: string;
  status_label?: string;
  payment_status: string;
  payment_status_label?: string;
  total_amount: number;
  subtotal?: number;
  shipping_cost?: number;
  discount_amount?: number;
  inventory_state?: string;
  cancellation_reason?: string;
  admin_note?: string;
  paid_at?: string | null;
  created_at: string;
  updated_at?: string;
  items_count: number;
  items?: OrderItem[];
  shipment?: Shipment | null;
  status_history?: StatusHistoryItem[];
  timeline?: TimelineItem[];
};

export type AdminOrderFilters = {
  status?: string;
  payment_status?: string;
  q?: string;
  customer?: number | string;
  date_from?: string;
  date_to?: string;
  page?: number;
  page_size?: number;
};

export async function fetchAdminOrders(
  params?: AdminOrderFilters
): Promise<AdminPaginated<AdminOrder>> {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.payment_status) sp.set("payment_status", params.payment_status);
  if (params?.q) sp.set("q", params.q);
  if (params?.customer) sp.set("customer", String(params.customer));
  if (params?.date_from) sp.set("date_from", params.date_from);
  if (params?.date_to) sp.set("date_to", params.date_to);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString();
  const { data } = await api.get<AdminPaginated<AdminOrder>>(
    `/admin/orders/${query ? `?${query}` : ""}`
  );
  return data;
}

export async function fetchAdminOrderDetail(id: number | string): Promise<AdminOrder> {
  const { data } = await api.get<{ success: boolean; result: AdminOrder }>(
    `/admin/orders/${id}/`
  );
  return data.result;
}

export type AdminOrderUpdatePayload = {
  status?: string;
  status_note?: string;
  cancellation_reason?: string;
  carrier?: string;
  tracking_code?: string;
  shipped_at?: string | null;
  shipment_notes?: string;
  admin_note?: string;
};

export async function updateAdminOrder(
  orderId: number | string,
  payload: AdminOrderUpdatePayload
): Promise<AdminOrder> {
  const { data } = await api.patch<{ success: boolean; result: AdminOrder }>(
    `/admin/orders/${orderId}/`,
    payload
  );
  return data.result;
}

/**
 * تغییر وضعیت سفارش توسط مدیر (سازگاری)
 */
export async function updateOrderStatus(
  orderId: number | string,
  payload: { status: string; cancellation_reason?: string; status_note?: string }
): Promise<AdminOrder> {
  return updateAdminOrder(orderId, payload);
}

/**
 * مشتریان
 */
export type AdminCustomer = {
  id: number;
  mobile: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  is_active: boolean;
  is_staff: boolean;
  is_superuser: boolean;
  date_joined: string;
  last_login?: string | null;
  order_count: number;
  successful_orders: number;
  total_spent: number;
  last_order_at?: string | null;
  addresses_count: number;
  addresses?: {
    id: number;
    title: string;
    recipient_name: string;
    recipient_mobile: string;
    province: string;
    city: string;
    address: string;
    postal_code: string;
    is_default: boolean;
  }[];
  orders?: AdminOrder[];
};

export async function fetchAdminCustomers(params?: {
  q?: string;
  is_active?: "true" | "false" | "";
  page?: number;
  page_size?: number;
}): Promise<AdminPaginated<AdminCustomer>> {
  const sp = new URLSearchParams();
  if (params?.q) sp.set("q", params.q);
  if (params?.is_active) sp.set("is_active", params.is_active);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString();
  const { data } = await api.get<AdminPaginated<AdminCustomer>>(
    `/admin/customers/${query ? `?${query}` : ""}`
  );
  return data;
}

export async function fetchAdminCustomerDetail(id: number | string): Promise<AdminCustomer> {
  const { data } = await api.get<{ success: boolean; result: AdminCustomer }>(
    `/admin/customers/${id}/`
  );
  return data.result;
}

export async function updateAdminCustomer(
  id: number | string,
  payload: { is_active?: boolean; first_name?: string; last_name?: string; email?: string }
): Promise<AdminCustomer> {
  const { data } = await api.patch<{ success: boolean; result: AdminCustomer }>(
    `/admin/customers/${id}/`,
    payload
  );
  return data.result;
}

/**
 * محصولات برای مدیریت
 */
export type AdminProductVariant = {
  id?: number;
  color: string;
  color_hex?: string;
  size: string;
  sku: string;
  stock: number;
  reserved_stock?: number;
  price_modifier?: number;
  is_active?: boolean;
  images?: { id: number; image?: string; image_url?: string; is_primary: boolean; alt_text: string; sort_order: number }[];
};

export type AdminProductPlacement = {
  section: string;
  section_label?: string;
  sort_order: number;
};

export type AdminProduct = {
  id: number;
  name: string;
  slug: string;
  description: string;
  short_description: string;
  category: number;
  category_name: string;
  brand: number;
  brand_name: string;
  gender: string;
  base_price: number;
  status: string;
  is_featured: boolean;
  is_bestseller: boolean;
  is_new: boolean;
  discount_percent?: number;
  active_discount_percent?: number;
  discount_starts_at?: string | null;
  discount_ends_at?: string | null;
  is_discounted?: boolean;
  final_price?: number;
  original_price?: number;
  placements?: AdminProductPlacement[];
  created_at: string;
  variants?: AdminProductVariant[];
};

export async function fetchAdminProducts(params?: {
  status?: string;
  search?: string;
  page?: number;
  page_size?: number;
}): Promise<AdminPaginated<AdminProduct>> {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.search) sp.set("search", params.search);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const { data } = await api.get<AdminPaginated<AdminProduct>>(
    `/admin/products/?${sp.toString()}`
  );
  return data;
}

export async function fetchAdminProductDetail(id: number | string): Promise<AdminProduct> {
  const { data } = await api.get<{ success: boolean; result: AdminProduct }>(
    `/admin/products/${id}/`
  );
  return data.result;
}

export async function createAdminProduct(formData: FormData): Promise<AdminProduct> {
  const { data } = await api.post<{ success: boolean; result: AdminProduct }>(
    "/admin/products/",
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data.result;
}

export async function updateAdminProduct(
  id: number | string,
  formData: FormData
): Promise<AdminProduct> {
  const { data } = await api.patch<{ success: boolean; result: AdminProduct }>(
    `/admin/products/${id}/`,
    formData,
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data.result;
}

export async function deleteAdminProduct(id: number | string): Promise<void> {
  await api.delete(`/admin/products/${id}/`);
}

/**
 * دسته‌بندی‌ها
 */
export type AdminCategory = {
  id: number;
  name: string;
  slug: string;
  description?: string;
  image?: string | null;
  parent?: number | null;
  is_active: boolean;
  sort_order: number;
  product_count?: number;
  children_count?: number;
};

export type AdminCategoryPayload = {
  name: string;
  slug: string;
  description?: string;
  parent?: number | string | null;
  is_active: boolean;
  sort_order: number;
  image?: File | null;
  remove_image?: boolean;
};

export async function fetchAdminCategories(params?: {
  search?: string;
  is_active?: "true" | "false" | "";
}): Promise<AdminCategory[]> {
  const sp = new URLSearchParams();
  if (params?.search?.trim()) sp.set("search", params.search.trim());
  if (params?.is_active) sp.set("is_active", params.is_active);
  const query = sp.toString();
  const { data } = await api.get<{ success?: boolean; results?: AdminCategory[] }>(
    `/admin/categories/${query ? `?${query}` : ""}`
  );
  return data.results || [];
}

function adminCategoryFormData(payload: AdminCategoryPayload): FormData {
  const form = new FormData();
  form.append("name", payload.name);
  form.append("slug", payload.slug || "");
  form.append("description", payload.description || "");
  form.append(
    "parent",
    payload.parent != null && String(payload.parent).trim() !== ""
      ? String(payload.parent)
      : ""
  );
  form.append("is_active", payload.is_active ? "true" : "false");
  form.append("sort_order", String(payload.sort_order ?? 0));
  if (payload.remove_image) form.append("remove_image", "true");
  if (payload.image) form.append("image", payload.image);
  return form;
}

export async function createAdminCategory(
  payload: AdminCategoryPayload
): Promise<AdminCategory> {
  const { data } = await api.post<{ success: boolean; result: AdminCategory }>(
    "/admin/categories/",
    adminCategoryFormData(payload),
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data.result;
}

export async function updateAdminCategory(
  id: number,
  payload: AdminCategoryPayload
): Promise<AdminCategory> {
  const { data } = await api.patch<{ success: boolean; result: AdminCategory }>(
    `/admin/categories/${id}/`,
    adminCategoryFormData(payload),
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data.result;
}

export async function deleteAdminCategory(id: number): Promise<void> {
  await api.delete(`/admin/categories/${id}/`);
}

export async function reorderAdminCategories(
  items: { id: number; sort_order: number }[]
): Promise<AdminCategory[]> {
  const { data } = await api.post<{ success: boolean; results: AdminCategory[] }>(
    "/admin/categories/reorder/",
    { items }
  );
  return data.results || [];
}

/**
 * برندها
 */
export type AdminBrand = {
  id: number;
  name: string;
  slug: string;
  logo?: string | null;
  is_active: boolean;
  sort_order?: number;
};

export async function fetchAdminBrands(): Promise<AdminBrand[]> {
  const { data } = await api.get<AdminPaginated<AdminBrand>>("/admin/brands/");
  return data.results;
}

/**
 * تخفیف‌ها
 */
export type AdminDiscount = {
  id: number;
  code: string;
  type: string;
  value: number;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  used_count: number;
};

export async function fetchAdminDiscounts(): Promise<AdminDiscount[]> {
  const { data } = await api.get<AdminPaginated<AdminDiscount>>(
    "/admin/discounts/"
  );
  return data.results;
}

/**
 * کاربران
 */
export type AdminUserList = {
  id: number;
  mobile: string;
  first_name: string;
  last_name: string;
  email: string;
  is_staff: boolean;
  is_active: boolean;
  date_joined: string;
};

export async function fetchAdminUsers(): Promise<AdminUserList[]> {
  const { data } = await api.get<AdminPaginated<AdminUserList>>("/admin/users/");
  return data.results;
}
export type StoreSettings = {
  store_name: string;
  phone: string;
  email: string;
  address: string;
  instagram: string;
  telegram: string;
  whatsapp: string;
  shipping_cost: number;
  free_shipping_threshold: number;
  announcement: string;
  support_hours: string;
  shipping_methods: string;
  delivery_time: string;
  about_content: string;
  terms_content: string;
  privacy_content: string;
  shipping_policy_content: string;
  return_policy_content: string;
  size_guide_content: string;
  size_chart: Array<{ size: string; foot_length_cm: string; note: string }>;
  faq_items: Array<{ question: string; answer: string }>;
  card_payment_enabled: boolean;
  card_payment_account_name: string;
  card_payment_bank_name: string;
  card_payment_card_number: string;
  card_payment_instructions: string;
  card_payment_available?: boolean;
};

export async function fetchAdminSettings(): Promise<StoreSettings> {
  const { data } = await api.get<{ success: boolean; result: StoreSettings }>(
    "/admin/settings/"
  );
  return data.result;
}

export async function updateAdminSettings(
  payload: Partial<StoreSettings>
): Promise<StoreSettings> {
  const { data } = await api.patch<{ success: boolean; result: StoreSettings }>(
    "/admin/settings/",
    payload
  );
  return data.result;
}

/**
 * بخش‌های محصولات صفحه اصلی
 */
export type AdminHomeSection = {
  id: number;
  key: string;
  title: string;
  subtitle: string;
  is_active: boolean;
  display_limit: number;
  sort_order: number;
  show_view_all: boolean;
  is_manual: boolean;
  product_count?: number;
  updated_at?: string | null;
};

export type AdminHomeSectionProduct = {
  id: number;
  name: string;
  slug: string;
  status: string;
  base_price: number;
  final_price?: number;
  original_price?: number;
  discount_percent?: number;
  is_discounted?: boolean;
  in_stock?: boolean;
  available_stock?: number;
  favorite_count?: number;
  sales_count?: number;
  placement_sort_order: number;
  placements?: AdminProductPlacement[];
};

export async function fetchAdminHomeSections(): Promise<AdminHomeSection[]> {
  const { data } = await api.get<{ success: boolean; sections: AdminHomeSection[] }>(
    "/admin/homepage/sections/"
  );
  return data.sections;
}

export async function fetchAdminHomeSection(
  key: string
): Promise<{ section: AdminHomeSection; products: AdminHomeSectionProduct[] }> {
  const { data } = await api.get<{
    success: boolean;
    section: AdminHomeSection;
    products: AdminHomeSectionProduct[];
  }>(`/admin/homepage/sections/${encodeURIComponent(key)}/`);
  return { section: data.section, products: data.products };
}

export async function updateAdminHomeSection(
  key: string,
  payload: Partial<Pick<AdminHomeSection, "title" | "subtitle" | "is_active" | "display_limit" | "sort_order" | "show_view_all">>
): Promise<{ section: AdminHomeSection; products: AdminHomeSectionProduct[] }> {
  const { data } = await api.patch<{
    success: boolean;
    section: AdminHomeSection;
    products: AdminHomeSectionProduct[];
  }>(`/admin/homepage/sections/${encodeURIComponent(key)}/`, payload);
  return { section: data.section, products: data.products };
}

export async function addAdminHomeSectionProduct(
  key: string,
  productId: number,
  sortOrder = 0
): Promise<void> {
  await api.post(`/admin/homepage/sections/${encodeURIComponent(key)}/products/`, {
    product_id: productId,
    sort_order: sortOrder,
  });
}

export async function reorderAdminHomeSectionProducts(
  key: string,
  items: { product_id: number; sort_order: number }[]
): Promise<void> {
  await api.patch(`/admin/homepage/sections/${encodeURIComponent(key)}/products/`, {
    items,
  });
}

export async function removeAdminHomeSectionProduct(
  key: string,
  productId: number
): Promise<void> {
  await api.delete(
    `/admin/homepage/sections/${encodeURIComponent(key)}/products/${productId}/`
  );
}

/**
 * بنرهای صفحه اصلی (پنل مدیریت)
 */
export type AdminBannerPlacement =
  | "HERO"
  | "PROMO_LEFT"
  | "PROMO_RIGHT"
  | "EDITORIAL";

export type AdminBanner = {
  id: number;
  title: string;
  display_title: string;
  description: string;
  button_text: string;
  image_desktop: string | null;
  image_mobile: string | null;
  link_url: string;
  destination_type: string;
  destination_page: string;
  destination_category: number | null;
  destination_product: number | null;
  destination_brand: number | null;
  placement: AdminBannerPlacement;
  is_active: boolean;
  is_visible?: boolean;
  start_date: string;
  end_date: string;
  sort_order: number;
  priority: number;
  slide_interval_ms: number;
};

export type AdminBannerPayload = {
  title: string;
  display_title?: string;
  description?: string;
  button_text?: string;
  link_url?: string;
  destination_type?: string;
  destination_page?: string;
  destination_category?: number | null;
  destination_product?: number | null;
  destination_brand?: number | null;
  placement: AdminBannerPlacement;
  start_date: string;
  end_date: string;
  priority: number;
  is_active: boolean;
  slide_interval_ms?: number;
  image_desktop?: File | null;
  image_mobile?: File | null;
};

export type AdminBannerPatch = {
  title?: string;
  display_title?: string;
  description?: string;
  button_text?: string;
  link_url?: string;
  destination_type?: string;
  destination_page?: string;
  destination_category?: number | null;
  destination_product?: number | null;
  destination_brand?: number | null;
  placement?: AdminBannerPlacement;
  start_date?: string;
  end_date?: string;
  priority?: number;
  sort_order?: number;
  is_active?: boolean;
  slide_interval_ms?: number;
};

function bannerFormData(payload: AdminBannerPayload): FormData {
  const form = new FormData();
  form.append("title", payload.title);
  form.append("display_title", payload.display_title || "");
  form.append("description", payload.description || "");
  form.append("button_text", payload.button_text || "");
  form.append("link_url", payload.link_url || "");
  form.append("destination_type", payload.destination_type || "custom");
  form.append("destination_page", payload.destination_page || "");
  form.append(
    "destination_category",
    payload.destination_category != null ? String(payload.destination_category) : ""
  );
  form.append(
    "destination_product",
    payload.destination_product != null ? String(payload.destination_product) : ""
  );
  form.append(
    "destination_brand",
    payload.destination_brand != null ? String(payload.destination_brand) : ""
  );
  form.append("placement", payload.placement);
  form.append("start_date", payload.start_date);
  form.append("end_date", payload.end_date);
  form.append("sort_order", String(payload.priority));
  form.append("priority", String(payload.priority));
  form.append("is_active", payload.is_active ? "true" : "false");
  form.append("slide_interval_ms", String(payload.slide_interval_ms ?? 5000));
  if (payload.image_desktop) form.append("image_desktop", payload.image_desktop);
  if (payload.image_mobile) form.append("image_mobile", payload.image_mobile);
  return form;
}

export async function fetchAdminBanners(): Promise<AdminBanner[]> {
  const { data } = await api.get<{ success: boolean; results: AdminBanner[] }>(
    "/admin/banners/"
  );
  return data.results || [];
}

export async function createAdminBanner(
  payload: AdminBannerPayload
): Promise<AdminBanner> {
  const { data } = await api.post<{ success: boolean; result: AdminBanner }>(
    "/admin/banners/",
    bannerFormData(payload),
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data.result;
}

export async function updateAdminBanner(
  id: number,
  payload: AdminBannerPayload
): Promise<AdminBanner> {
  const { data } = await api.patch<{ success: boolean; result: AdminBanner }>(
    `/admin/banners/${id}/`,
    bannerFormData(payload),
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return data.result;
}

export async function patchAdminBanner(
  id: number,
  payload: AdminBannerPatch
): Promise<AdminBanner> {
  const { data } = await api.patch<{ success: boolean; result: AdminBanner }>(
    `/admin/banners/${id}/`,
    payload
  );
  return data.result;
}

export async function deleteAdminBanner(id: number): Promise<void> {
  await api.delete(`/admin/banners/${id}/`);
}

/* ==================== ADMIN CARD-TO-CARD PAYMENTS ==================== */

export type AdminCardPayment = {
  id: number;
  payment_code: string;
  status: "awaiting_payment" | "pending_review" | "approved" | "rejected" | "cancelled";
  status_label: string;
  expected_amount: number;
  paid_amount: number | null;
  amount_mismatch: boolean;
  tracking_code: string;
  paid_at: string | null;
  submitted_at: string | null;
  rejection_reason: string;
  reviewed_at: string | null;
  reviewed_by_name?: string | null;
  reviewed_by_mobile?: string | null;
  has_receipt: boolean;
  is_active: boolean;
  customer_name: string;
  customer_mobile: string;
  customer_type: "user" | "guest";
  order_number?: string;
  order_id?: number;
  user_id?: number | null;
  order: {
    id: number;
    order_number: string;
    status: string;
    status_label: string;
    payment_status: string;
    payment_status_label: string;
    inventory_state?: string;
    total_amount: number;
    subtotal: number;
    shipping_cost: number;
    discount_amount: number;
    guest_name: string;
    guest_mobile: string;
    guest_province: string;
    guest_city: string;
    guest_address: string;
    guest_postal_code: string;
    user_mobile?: string | null;
    user_name?: string | null;
    user_email?: string | null;
    cancellation_reason?: string;
    admin_note?: string;
    created_at: string;
    paid_at: string | null;
    items: Array<{
      id: number;
      product_name_snapshot: string;
      color: string;
      size: string;
      quantity: number;
      unit_price: number;
      total_price: number;
    }>;
  };
  status_history?: Array<{
    id: number;
    from_status: string;
    from_status_label?: string;
    to_status: string;
    to_status_label?: string;
    note: string;
    changed_by_name?: string | null;
    created_at: string;
  }>;
  created_at: string;
  updated_at: string;
};

export type AdminCardPaymentTabCounts = {
  all: number;
  pending_review: number;
  approved: number;
  rejected: number;
  awaiting_payment: number;
  cancelled: number;
};

export type AdminCardPaymentListResponse = AdminPaginated<AdminCardPayment> & {
  success: boolean;
  total_all: number;
  tab_counts: AdminCardPaymentTabCounts;
};

export type AdminCardPaymentFilters = {
  status?: string;
  q?: string;
  date_from?: string;
  date_to?: string;
  amount_mismatch?: string;
  page?: number;
  page_size?: number;
};

export async function fetchAdminCardPayments(
  params?: AdminCardPaymentFilters
): Promise<AdminCardPaymentListResponse> {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== "all") sp.set("status", params.status);
  if (params?.q?.trim()) sp.set("q", params.q.trim());
  if (params?.date_from) sp.set("date_from", params.date_from);
  if (params?.date_to) sp.set("date_to", params.date_to);
  if (params?.amount_mismatch) sp.set("amount_mismatch", params.amount_mismatch);
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  const query = sp.toString();
  const { data } = await api.get<AdminCardPaymentListResponse>(
    `/admin/card-payments/${query ? `?${query}` : ""}`
  );
  return data;
}

export async function fetchAdminCardPaymentDetail(
  id: number
): Promise<AdminCardPayment> {
  const { data } = await api.get<{ success: boolean; result: AdminCardPayment }>(
    `/admin/card-payments/${id}/`
  );
  return data.result;
}

export async function approveAdminCardPayment(
  id: number,
  note?: string
): Promise<{ success: boolean; changed: boolean; result: AdminCardPayment; message: string }> {
  const { data } = await api.post<{
    success: boolean;
    changed: boolean;
    result: AdminCardPayment;
    message: string;
  }>(`/admin/card-payments/${id}/approve/`, { note: note || "" });
  return data;
}

export async function rejectAdminCardPayment(
  id: number,
  reason: string
): Promise<{ success: boolean; changed: boolean; result: AdminCardPayment; message: string }> {
  const { data } = await api.post<{
    success: boolean;
    changed: boolean;
    result: AdminCardPayment;
    message: string;
  }>(`/admin/card-payments/${id}/reject/`, { reason });
  return data;
}

export async function fetchAdminCardPaymentReceiptBlob(
  id: number
): Promise<Blob> {
  const { data } = await api.get<Blob>(
    `/admin/card-payments/${id}/receipt/`,
    { responseType: "blob" }
  );
  return data;
}

/* ==================== ADMIN BASKETBALL CATEGORY BANNER ==================== */

export type AdminBasketballBannerPatch = Partial<
  Pick<
    BasketballBanner,
    | "eyebrow"
    | "title"
    | "description"
    | "tags"
    | "cta_text"
    | "cta_link"
    | "secondary_cta_text"
    | "secondary_cta_link"
    | "show_eyebrow"
    | "show_title"
    | "show_description"
    | "show_tags"
    | "show_cta"
    | "show_secondary_cta"
    | "show_product_count"
    | "logo_position"
    | "logo_height"
    | "background_color"
    | "title_color"
    | "text_color"
    | "min_height"
    | "border_radius"
    | "content_align"
    | "media_position"
    | "is_active"
  >
> & {
  image?: File | null;
  remove_image?: boolean;
  logo?: File | null;
  remove_logo?: boolean;
};

const BASKETBALL_TEXT_FIELDS = [
  "eyebrow",
  "title",
  "description",
  "cta_text",
  "cta_link",
  "secondary_cta_text",
  "secondary_cta_link",
  "logo_position",
  "background_color",
  "title_color",
  "text_color",
  "content_align",
  "media_position",
] as const;

const BASKETBALL_NUMBER_FIELDS = [
  "logo_height",
  "min_height",
  "border_radius",
] as const;

const BASKETBALL_BOOLEAN_FIELDS = [
  "show_eyebrow",
  "show_title",
  "show_description",
  "show_tags",
  "show_cta",
  "show_secondary_cta",
  "show_product_count",
  "is_active",
] as const;

function basketballBannerFormData(payload: AdminBasketballBannerPatch): FormData {
  const form = new FormData();
  for (const key of BASKETBALL_TEXT_FIELDS) {
    if (key in payload) form.append(key, String(payload[key] ?? ""));
  }
  for (const key of BASKETBALL_NUMBER_FIELDS) {
    if (key in payload) form.append(key, String(payload[key] ?? ""));
  }
  for (const key of BASKETBALL_BOOLEAN_FIELDS) {
    if (key in payload) form.append(key, payload[key] ? "true" : "false");
  }
  if ("tags" in payload && Array.isArray(payload.tags)) {
    form.append("tags", JSON.stringify(payload.tags));
  }
  if (payload.remove_image) form.append("remove_image", "true");
  if (payload.image) form.append("image", payload.image);
  if (payload.remove_logo) form.append("remove_logo", "true");
  if (payload.logo) form.append("logo", payload.logo);
  return form;
}

export async function fetchAdminBasketballBanner(): Promise<BasketballBanner> {
  const { data } = await api.get<{ success: boolean; result: Partial<BasketballBanner> }>(
    "/admin/banners/basketball-banner/"
  );
  return normalizeBasketballBanner(data.result ?? null);
}

export async function updateAdminBasketballBanner(
  payload: AdminBasketballBannerPatch
): Promise<BasketballBanner> {
  const { data } = await api.patch<{ success: boolean; result: Partial<BasketballBanner> }>(
    "/admin/banners/basketball-banner/",
    basketballBannerFormData(payload),
    { headers: { "Content-Type": "multipart/form-data" } }
  );
  return normalizeBasketballBanner(data.result ?? null);
}
