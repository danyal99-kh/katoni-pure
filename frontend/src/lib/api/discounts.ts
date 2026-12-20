import api from "../api";

export type DiscountValidationResponse = {
  success: boolean;
  code: string;
  type: string;
  value: number;
  discount_amount: number;
  final_amount: number;
  error?: string;
};

/**
 * اعتبارسنجی کد تخفیف در سمت سرور
 */
export async function validateDiscountCode(code: string, amount: number): Promise<DiscountValidationResponse> {
  const { data } = await api.post<DiscountValidationResponse>("/discounts/validate/", {
    code,
    amount,
  });
  return data;
}