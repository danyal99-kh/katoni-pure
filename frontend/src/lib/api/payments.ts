import api from "../api";

export type PaymentInitiateResponse = {
  success: boolean;
  transaction_id: string;
  amount: number;
  status: string;
  message: string;
  payment_url?: string;
  provider?: string;
};

export type PaymentCallbackResponse = {
  success: boolean;
  transaction_id: string;
  status: string;
};

export type PaymentStatusResponse = {
  success: boolean;
  transaction_id: string;
  order_number: string;
  status: string;
  payment_status: string;
  order_status: string;
  amount: number;
  verified: boolean;
};

/**
 * استعلام وضعیت واقعی تراکنش از سرور (صفحه نتیجه پرداخت).
 */
export async function fetchPaymentStatus(
  transactionId: string,
  orderNumber?: string
): Promise<PaymentStatusResponse> {
  const sp = new URLSearchParams({ transaction_id: transactionId });
  if (orderNumber) sp.set("order_number", orderNumber);
  const { data } = await api.get<PaymentStatusResponse>(
    `/payments/status/?${sp.toString()}`
  );
  return data;
}

/**
 * شروع فرآیند پرداخت از طریق درگاه پیکربندی‌شده.
 * در صورت عدم پیکربندی درگاه، سرور خطا برمی‌گرداند و هیچ پرداخت موفقی ثبت نمی‌شود.
 */
export async function initiatePayment(
  orderId: number,
  guestToken?: string
): Promise<PaymentInitiateResponse> {
  const { data } = await api.post<PaymentInitiateResponse>("/payments/initiate/", {
    order_id: orderId,
    guest_token: guestToken || "",
  });
  return data;
}

/**
 * Callback درگاه پرداخت
 */
export async function paymentCallback(payload: {
  transaction_id: string;
  status: string;
}): Promise<PaymentCallbackResponse> {
  const { data } = await api.post<PaymentCallbackResponse>(
    "/payments/callback/",
    payload
  );
  return data;
}

export type PaymentTransaction = {
  id: number;
  order_number: string;
  transaction_id: string;
  amount: number;
  status: string;
  provider: string;
  reference_id: string;
  created_at: string;
};

/**
 * لیست تراکنش‌های کاربر
 */
export async function fetchTransactions(): Promise<PaymentTransaction[]> {
  const { data } = await api.get<{ success: boolean; transactions: PaymentTransaction[] }>(
    "/payments/"
  );
  return data.transactions;
}
/* ==================== CARD-TO-CARD ==================== */

export type CardPaymentIdentity = {
  orderId?: number;
  orderNumber?: string;
  mobile?: string;
  guestToken?: string;
};

export type CardPaymentStatus =
  | "awaiting_payment"
  | "pending_review"
  | "approved"
  | "rejected"
  | "cancelled";

export type CardPaymentOrderInfo = {
  id: number;
  order_number: string;
  status: string;
  status_label: string;
  payment_status: string;
  payment_status_label: string;
  total_amount: number;
  subtotal?: number;
  shipping_cost?: number;
  discount_amount?: number;
  guest_name?: string;
  guest_mobile?: string;
  guest_province?: string;
  guest_city?: string;
  guest_address?: string;
  guest_postal_code?: string;
  user_name?: string | null;
  user_mobile?: string | null;
  created_at?: string;
  paid_at?: string | null;
  items?: Array<{
    id: number;
    product_name_snapshot: string;
    color: string;
    size: string;
    quantity: number;
    unit_price: number;
    total_price: number;
  }>;
  admin_note?: string;
};

export type CardPaymentStatusHistory = {
  id: number;
  from_status: string;
  from_status_label?: string;
  to_status: string;
  to_status_label?: string;
  note: string;
  changed_by_name?: string | null;
  created_at: string;
};

export type CardPayment = {
  id: number;
  payment_code: string;
  status: CardPaymentStatus;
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
  order: CardPaymentOrderInfo;
  order_number?: string;
  order_id?: number;
  user_id?: number | null;
  status_history?: CardPaymentStatusHistory[];
  created_at: string;
  updated_at: string;
};

export type CardPaymentStartResponse = {
  success: boolean;
  reused: boolean;
  payment: CardPayment;
  order_number: string;
  expected_amount: number;
  message: string;
  card_payment?: {
    enabled: boolean;
    account_name: string;
    bank_name: string;
    card_number: string;
    instructions: string;
  };
};

export type CardPaymentListResponse = {
  success: boolean;
  count: number;
  results: CardPayment[];
  latest: CardPayment | null;
};

export type CardPaymentSubmitPayload = {
  paidAmount: string;
  trackingCode?: string;
  paidAt?: string;
  receipt: File;
};

export type CardPaymentSubmitResponse = {
  success: boolean;
  reused: boolean;
  payment: CardPayment;
  order_number: string;
  status: CardPaymentStatus;
  status_label: string;
  amount_mismatch: boolean;
  message: string;
};

function appendIdentity(target: FormData | Record<string, string | number>, identity?: CardPaymentIdentity) {
  if (!identity) return;
  const write = (key: string, value?: string | number) => {
    if (value === undefined || value === null || value === "") return;
    if (target instanceof FormData) target.append(key, String(value));
    else target[key] = value;
  };
  write("guest_token", identity.guestToken);
  write("order_number", identity.orderNumber);
  write("mobile", identity.mobile);
}

export function buildIdentityParams(identity?: CardPaymentIdentity): {
  order_id?: number;
  order_number?: string;
  mobile?: string;
  guest_token?: string;
} {
  if (!identity) return {};
  return {
    order_id: identity.orderId,
    order_number: identity.orderNumber,
    mobile: identity.mobile,
    guest_token: identity.guestToken,
  };
}

export async function startCardPayment(
  orderId: number,
  identity?: CardPaymentIdentity
): Promise<CardPaymentStartResponse> {
  const payload: Record<string, string | number> = { order_id: orderId };
  appendIdentity(payload, identity);
  const { data } = await api.post<CardPaymentStartResponse>(
    "/payments/card/start/",
    payload
  );
  return data;
}

export async function submitCardPayment(
  paymentId: number,
  payload: CardPaymentSubmitPayload,
  identity?: CardPaymentIdentity,
  onUploadProgress?: (percent: number) => void
): Promise<CardPaymentSubmitResponse> {
  const form = new FormData();
  form.append("paid_amount", payload.paidAmount);
  form.append("tracking_code", payload.trackingCode || "");
  if (payload.paidAt) form.append("paid_at", payload.paidAt);
  appendIdentity(form, identity);
  form.append("receipt", payload.receipt);
  const { data } = await api.post<CardPaymentSubmitResponse>(
    `/payments/card/${paymentId}/submit/`,
    form,
    {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: (event) => {
        if (!onUploadProgress) return;
        const total = event.total || payload.receipt.size || 1;
        const percent = Math.min(100, Math.max(0, Math.round((event.loaded * 100) / total)));
        onUploadProgress(percent);
      },
    }
  );
  return data;
}

export async function fetchCardPayments(
  identity?: CardPaymentIdentity,
  status?: string
): Promise<CardPaymentListResponse> {
  const sp = new URLSearchParams();
  const params = buildIdentityParams(identity);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      sp.set(key, String(value));
    }
  });
  if (status) sp.set("status", status);
  const query = sp.toString();
  const { data } = await api.get<CardPaymentListResponse>(
    `/payments/card/${query ? `?${query}` : ""}`
  );
  return data;
}

export async function fetchCardPaymentDetail(
  paymentId: number,
  identity?: CardPaymentIdentity
): Promise<CardPayment> {
  const sp = new URLSearchParams();
  const params = buildIdentityParams(identity);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      sp.set(key, String(value));
    }
  });
  const query = sp.toString();
  const { data } = await api.get<{ success: boolean; payment: CardPayment }>(
    `/payments/card/${paymentId}/${query ? `?${query}` : ""}`
  );
  return data.payment;
}

export async function fetchCardPaymentReceiptBlob(
  paymentId: number,
  identity?: CardPaymentIdentity
): Promise<Blob> {
  const sp = new URLSearchParams();
  const params = buildIdentityParams(identity);
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      sp.set(key, String(value));
    }
  });
  const query = sp.toString();
  const { data } = await api.get<Blob>(
    `/payments/card/${paymentId}/receipt/${query ? `?${query}` : ""}`,
    { responseType: "blob" }
  );
  return data;
}
