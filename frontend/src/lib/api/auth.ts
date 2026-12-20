import api from "../api";

export type User = {
  id: number;
  mobile: string;
  email: string;
  first_name: string;
  last_name: string;
  default_address?: string;
  city?: string;
  province?: string;
  postal_code?: string;
  phone_verified?: boolean;
  date_joined: string;
  last_login?: string | null;
  is_active?: boolean;
  is_staff: boolean;
  is_superuser: boolean;
};

export type RegisterData = {
  mobile: string;
  password: string;
  email?: string;
  first_name?: string;
  last_name?: string;
};

export type LoginData = {
  mobile: string;
  password: string;
};

export type TokenResponse = {
  access: string;
  refresh: string;
  user: User;
};

export type Address = {
  id: number;
  title: string;
  recipient_name: string;
  recipient_mobile: string;
  province: string;
  city: string;
  address: string;
  postal_code: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
};

export type AddressInput = {
  title?: string;
  recipient_name?: string;
  recipient_mobile?: string;
  province: string;
  city: string;
  address: string;
  postal_code: string;
  is_default?: boolean;
};

/**
 * ثبت‌نام کاربر جدید
 */
export async function register(data: RegisterData): Promise<{ success: boolean; user: User }> {
  const { data: response } = await api.post<{ success: boolean; user: User }>(
    "/auth/register/",
    data
  );
  return response;
}

/**
 * ورود کاربر و دریافت توکن
 */
export async function login(data: LoginData): Promise<TokenResponse> {
  const { data: response } = await api.post<TokenResponse>("/auth/login/", data);
  if (response.access) {
    localStorage.setItem("access_token", response.access);
    localStorage.setItem("refresh_token", response.refresh);
  }
  return response;
}

/**
 * خروج کاربر
 */
export async function logout(): Promise<void> {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem("access_token");
  localStorage.removeItem("refresh_token");
}

/**
 * دریافت مشخصات کاربر فعلی
 */
export async function fetchMe(): Promise<User> {
  const { data } = await api.get<{ success: boolean; user: User }>("/auth/me/");
  return data.user;
}

/**
 * به‌روزرسانی مشخصات کاربر
 */
export async function updateMe(data: Partial<User>): Promise<User> {
  const { data: response } = await api.patch<{ success: boolean; user: User }>(
    "/auth/me/",
    data
  );
  return response.user;
}

/**
 * تغییر رمز عبور
 */
export async function changePassword(data: {
  old_password: string;
  new_password: string;
  confirm_password: string;
}): Promise<{ success: boolean; message?: string }> {
  const { data: response } = await api.post<{ success: boolean; message?: string }>(
    "/auth/change-password/",
    data
  );
  return response;
}

/**
 * آدرس‌های کاربر
 */
export async function fetchAddresses(): Promise<Address[]> {
  const { data } = await api.get<{ success: boolean; results: Address[] }>(
    "/auth/addresses/"
  );
  return data.results ?? [];
}

export async function createAddress(payload: AddressInput): Promise<Address> {
  const { data } = await api.post<{ success: boolean; result: Address }>(
    "/auth/addresses/",
    payload
  );
  return data.result;
}

export async function updateAddress(
  id: number,
  payload: Partial<AddressInput>
): Promise<Address> {
  const { data } = await api.patch<{ success: boolean; result: Address }>(
    `/auth/addresses/${id}/`,
    payload
  );
  return data.result;
}

export async function deleteAddress(id: number): Promise<void> {
  await api.delete(`/auth/addresses/${id}/`);
}

export async function setDefaultAddress(id: number): Promise<Address> {
  const { data } = await api.post<{ success: boolean; result: Address }>(
    `/auth/addresses/${id}/default/`,
    {}
  );
  return data.result;
}

/**
 * خواندن توکن ذخیره‌شده
 */
export function getAccessToken(): string | null {
  if (typeof localStorage === "undefined") return null;
  return localStorage.getItem("access_token");
}
