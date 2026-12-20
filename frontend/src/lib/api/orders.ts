import api from "../api";

export type OrderItem = {
  id: number;
  variant?: number;
  product_name_snapshot: string;
  product_name?: string;
  color: string;
  size: string;
  quantity: number;
  unit_price: number;
  total_price: number;
};

export type Shipment = {
  id: number;
  carrier: string;
  carrier_label: string;
  tracking_code: string;
  shipped_at?: string | null;
  tracking_url: string;
  notes?: string;
  updated_at?: string;
};

export type StatusHistoryItem = {
  id: number;
  from_status: string;
  from_status_label: string;
  to_status: string;
  to_status_label: string;
  note: string;
  changed_by_name?: string | null;
  changed_by_mobile?: string | null;
  created_at: string;
};

export type TimelineItem = {
  key: string;
  label: string;
  completed: boolean;
  current: boolean;
  at?: string | null;
};

export type Order = {
  id: number;
  order_number: string;
  user?: number | null;
  guest_name?: string;
  guest_mobile?: string;
  guest_province?: string;
  guest_city?: string;
  guest_address?: string;
  guest_postal_code?: string;
  shipping_cost: number;
  discount_amount: number;
  discount_code?: string | null;
  subtotal: number;
  total_amount: number;
  status: string;
  status_label?: string;
  payment_status: string;
  payment_status_label?: string;
  inventory_state?: string;
  guest_token?: string;
  reservation_expires_at?: string | null;
  cancellation_reason?: string;
  paid_at?: string | null;
  shipment?: Shipment | null;
  status_history?: StatusHistoryItem[];
  timeline?: TimelineItem[];
  items: OrderItem[];
  items_count?: number;
  admin_note?: string;
  created_at: string;
  updated_at: string;
};

export type PaginatedOrders = {
  count: number;
  next: string | null;
  previous: string | null;
  results: Order[];
};

/**
 * لیست سفارش‌های صفحه‌بندی‌شده کاربر/مدیر
 */
export async function fetchMyOrders(params?: {
  page?: number;
  page_size?: number;
  status?: string;
}): Promise<PaginatedOrders> {
  const sp = new URLSearchParams();
  if (params?.page) sp.set("page", String(params.page));
  if (params?.page_size) sp.set("page_size", String(params.page_size));
  if (params?.status) sp.set("status", params.status);
  const query = sp.toString();
  const { data } = await api.get<PaginatedOrders>(
    `/orders/${query ? `?${query}` : ""}`
  );
  return data;
}

/**
 * لیست سفارش‌های کاربر (سازگاری)
 */
export async function fetchOrders(): Promise<Order[]> {
  const data = await fetchMyOrders({ page_size: 100 });
  return data.results;
}

/**
 * جزئیات یک سفارش
 */
export async function fetchOrderDetail(orderNumber: string): Promise<Order> {
  const { data } = await api.get<Order>(`/orders/${orderNumber}/`);
  return data;
}

/**
 * لغو سفارش پرداخت‌نشده توسط مشتری
 */
export async function cancelMyOrder(orderNumber: string, reason?: string): Promise<Order> {
  const { data } = await api.post<{ success: boolean; order: Order }>(
    `/orders/${orderNumber}/cancel/`,
    { reason: reason || "" }
  );
  return data.order;
}

/**
 * ایجاد سفارش (مبالغ و تخفیف و ارسال کاملاً در سرور محاسبه می‌شوند)
 */
export async function createGuestOrder(payload: {
  guest_name?: string;
  guest_mobile?: string;
  guest_province?: string;
  guest_city?: string;
  guest_address?: string;
  guest_postal_code?: string;
  address_id?: number;
  items: Array<{ variant: number; quantity: number }>;
  coupon_code?: string;
  idempotency_key?: string;
}): Promise<Order> {
  const { data } = await api.post<Order>("/orders/", payload);
  return data;
}

export async function trackOrder(payload: {
  order_number: string;
  mobile: string;
}): Promise<Order> {
  const { data } = await api.post<Order>("/orders/track/", payload);
  return data;
}
