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