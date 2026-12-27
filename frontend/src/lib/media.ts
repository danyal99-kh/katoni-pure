/**
 * رسانه‌های آپلودی بک‌اند در مسیر `/media/...` نگهداری می‌شوند و Nginx آن‌ها را
 * مستقیماً سرو می‌کند؛ بهینه‌ساز Next Image برای واکشی این فایل‌ها باید آدرس
 * مطلق دامنه عمومی را داشته باشد تا درخواست داخلی به ریدایرکت HTTPS بک‌اند
 * نخورد و پاسخ خالی برنگرداند.
 */
const MEDIA_ORIGIN = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://katoni-pure.ir"
).replace(/\/+$/, "");

export function resolveMediaUrl(src?: string | null): string {
  const value = String(src || "").trim();
  if (!value) return "";
  if (value.startsWith("/media/")) {
    return `${MEDIA_ORIGIN}${value}`;
  }
  return value;
}
