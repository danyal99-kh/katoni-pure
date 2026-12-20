export type ApiErrorInfo = {
  message?: string;
  response?: {
    status?: number;
    data?: unknown;
  };
};

/**
 * تبدیل خطای نامشخص (مثلاً خطای Axios یا Error) به ساختار قابل استفاده.
 */
export function parseApiError(error: unknown): ApiErrorInfo {
  if (typeof error !== "object" || error === null) return {};
  const candidate = error as Record<string, unknown>;
  const result: ApiErrorInfo = {};
  if (typeof candidate.message === "string") {
    result.message = candidate.message;
  }
  const response = candidate.response;
  if (typeof response === "object" && response !== null) {
    const responseRecord = response as Record<string, unknown>;
    result.response = {};
    if (typeof responseRecord.status === "number") {
      result.response.status = responseRecord.status;
    }
    if ("data" in responseRecord) {
      result.response.data = responseRecord.data;
    }
  }
  return result;
}

/**
 * استخراج اولین پیام خطای خوانا از پاسخ سرور.
 */
export function firstErrorMessage(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return firstErrorMessage(value[0]);
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const preferred = record.error ?? record.detail;
    if (preferred !== undefined && preferred !== null) {
      return firstErrorMessage(preferred);
    }
    const first = Object.values(record)[0];
    return firstErrorMessage(first);
  }
  return String(value);
}

export function getResponseErrorMessage(error: unknown): string {
  return firstErrorMessage(parseApiError(error).response?.data);
}

export function getErrorMessage(error: unknown, fallback: string): string {
  const apiError = parseApiError(error);
  const message = firstErrorMessage(apiError.response?.data);
  return message || apiError.message || fallback;
}

export function getErrorStatus(error: unknown): number | undefined {
  return parseApiError(error).response?.status;
}

export function getResponseString(error: unknown, key: string): string {
  const data = parseApiError(error).response?.data;
  if (typeof data !== "object" || data === null) return "";
  const value = (data as Record<string, unknown>)[key];
  return typeof value === "string" ? value : "";
}
