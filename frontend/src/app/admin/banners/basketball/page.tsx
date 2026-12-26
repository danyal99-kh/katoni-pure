"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Image as ImageIcon,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from "lucide-react";
import { parseApiError } from "@/lib/api-errors";
import {
  fetchAdminBasketballBanner,
  updateAdminBasketballBanner,
  type AdminBasketballBannerPatch,
} from "@/lib/api/admin";
import {
  DEFAULT_BASKETBALL_BANNER,
  DEFAULT_BASKETBALL_IMAGE,
  normalizeBasketballBanner,
  type BasketballBanner,
  type BasketballBannerAlign,
  type BasketballBannerLogoPosition,
  type BasketballBannerMediaPosition,
} from "@/lib/api/catalog";
import NumberInput, {
  parseIntegerInput,
  toInputValue,
} from "@/components/admin/NumberInput";

type FormState = {
  eyebrow: string;
  title: string;
  description: string;
  tagsText: string;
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
  logo_position: BasketballBannerLogoPosition;
  logo_height: string;
  background_color: string;
  title_color: string;
  text_color: string;
  min_height: string;
  border_radius: string;
  content_align: BasketballBannerAlign;
  media_position: BasketballBannerMediaPosition;
  is_active: boolean;
};

const box = "kp-admin-input";

const LOGO_POSITIONS: Array<{ value: BasketballBannerLogoPosition; label: string }> = [
  { value: "top", label: "بالای متن" },
  { value: "bottom", label: "پایین متن" },
  { value: "media", label: "روی تصویر بنر" },
];

const ALIGN_OPTIONS: Array<{ value: BasketballBannerAlign; label: string }> = [
  { value: "start", label: "شروع (راست‌چین در فارسی)" },
  { value: "center", label: "وسط‌چین" },
];

const MEDIA_POSITIONS: Array<{ value: BasketballBannerMediaPosition; label: string }> = [
  { value: "start", label: "تصویر در ابتدا (سمت راست در فارسی)" },
  { value: "end", label: "تصویر در انتها (سمت چپ در فارسی)" },
];

const BACKGROUND_PRESETS = ["", "#0F1724", "#101820", "#1D2430", "#123A5A", "#3A1D5A", "#5A1D2B"];
const COLOR_PRESETS = ["#FFFFFF", "#C2CEE0", "#4DA3FF", "#FFD166", "#F87171", "#34D399"];

function toForm(banner: BasketballBanner): FormState {
  return {
    eyebrow: banner.eyebrow,
    title: banner.title,
    description: banner.description,
    tagsText: (banner.tags || []).join("\n"),
    cta_text: banner.cta_text,
    cta_link: banner.cta_link,
    secondary_cta_text: banner.secondary_cta_text,
    secondary_cta_link: banner.secondary_cta_link,
    show_eyebrow: banner.show_eyebrow,
    show_title: banner.show_title,
    show_description: banner.show_description,
    show_tags: banner.show_tags,
    show_cta: banner.show_cta,
    show_secondary_cta: banner.show_secondary_cta,
    show_product_count: banner.show_product_count,
    logo_position: banner.logo_position,
    logo_height: toInputValue(banner.logo_height),
    background_color: banner.background_color,
    title_color: banner.title_color,
    text_color: banner.text_color,
    min_height: toInputValue(banner.min_height),
    border_radius: toInputValue(banner.border_radius),
    content_align: banner.content_align,
    media_position: banner.media_position,
    is_active: banner.is_active,
  };
}

function parseTags(text: string): string[] {
  return text
    .split(/[\n,،]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function formatError(error: unknown): string {
  const apiError = parseApiError(error);
  const data = apiError.response?.data;
  const record =
    typeof data === "object" && data !== null ? (data as Record<string, unknown>) : null;
  const raw = record ? record.error ?? record.detail ?? record : data;
  if (raw == null) return apiError.message || "خطایی رخ داد.";
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw.join(" ");
  if (typeof raw === "object") {
    return Object.entries(raw as Record<string, unknown>)
      .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(" ") : String(value)}`)
      .join(" — ");
  }
  return String(raw);
}

function renderTitleParts(title: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const pattern = /\[([^\]]+)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(title)) !== null) {
    if (match.index > lastIndex) parts.push(title.slice(lastIndex, match.index));
    parts.push(
      <em key={`hl-${key++}`} style={{ color: "#4DA3FF", fontStyle: "normal" }}>
        {match[1]}
      </em>
    );
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < title.length) parts.push(title.slice(lastIndex));
  return parts;
}

export default function AdminBasketballBannerPage() {
  const [banner, setBanner] = useState<BasketballBanner>(() =>
    normalizeBasketballBanner(DEFAULT_BASKETBALL_BANNER)
  );
  const [form, setForm] = useState<FormState | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>("");
  const [removeImage, setRemoveImage] = useState(false);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [removeLogo, setRemoveLogo] = useState(false);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyBanner = useCallback((next: BasketballBanner) => {
    const normalized = normalizeBasketballBanner(next);
    setBanner(normalized);
    setForm(toForm(normalized));
    setImageFile(null);
    setRemoveImage(false);
    setImagePreview(normalized.image || "");
    setLogoFile(null);
    setRemoveLogo(false);
    setLogoPreview(normalized.logo || "");
    if (imageInputRef.current) imageInputRef.current.value = "";
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAdminBasketballBanner();
      applyBanner(data);
    } catch (e) {
      setError(formatError(e));
      setForm(toForm(normalizeBasketballBanner(DEFAULT_BASKETBALL_BANNER)));
    } finally {
      setLoading(false);
    }
  }, [applyBanner]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!imageFile) return;
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  useEffect(() => {
    if (!logoFile) return;
    const url = URL.createObjectURL(logoFile);
    setLogoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [logoFile]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  };

  const dirty = useMemo(() => {
    if (!form) return false;
    const saved = toForm(banner);
    if (imageFile || removeImage || logoFile || removeLogo) return true;
    return (Object.keys(saved) as Array<keyof FormState>).some(
      (key) => saved[key] !== form[key]
    );
  }, [banner, form, imageFile, removeImage, logoFile, removeLogo]);

  const showImage = Boolean(imagePreview) && !removeImage;
  const bannerImageSrc = showImage ? imagePreview : DEFAULT_BASKETBALL_IMAGE;
  const showLogo = Boolean(logoPreview) && !removeLogo;

  const save = async () => {
    if (!form) return;
    setError("");
    setSuccess("");
    const logoHeight = parseIntegerInput(form.logo_height);
    const minHeight = parseIntegerInput(form.min_height);
    const borderRadius = parseIntegerInput(form.border_radius);
    if (logoHeight === null || Number.isNaN(logoHeight) || logoHeight < 24 || logoHeight > 240) {
      setError("ارتفاع لوگو باید یک عدد بین ۲۴ تا ۲۴۰ پیکسل باشد.");
      return;
    }
    if (minHeight === null || Number.isNaN(minHeight) || minHeight < 240 || minHeight > 900) {
      setError("حداقل ارتفاع بنر باید یک عدد بین ۲۴۰ تا ۹۰۰ پیکسل باشد.");
      return;
    }
    if (borderRadius === null || Number.isNaN(borderRadius) || borderRadius < 0 || borderRadius > 60) {
      setError("گردی گوشه‌ها باید یک عدد بین ۰ تا ۶۰ پیکسل باشد.");
      return;
    }

    const payload: AdminBasketballBannerPatch = {
      eyebrow: form.eyebrow.trim(),
      title: form.title.trim(),
      description: form.description.trim(),
      tags: parseTags(form.tagsText),
      cta_text: form.cta_text.trim(),
      cta_link: form.cta_link.trim(),
      secondary_cta_text: form.secondary_cta_text.trim(),
      secondary_cta_link: form.secondary_cta_link.trim(),
      show_eyebrow: form.show_eyebrow,
      show_title: form.show_title,
      show_description: form.show_description,
      show_tags: form.show_tags,
      show_cta: form.show_cta,
      show_secondary_cta: form.show_secondary_cta,
      show_product_count: form.show_product_count,
      logo_position: form.logo_position,
      logo_height: logoHeight,
      background_color: form.background_color.trim(),
      title_color: form.title_color.trim(),
      text_color: form.text_color.trim(),
      min_height: minHeight,
      border_radius: borderRadius,
      content_align: form.content_align,
      media_position: form.media_position,
      is_active: form.is_active,
    };
    if (imageFile) payload.image = imageFile;
    if (removeImage && !imageFile) payload.remove_image = true;
    if (logoFile) payload.logo = logoFile;
    if (removeLogo && !logoFile) payload.remove_logo = true;

    setBusy(true);
    try {
      const updated = await updateAdminBasketballBanner(payload);
      applyBanner(updated);
      setSuccess("تغییرات بنر ذخیره شد و در صفحه اصلی سایت اعمال شد.");
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async () => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const updated = await updateAdminBasketballBanner({ is_active: !banner.is_active });
      setBanner(updated);
      setForm((current) => (current ? { ...current, is_active: updated.is_active } : current));
      setSuccess(
        updated.is_active
          ? "بنر فعال شد و در صفحه اصلی نمایش داده می‌شود."
          : "بنر غیرفعال شد و از صفحه اصلی مخفی می‌شود."
      );
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  };

  const resetForm = () => {
    setError("");
    setSuccess("");
    applyBanner(banner);
  };

  const onPickImage = (file: File | null) => {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!/\.(jpe?g|png|webp|gif)$/.test(name)) {
      setError("فرمت تصویر مجاز نیست؛ فقط JPEG، PNG، WebP یا GIF.");
      if (imageInputRef.current) imageInputRef.current.value = "";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("حجم تصویر بنر نباید بیشتر از ۵ مگابایت باشد.");
      if (imageInputRef.current) imageInputRef.current.value = "";
      return;
    }
    setError("");
    setRemoveImage(false);
    setImageFile(file);
  };

  const onPickLogo = (file: File | null) => {
    if (!file) return;
    const name = file.name.toLowerCase();
    if (!/\.(svg|png|webp)$/.test(name)) {
      setError("فرمت لوگو مجاز نیست؛ فقط SVG، PNG یا WebP.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("حجم لوگو نباید بیشتر از ۲ مگابایت باشد.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setError("");
    setRemoveLogo(false);
    setLogoFile(file);
  };

  const preview = form;
  const previewTags = preview ? parseTags(preview.tagsText) : [];

  return (
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">مدیریت بنر دسته‌بندی بسکتبال</h1>
          <p className="kp-admin-subtitle">
            بنر بخش «دسته‌بندی تخصصی بسکتبال» در صفحه اصلی؛ همه متن‌ها، لوگو، رنگ‌ها و ابعاد از
            همین بخش مدیریت می‌شوند و بدون بیلد مجدد در سایت اعمال می‌شوند.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`kp-admin-badge ${banner.is_active ? "is-success" : "is-muted"}`}>
            {banner.is_active ? "فعال در سایت" : "غیرفعال (مخفی)"}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={toggleActive}
            className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-sm"
          >
            {banner.is_active ? "غیرفعال کردن بنر" : "فعال کردن بنر"}
          </button>
          <Link href="/" target="_blank" className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm">
            <Eye size={15} />
            مشاهده در سایت
          </Link>
        </div>
      </div>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="kp-admin-alert kp-admin-alert-success" role="status">
          <CheckCircle2 size={16} />
          <span>{success}</span>
        </div>
      )}

      {loading || !form || !preview ? (
        <div className="kp-admin-card">
          <p className="kp-admin-hint">در حال دریافت تنظیمات بنر...</p>
        </div>
      ) : (
        <div className="grid xl:grid-cols-[minmax(0,1fr)_420px] gap-4 items-start">
          <div className="space-y-4 min-w-0">
            {/* متن‌ها */}
            <section className="kp-admin-card space-y-4">
              <h2 className="kp-admin-section-title !mb-0">متن‌های بنر</h2>
              <div className="kp-admin-grid kp-admin-grid-2">
                <label className="kp-admin-field">
                  <span className="kp-admin-label">عنوان کوچک بالای بنر (Eyebrow)</span>
                  <input
                    className={box}
                    dir="auto"
                    value={form.eyebrow}
                    onChange={(e) => setField("eyebrow", e.target.value)}
                    placeholder="BASKETBALL COLLECTION"
                  />
                  <span className="kp-admin-hint">متن انگلیسی یا فارسی؛ خالی بودن یعنی نمایش داده نشود.</span>
                </label>
                <label className="kp-admin-field">
                  <span className="kp-admin-label">عنوان اصلی</span>
                  <input
                    className={box}
                    dir="auto"
                    value={form.title}
                    onChange={(e) => setField("title", e.target.value)}
                    placeholder="بازی رو [متفاوت] شروع کن."
                  />
                  <span className="kp-admin-hint">
                    کلمه‌ای که می‌خواهید با رنگ تأکیدی نمایش داده شود را داخل [] بگذارید.
                  </span>
                </label>
              </div>
              <label className="kp-admin-field">
                <span className="kp-admin-label">متن توضیحات</span>
                <textarea
                  className={box}
                  rows={3}
                  dir="auto"
                  value={form.description}
                  onChange={(e) => setField("description", e.target.value)}
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">برچسب‌ها (هر برچسب در یک خط)</span>
                <textarea
                  className={box}
                  rows={3}
                  dir="auto"
                  value={form.tagsText}
                  onChange={(e) => setField("tagsText", e.target.value)}
                  placeholder={"پشتیبانی حرفه‌ای\nواکنش سریع\nچسبندگی بالا"}
                />
                <span className="kp-admin-hint">حداکثر ۶ برچسب؛ هر برچسب حداکثر ۴۰ کاراکتر.</span>
              </label>
              <div className="flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                  <input
                    type="checkbox"
                    className="accent-[#4DA3FF]"
                    checked={form.show_eyebrow}
                    onChange={(e) => setField("show_eyebrow", e.target.checked)}
                  />
                  نمایش عنوان کوچک
                </label>
                <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                  <input
                    type="checkbox"
                    className="accent-[#4DA3FF]"
                    checked={form.show_title}
                    onChange={(e) => setField("show_title", e.target.checked)}
                  />
                  نمایش عنوان اصلی
                </label>
                <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                  <input
                    type="checkbox"
                    className="accent-[#4DA3FF]"
                    checked={form.show_description}
                    onChange={(e) => setField("show_description", e.target.checked)}
                  />
                  نمایش توضیحات
                </label>
                <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                  <input
                    type="checkbox"
                    className="accent-[#4DA3FF]"
                    checked={form.show_tags}
                    onChange={(e) => setField("show_tags", e.target.checked)}
                  />
                  نمایش برچسب‌ها
                </label>
              </div>
            </section>

            {/* دکمه‌ها */}
            <section className="kp-admin-card space-y-4">
              <h2 className="kp-admin-section-title !mb-0">دکمه‌ها و لینک‌ها</h2>
              <div className="kp-admin-grid kp-admin-grid-2">
                <label className="kp-admin-field">
                  <span className="kp-admin-label">متن دکمه اصلی (CTA)</span>
                  <input
                    className={box}
                    dir="auto"
                    value={form.cta_text}
                    onChange={(e) => setField("cta_text", e.target.value)}
                  />
                </label>
                <label className="kp-admin-field">
                  <span className="kp-admin-label">لینک دکمه اصلی</span>
                  <input
                    className={box}
                    dir="ltr"
                    value={form.cta_link}
                    onChange={(e) => setField("cta_link", e.target.value)}
                    placeholder="/shop?search=بسکتبال"
                  />
                  <span className="kp-admin-hint">مسیر داخلی با / یا آدرس کامل با https://</span>
                </label>
                <label className="kp-admin-field">
                  <span className="kp-admin-label">متن دکمه دوم</span>
                  <input
                    className={box}
                    dir="auto"
                    value={form.secondary_cta_text}
                    onChange={(e) => setField("secondary_cta_text", e.target.value)}
                  />
                </label>
                <label className="kp-admin-field">
                  <span className="kp-admin-label">لینک دکمه دوم</span>
                  <input
                    className={box}
                    dir="ltr"
                    value={form.secondary_cta_link}
                    onChange={(e) => setField("secondary_cta_link", e.target.value)}
                    placeholder="/shop?section=bestsellers"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-5 pt-1">
                <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                  <input
                    type="checkbox"
                    className="accent-[#4DA3FF]"
                    checked={form.show_cta}
                    onChange={(e) => setField("show_cta", e.target.checked)}
                  />
                  نمایش دکمه اصلی
                </label>
                <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                  <input
                    type="checkbox"
                    className="accent-[#4DA3FF]"
                    checked={form.show_secondary_cta}
                    onChange={(e) => setField("show_secondary_cta", e.target.checked)}
                  />
                  نمایش دکمه دوم
                </label>
                <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                  <input
                    type="checkbox"
                    className="accent-[#4DA3FF]"
                    checked={form.show_product_count}
                    onChange={(e) => setField("show_product_count", e.target.checked)}
                  />
                  نمایش تعداد محصولات
                </label>
              </div>
            </section>

            {/* تصویر بنر */}
            <section className="kp-admin-card space-y-4">
              <h2 className="kp-admin-section-title !mb-0">تصویر بنر</h2>
              <div className="kp-admin-grid kp-admin-grid-2">
                <div className="rounded-xl border border-[rgba(200,210,225,0.18)] p-3 space-y-3">
                  <span className="kp-admin-label">تصویر پس‌زمینه بنر</span>
                  <div className="h-40 rounded-lg overflow-hidden border border-[#3C4A60] bg-[#1D2430]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={bannerImageSrc}
                      alt="پیش‌نمایش تصویر بنر"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="kp-admin-file-btn">
                      <Upload size={14} />
                      {showImage ? "جایگزینی تصویر" : "آپلود تصویر"}
                      <input
                        ref={imageInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => onPickImage(e.target.files?.[0] || null)}
                      />
                    </label>
                    {showImage && (
                      <button
                        type="button"
                        className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                        onClick={() => {
                          setImageFile(null);
                          setRemoveImage(true);
                          setImagePreview("");
                          if (imageInputRef.current) imageInputRef.current.value = "";
                        }}
                      >
                        <Trash2 size={14} />
                        حذف تصویر
                      </button>
                    )}
                    {!showImage && <span className="kp-admin-badge is-muted">تصویر پیش‌فرض سایت</span>}
                  </div>
                  <p className="kp-admin-hint">
                    فرمت‌های مجاز: JPEG، PNG، WebP یا GIF — حداکثر ۵ مگابایت. تصویر با برش خودکار
                    (بدون کشیدگی) در کادر بنر قرار می‌گیرد. با حذف تصویر، تصویر پیش‌فرض کالکشن
                    بسکتبال نمایش داده می‌شود. تغییر تصویر پس از ذخیره اعمال می‌شود.
                  </p>
                </div>
                <div className="rounded-xl border border-[rgba(200,210,225,0.18)] p-3 space-y-2 text-[11.5px] leading-7 text-[#C8D2E1]">
                  <p className="font-semibold text-white">راهنمای تصویر بنر</p>
                  <ul className="list-disc pr-4 space-y-1">
                    <li>ابعاد پیشنهادی: افقی ۳:۲ (مثلاً ۱۲۰۰×۸۰۰ پیکسل) یا بزرگ‌تر.</li>
                    <li>رنگ غالب تصویر را با رنگ پس‌زمینه بنر هماهنگ انتخاب کنید.</li>
                    <li>تصویر موبایل و دسکتاپ یکی است و به‌صورت واکنش‌گرا برش می‌خورد.</li>
                    <li>در دسکتاپ تصویر در یک ستون کنار متن و در موبایل بالای متن نمایش داده می‌شود.</li>
                  </ul>
                </div>
              </div>
            </section>

            {/* لوگو */}
            <section className="kp-admin-card space-y-4">
              <h2 className="kp-admin-section-title !mb-0">لوگوی بنر</h2>
              <div className="kp-admin-grid kp-admin-grid-2">
                <div className="rounded-xl border border-[rgba(200,210,225,0.18)] p-3 space-y-3">
                  <span className="kp-admin-label">لوگو</span>
                  <div
                    className="h-28 rounded-lg overflow-hidden border border-[#3C4A60] flex items-center justify-center"
                    style={{ background: "#1D2430" }}
                  >
                    {showLogo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={logoPreview}
                        alt="پیش‌نمایش لوگو"
                        style={{
                          height: `${Math.min(Number(parseIntegerInput(form.logo_height) || 56), 96)}px`,
                          width: "auto",
                          maxWidth: "100%",
                          objectFit: "contain",
                        }}
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-[11px] text-[#C8D2E1]">
                        <ImageIcon size={20} />
                        {removeLogo ? "لوگو حذف خواهد شد" : "لوگویی انتخاب نشده"}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="kp-admin-file-btn">
                      <Upload size={14} />
                      {showLogo ? "جایگزینی لوگو" : "آپلود لوگو"}
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".svg,image/svg+xml,image/png,image/webp"
                        onChange={(e) => onPickLogo(e.target.files?.[0] || null)}
                      />
                    </label>
                    {(showLogo || logoFile) && (
                      <button
                        type="button"
                        className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                        onClick={() => {
                          setLogoFile(null);
                          setRemoveLogo(true);
                          setLogoPreview("");
                          if (fileInputRef.current) fileInputRef.current.value = "";
                        }}
                      >
                        <Trash2 size={14} />
                        حذف لوگو
                      </button>
                    )}
                  </div>
                  <p className="kp-admin-hint">
                    فرمت‌های مجاز: SVG، PNG و WebP — حداکثر ۲ مگابایت. نسبت ابعاد لوگو به صورت
                    خودکار حفظ می‌شود و کشیده نمی‌شود. حذف یا جایگزینی لوگو پس از ذخیره اعمال
                    می‌شود.
                  </p>
                </div>
                <div className="space-y-4">
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">موقعیت لوگو</span>
                    <select
                      className={box}
                      value={form.logo_position}
                      onChange={(e) =>
                        setField("logo_position", e.target.value as BasketballBannerLogoPosition)
                      }
                    >
                      {LOGO_POSITIONS.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">اندازه لوگو (ارتفاع به پیکسل)</span>
                    <NumberInput
                      min={24}
                      max={240}
                      value={form.logo_height}
                      onValueChange={(value) => setField("logo_height", value)}
                    />
                    <span className="kp-admin-hint">بین ۲۴ تا ۲۴۰ پیکسل؛ عرض خودکار تنظیم می‌شود.</span>
                  </label>
                </div>
              </div>
            </section>

            {/* ظاهر */}
            <section className="kp-admin-card space-y-4">
              <h2 className="kp-admin-section-title !mb-0">ظاهر بنر</h2>
              <div className="kp-admin-grid kp-admin-grid-3">
                <ColorField
                  label="رنگ پس‌زمینه"
                  value={form.background_color}
                  onChange={(value) => setField("background_color", value)}
                  allowEmpty
                  hint="خالی = پس‌زمینه گرادیان پیش‌فرض سایت"
                />
                <ColorField
                  label="رنگ عنوان"
                  value={form.title_color}
                  onChange={(value) => setField("title_color", value)}
                />
                <ColorField
                  label="رنگ توضیحات"
                  value={form.text_color}
                  onChange={(value) => setField("text_color", value)}
                />
              </div>
              <div className="kp-admin-grid kp-admin-grid-3">
                <label className="kp-admin-field">
                  <span className="kp-admin-label">حداقل ارتفاع بنر (پیکسل)</span>
                  <NumberInput
                    min={240}
                    max={900}
                    value={form.min_height}
                    onValueChange={(value) => setField("min_height", value)}
                  />
                  <span className="kp-admin-hint">۲۴۰ تا ۹۰۰ پیکسل (در دسکتاپ؛ موبایل واکنش‌گرا است).</span>
                </label>
                <label className="kp-admin-field">
                  <span className="kp-admin-label">گردی گوشه‌ها (پیکسل)</span>
                  <NumberInput
                    min={0}
                    max={60}
                    value={form.border_radius}
                    onValueChange={(value) => setField("border_radius", value)}
                  />
                  <span className="kp-admin-hint">۰ تا ۶۰ پیکسل.</span>
                </label>
                <label className="kp-admin-field">
                  <span className="kp-admin-label">موقعیت تصویر بنر</span>
                  <select
                    className={box}
                    value={form.media_position}
                    onChange={(e) =>
                      setField("media_position", e.target.value as BasketballBannerMediaPosition)
                    }
                  >
                    {MEDIA_POSITIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="kp-admin-field">
                  <span className="kp-admin-label">چینش متن</span>
                  <select
                    className={box}
                    value={form.content_align}
                    onChange={(e) => setField("content_align", e.target.value as BasketballBannerAlign)}
                  >
                    {ALIGN_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="kp-admin-toggle">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setField("is_active", e.target.checked)}
                />
                <span>
                  <b>بنر در صفحه اصلی نمایش داده شود</b>
                  <small>با غیرفعال کردن، بنر از صفحه اصلی مخفی می‌شود و محصولات بسکتبال ثابت می‌مانند.</small>
                </span>
              </label>
            </section>

            <div className="kp-admin-form-buttons">
              <button
                type="button"
                disabled={busy || !dirty}
                onClick={save}
                className="kp-admin-btn kp-admin-btn-primary"
              >
                <Save size={15} />
                {busy ? "در حال ذخیره..." : "ذخیره تغییرات"}
              </button>
              <button
                type="button"
                disabled={busy || !dirty}
                onClick={resetForm}
                className="kp-admin-btn kp-admin-btn-ghost"
              >
                <RotateCcw size={15} />
                لغو تغییرات
              </button>
              {dirty && <span className="kp-admin-hint">تغییرات ذخیره‌نشده دارید.</span>}
            </div>
          </div>

          {/* پیش‌نمایش زنده */}
          <aside className="kp-admin-card space-y-3 xl:sticky xl:top-24">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="kp-admin-section-title !mb-0">
                <Eye size={16} className="text-[#4DA3FF]" />
                پیش‌نمایش زنده بنر
              </h2>
              <div className="kp-admin-segmented !mb-0">
                <button
                  type="button"
                  onClick={() => setPreviewMode("desktop")}
                  className={previewMode === "desktop" ? "is-active" : ""}
                >
                  دسکتاپ
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("mobile")}
                  className={previewMode === "mobile" ? "is-active" : ""}
                >
                  موبایل
                </button>
              </div>
            </div>

            {!form.is_active && (
              <div className="kp-admin-alert kp-admin-alert-info !mb-0">
                <span>بنر غیرفعال است و در سایت نمایش داده نمی‌شود.</span>
              </div>
            )}

            <div
              className="rounded-2xl overflow-hidden border border-[#3C4A60]"
              style={{
                background:
                  form.background_color ||
                  "linear-gradient(135deg, #242D3A 0%, #2B3544 48%, #1D2430 100%)",
                borderRadius: `${Math.min(Number(parseIntegerInput(form.border_radius) || 22), 22)}px`,
              }}
            >
              <div
                className={
                  previewMode === "desktop"
                    ? "grid grid-cols-[1.15fr_0.85fr]"
                    : "grid grid-cols-1"
                }
                style={{ minHeight: previewMode === "desktop" ? "260px" : undefined }}
              >
                <div
                  className="relative overflow-hidden"
                  style={{
                    order: previewMode === "desktop" && form.media_position === "end" ? 2 : 0,
                    minHeight: previewMode === "desktop" ? "260px" : undefined,
                    aspectRatio: previewMode === "mobile" ? "16 / 10" : undefined,
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={bannerImageSrc}
                    alt="تصویر بنر بسکتبال"
                    className="w-full h-full object-cover"
                  />
                  {showLogo && form.logo_position === "media" && (
                    <span
                      className="absolute top-3 right-3 inline-flex items-center justify-center px-3 py-2 rounded-xl max-w-[55%]"
                      style={{
                        background: "rgba(15,23,36,0.62)",
                        border: "1px solid rgba(77,163,255,0.28)",
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={logoPreview}
                        alt="لوگو"
                        style={{
                          height: `${Math.min(Number(parseIntegerInput(form.logo_height) || 56), 96)}px`,
                          width: "auto",
                          maxWidth: "100%",
                          objectFit: "contain",
                        }}
                      />
                    </span>
                  )}
                </div>
                <div
                  className={`p-5 flex flex-col gap-3 ${
                    form.content_align === "center"
                      ? "items-center text-center"
                      : "items-start text-right"
                  }`}
                  style={{
                    order: previewMode === "desktop" && form.media_position === "end" ? 1 : 0,
                  }}
                >
                  {showLogo && form.logo_position === "top" && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoPreview}
                      alt="لوگو"
                      style={{
                        height: `${Math.min(Number(parseIntegerInput(form.logo_height) || 56), 96)}px`,
                        width: "auto",
                        maxWidth: "100%",
                        objectFit: "contain",
                      }}
                    />
                  )}
                  {form.show_eyebrow && form.eyebrow && (
                    <span className="text-[9px] tracking-[0.18em] text-[#C2CEE0]">
                      {form.eyebrow}
                    </span>
                  )}
                  {form.show_title && form.title && (
                    <strong
                      className="text-lg leading-snug font-black"
                      style={{ color: form.title_color || "#FFFFFF" }}
                    >
                      {renderTitleParts(form.title)}
                    </strong>
                  )}
                  {form.show_description && form.description && (
                    <span
                      className="text-[10px] leading-5"
                      style={{ color: form.text_color || "#C2CEE0" }}
                    >
                      {form.description}
                    </span>
                  )}
                  {form.show_tags && previewTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {previewTags.map((tag, index) => (
                        <span
                          key={`preview-tag-${index}`}
                          className="px-2 py-1 rounded-full text-[9px] font-semibold"
                          style={{
                            border: "1px solid rgba(77,163,255,0.3)",
                            background: "rgba(77,163,255,0.09)",
                            color: "#CFE4FF",
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  {(form.show_cta || form.show_secondary_cta) && (
                    <div className="flex flex-wrap gap-2">
                      {form.show_cta && (
                        <span className="inline-flex items-center px-3 py-1.5 bg-[#4DA3FF] text-[#0F1724] text-[10px] font-bold rounded">
                          {form.cta_text || "کالکشن بسکتبال"}
                        </span>
                      )}
                      {form.show_secondary_cta && (
                        <span className="inline-flex items-center px-3 py-1.5 border border-[rgba(200,210,225,0.35)] text-[#E7ECF4] text-[10px] font-semibold rounded">
                          {form.secondary_cta_text || "پرفروش‌ترین‌ها"}
                        </span>
                      )}
                    </div>
                  )}
                  {showLogo && form.logo_position === "bottom" && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={logoPreview}
                      alt="لوگو"
                      style={{
                        height: `${Math.min(Number(parseIntegerInput(form.logo_height) || 56), 96)}px`,
                        width: "auto",
                        maxWidth: "100%",
                        objectFit: "contain",
                      }}
                    />
                  )}
                  {form.show_product_count && (
                    <span className="text-[10px] text-[#B3BFD1]">۸ محصول بسکتبال آماده خرید</span>
                  )}
                </div>
              </div>
            </div>
            <p className="kp-admin-hint">
              پیش‌نمایش تقریبی از ظاهر بنر در سایت است؛ تغییرات پس از ذخیره بلافاصله در صفحه اصلی
              اعمال می‌شود.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

function ColorField({
  label,
  value,
  onChange,
  allowEmpty = false,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  allowEmpty?: boolean;
  hint?: string;
}) {
  const safeColor = /^#[0-9A-Fa-f]{6}$/.test(value) ? value : "#1D2430";
  return (
    <div className="kp-admin-field">
      <span className="kp-admin-label">{label}</span>
      <div className="flex items-center gap-2">
        <input
          type="color"
          className="h-9 w-10 rounded-lg border border-[rgba(200,210,225,0.18)] bg-transparent p-0.5"
          value={safeColor}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          aria-label={`${label} — انتخاب رنگ`}
        />
        <input
          className={box}
          dir="ltr"
          value={value}
          placeholder={allowEmpty ? "پیش‌فرض سایت" : "#FFFFFF"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          maxLength={7}
        />
        {allowEmpty && value && (
          <button
            type="button"
            className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm"
            onClick={() => onChange("")}
          >
            پیش‌فرض
          </button>
        )}
      </div>
      <div className="kp-admin-swatches">
        {(allowEmpty ? BACKGROUND_PRESETS : COLOR_PRESETS).map((color) => (
          <button
            key={`preset-${label}-${color || "default"}`}
            type="button"
            title={color || "پیش‌فرض سایت"}
            aria-label={color || "پیش‌فرض سایت"}
            onClick={() => onChange(color)}
            className="kp-admin-swatch"
            style={{
              background: color || "linear-gradient(135deg, #242D3A, #1D2430)",
              outline: value === color ? "2px solid #4DA3FF" : undefined,
            }}
          />
        ))}
      </div>
      {hint && <span className="kp-admin-hint">{hint}</span>}
    </div>
  );
}
