"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { parseApiError } from "@/lib/api-errors";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Image as ImageIcon,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  createAdminBanner,
  deleteAdminBanner,
  fetchAdminBanners,
  patchAdminBanner,
  updateAdminBanner,
  type AdminBanner,
  type AdminBannerPlacement,
} from "@/lib/api/admin";

const PLACEMENTS: Array<{
  value: AdminBannerPlacement;
  label: string;
  hint: string;
}> = [
  {
    value: "HERO",
    label: "بنر اصلی (HERO)",
    hint: "تمام‌عرض بالای صفحه اصلی؛ اسلایدهای فعال این جایگاه به‌ترتیب اولویت در یک اسلایدر مستقل نمایش داده می‌شوند.",
  },
  {
    value: "PROMO_LEFT",
    label: "بنر تبلیغاتی چپ (PROMO_LEFT)",
    hint: "سمت چپ کنار بنر راست در دسکتاپ؛ در موبایل تمام‌عرض و زیر هم. اسلایدر این جایگاه کاملاً مستقل است.",
  },
  {
    value: "PROMO_RIGHT",
    label: "بنر تبلیغاتی راست (PROMO_RIGHT)",
    hint: "سمت راست کنار بنر چپ در دسکتاپ؛ اسلایدر این جایگاه کاملاً مستقل از جایگاه چپ است.",
  },
  {
    value: "EDITORIAL",
    label: "بنر تحریریه (EDITORIAL)",
    hint: "بنر تحریریه با تصویر واقعی در میان بخش‌های محصولات صفحه اصلی؛ تصویر و متن اسلایدها هم‌زمان عوض می‌شوند.",
  },
];

const PLACEMENT_LABELS: Record<string, string> = Object.fromEntries(
  PLACEMENTS.map((item) => [item.value, item.label])
);

const DEFAULT_INTERVAL_MS = 5000;

const box =
  "w-full p-2.5 rounded-lg bg-[#090D18] border border-[#263B61] text-sm text-[#FFFFFF] placeholder:text-[#A7B1C5] focus:border-[#4DA3FF] focus:outline-none";

function toLocalInput(value: string): string {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatError(error: unknown): string {
  const apiError = parseApiError(error);
  const data = apiError.response?.data;
  const record =
    typeof data === "object" && data !== null
      ? (data as Record<string, unknown>)
      : null;
  const raw =
    (record ? (record.error ?? record.detail ?? record) : data) ?? data;
  if (raw == null) return apiError.message || "خطایی رخ داد.";
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw.join(" ");
  if (typeof raw === "object") {
    const parts = Object.entries(raw).flatMap(([key, value]) =>
      Array.isArray(value) ? value.map((v) => `${key}: ${v}`) : [`${key}: ${value}`]
    );
    return parts.join(" | ") || JSON.stringify(raw);
  }
  return String(raw);
}

function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  try {
    return date.toLocaleString("fa-IR", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return value;
  }
}

function getScheduleStatus(banner: {
  is_active: boolean;
  start_date: string;
  end_date: string;
}) {
  if (!banner.is_active) return { label: "غیرفعال", tone: "text-[#FFFFFF]/50 bg-[#FFFFFF]/10" };
  const now = Date.now();
  const start = new Date(banner.start_date).getTime();
  const end = new Date(banner.end_date).getTime();
  if (!Number.isNaN(end) && end < now) {
    return { label: "منقضی شده", tone: "text-red-200 bg-[#263B61]/40" };
  }
  if (!Number.isNaN(start) && start > now) {
    return { label: "زمان‌بندی‌شده", tone: "text-[#090D18] bg-[#4DA3FF]" };
  }
  return { label: "در حال نمایش", tone: "text-emerald-200 bg-emerald-900/50" };
}

function slideSortOrder(banner: Pick<AdminBanner, "priority" | "sort_order">): number {
  return Number(banner.priority ?? banner.sort_order ?? 0) || 0;
}

function sortSlides(list: AdminBanner[]): AdminBanner[] {
  return [...list].sort(
    (a, b) => slideSortOrder(a) - slideSortOrder(b) || a.id - b.id
  );
}

function normalizeInterval(value: unknown): number {
  const interval = Number(value);
  return Number.isFinite(interval) && interval >= 1000 ? interval : DEFAULT_INTERVAL_MS;
}

type BannerFormState = {
  id?: number;
  title: string;
  display_title: string;
  description: string;
  button_text: string;
  link_url: string;
  placement: AdminBannerPlacement;
  start_date: string;
  end_date: string;
  priority: number;
  slide_interval_ms: number;
  is_active: boolean;
  image_desktop_file: File | null;
  image_mobile_file: File | null;
  image_desktop_url: string;
  image_mobile_url: string;
};

function newForm(
  placement: AdminBannerPlacement = "HERO",
  priority = 0,
  interval = DEFAULT_INTERVAL_MS
): BannerFormState {
  const now = new Date();
  const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    title: "",
    display_title: "",
    description: "",
    button_text: "",
    link_url: "",
    placement,
    start_date: toLocalInput(now.toISOString()),
    end_date: toLocalInput(end.toISOString()),
    priority,
    slide_interval_ms: normalizeInterval(interval),
    is_active: true,
    image_desktop_file: null,
    image_mobile_file: null,
    image_desktop_url: "",
    image_mobile_url: "",
  };
}

function PreviewImage({
  file,
  url,
  alt,
  className = "",
}: {
  file: File | null;
  url?: string | null;
  alt: string;
  className?: string;
}) {
  const [src, setSrc] = useState(url || "");

  useEffect(() => {
    if (!file) {
      setSrc(url || "");
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setSrc(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file, url]);

  if (!src) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#A7B1C5] text-xs bg-[#090D18]">
        <ImageIcon size={22} />
        تصویر انتخاب نشده
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      width={640}
      height={360}
      unoptimized
      className={className}
    />
  );
}

type PreviewSlide = {
  key: string;
  id: number;
  title: string;
  description: string;
  button_text: string;
  link_url: string;
  desktopFile: File | null;
  mobileFile: File | null;
  desktopUrl: string;
  mobileUrl: string;
  priority: number;
  isDraft: boolean;
  active: boolean;
};

export default function AdminBannersPage() {
  const [rows, setRows] = useState<AdminBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<BannerFormState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");
  const [previewIndex, setPreviewIndex] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminBanners();
      setRows(data);
    } catch (e) {
      setError(formatError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const placementGroups = useMemo(
    () =>
      PLACEMENTS.map((placement) => ({
        ...placement,
        slides: sortSlides(rows.filter((row) => row.placement === placement.value)),
      })),
    [rows]
  );

  const openCreate = (placement: AdminBannerPlacement = "HERO") => {
    setError("");
    setSuccess("");
    const existing = sortSlides(
      rows.filter((row) => row.placement === placement)
    );
    const nextPriority = existing.length
      ? Math.max(...existing.map((row) => slideSortOrder(row))) + 1
      : 0;
    const interval = existing.length
      ? normalizeInterval(existing[0].slide_interval_ms)
      : DEFAULT_INTERVAL_MS;
    const activeSiblings = existing.filter((row) => row.is_active);
    setForm(newForm(placement, nextPriority, interval));
    // پیش‌نمایش را روی اسلاید در حال ایجاد قرار می‌دهیم.
    setPreviewIndex(activeSiblings.length);
  };

  const openEdit = (banner: AdminBanner) => {
    setError("");
    setSuccess("");
    setForm({
      id: banner.id,
      title: banner.title || "",
      display_title: banner.display_title || "",
      description: banner.description || "",
      button_text: banner.button_text || "",
      link_url: banner.link_url || "",
      placement: (banner.placement || "HERO") as AdminBannerPlacement,
      start_date: toLocalInput(banner.start_date),
      end_date: toLocalInput(banner.end_date),
      priority: slideSortOrder(banner),
      slide_interval_ms: normalizeInterval(banner.slide_interval_ms),
      is_active: !!banner.is_active,
      image_desktop_file: null,
      image_mobile_file: null,
      image_desktop_url: banner.image_desktop || "",
      image_mobile_url: banner.image_mobile || "",
    });
    const currentOrder = slideSortOrder(banner);
    const siblingsBefore = rows.filter(
      (row) =>
        row.placement === banner.placement &&
        row.id !== banner.id &&
        row.is_active &&
        (slideSortOrder(row) < currentOrder ||
          (slideSortOrder(row) === currentOrder && row.id < banner.id))
    );
    // پیش‌نمایش را روی همان اسلایدی که در حال ویرایش است قرار می‌دهیم.
    setPreviewIndex(siblingsBefore.length);
  };

  const closeForm = () => {
    setForm(null);
    setError("");
  };

  const setField = <K extends keyof BannerFormState>(
    key: K,
    value: BannerFormState[K]
  ) => {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const remove = async (id: number) => {
    if (!confirm("این اسلاید حذف شود؟")) return;
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await deleteAdminBanner(id);
      setSuccess("اسلاید حذف شد.");
      await load();
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = async (banner: AdminBanner) => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await patchAdminBanner(banner.id, { is_active: !banner.is_active });
      setSuccess(
        !banner.is_active
          ? "اسلاید فعال شد و در چرخش جایگاه قرار گرفت."
          : "اسلاید غیرفعال شد."
      );
      await load();
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  };

  const moveSlide = async (
    placement: AdminBannerPlacement,
    banner: AdminBanner,
    direction: -1 | 1
  ) => {
    const list = sortSlides(rows.filter((row) => row.placement === placement));
    const currentIndex = list.findIndex((row) => row.id === banner.id);
    const targetIndex = currentIndex + direction;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= list.length) return;
    const reordered = [...list];
    [reordered[currentIndex], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[currentIndex],
    ];
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      await Promise.all(
        reordered.map((row, index) =>
          slideSortOrder(row) === index
            ? Promise.resolve()
            : patchAdminBanner(row.id, { priority: index })
        )
      );
      setSuccess("ترتیب اسلایدهای این جایگاه ذخیره شد.");
      await load();
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!form) return;
    setError("");
    setSuccess("");
    if (!form.title.trim()) {
      setError("عنوان داخلی اسلاید الزامی است.");
      return;
    }
    if (!form.id && !form.image_desktop_file) {
      setError("تصویر دسکتاپ اسلاید الزامی است.");
      return;
    }
    const start = new Date(form.start_date);
    const end = new Date(form.end_date);
    if (!form.start_date || !form.end_date || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      setError("تاریخ شروع و پایان نمایش الزامی است.");
      return;
    }
    if (end <= start) {
      setError("تاریخ پایان باید بعد از تاریخ شروع باشد.");
      return;
    }
    const link = form.link_url.trim();
    if (link && !(link.startsWith("/") || link.startsWith("http://") || link.startsWith("https://"))) {
      setError("لینک دکمه باید با / یا http(s):// شروع شود.");
      return;
    }
    const interval = Math.floor(Number(form.slide_interval_ms));
    if (!Number.isFinite(interval) || interval < 1000 || interval > 60000) {
      setError("فاصله چرخش اسلایدها باید بین ۱۰۰۰ تا ۶۰۰۰۰ میلی‌ثانیه باشد.");
      return;
    }
    setBusy(true);
    try {
      const payload = {
        title: form.title.trim(),
        display_title: form.display_title.trim(),
        description: form.description.trim(),
        button_text: form.button_text.trim(),
        link_url: link,
        placement: form.placement,
        start_date: start.toISOString(),
        end_date: end.toISOString(),
        priority: Math.max(0, Math.floor(Number(form.priority) || 0)),
        slide_interval_ms: interval,
        is_active: form.is_active,
        image_desktop: form.image_desktop_file,
        image_mobile: form.image_mobile_file,
      };
      if (form.id) {
        await updateAdminBanner(form.id, payload);
        setSuccess("اسلاید با موفقیت به‌روزرسانی شد.");
      } else {
        await createAdminBanner(payload);
        setSuccess("اسلاید با موفقیت ایجاد شد.");
      }
      setForm(null);
      await load();
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  };

  const placementHint = useMemo(
    () => PLACEMENTS.find((item) => item.value === form?.placement)?.hint || "",
    [form?.placement]
  );

  const previewSlides = useMemo<PreviewSlide[]>(() => {
    if (!form) return [];
    const formPriority = Math.max(0, Math.floor(Number(form.priority) || 0));
    const siblings = sortSlides(
      rows.filter(
        (row) =>
          row.placement === form.placement &&
          row.id !== form.id &&
          row.is_active
      )
    ).map<PreviewSlide>((row) => ({
      key: `saved-${row.id}`,
      id: row.id,
      title: (row.display_title || "").trim() || row.title || "عنوان بنر",
      description: row.description || "",
      button_text: row.button_text || "",
      link_url: row.link_url || "",
      desktopFile: null,
      mobileFile: null,
      desktopUrl: row.image_desktop || "",
      mobileUrl: row.image_mobile || row.image_desktop || "",
      priority: slideSortOrder(row),
      isDraft: false,
      active: row.is_active,
    }));
    const draft: PreviewSlide = {
      key: form.id ? `form-${form.id}` : "form-new",
      id: form.id ?? Number.MAX_SAFE_INTEGER,
      title: form.display_title.trim() || form.title.trim() || "عنوان بنر",
      description: form.description.trim(),
      button_text: form.button_text.trim(),
      link_url: form.link_url.trim(),
      desktopFile: form.image_desktop_file,
      mobileFile: form.image_mobile_file,
      desktopUrl: form.image_desktop_url || "",
      mobileUrl: form.image_mobile_url || form.image_desktop_url || "",
      priority: formPriority,
      isDraft: true,
      active: form.is_active,
    };
    return [...siblings, draft].sort(
      (a, b) => a.priority - b.priority || a.id - b.id
    );
  }, [form, rows]);

  useEffect(() => {
    setPreviewIndex((current) =>
      previewSlides.length ? Math.min(current, previewSlides.length - 1) : 0
    );
  }, [previewSlides.length, form?.id, form?.placement]);

  const activePreview = previewSlides[previewIndex] || previewSlides[0] || null;
  const previewTitle = activePreview?.title || "عنوان بنر";
  const previewDescription = activePreview?.description || "";
  const previewButton = activePreview?.button_text || "مشاهده";
  const previewLink = activePreview?.link_url || "";
  const previewDesktopUrl = activePreview?.desktopUrl || "";
  const previewMobileUrl =
    activePreview?.mobileUrl || activePreview?.desktopUrl || "";
  const previewSchedule = form
    ? getScheduleStatus({
        is_active: form.is_active,
        start_date: form.start_date ? new Date(form.start_date).toISOString() : "",
        end_date: form.end_date ? new Date(form.end_date).toISOString() : "",
      })
    : null;
  const isHero = form?.placement === "HERO";
  const isPromo =
    form?.placement === "PROMO_LEFT" || form?.placement === "PROMO_RIGHT";
  const isEditorial = form?.placement === "EDITORIAL";

  const previewPrev = () =>
    setPreviewIndex((current) =>
      previewSlides.length
        ? (current - 1 + previewSlides.length) % previewSlides.length
        : 0
    );
  const previewNext = () =>
    setPreviewIndex((current) =>
      previewSlides.length ? (current + 1) % previewSlides.length : 0
    );

  return (
    <div className="space-y-5 mb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">مدیریت بنرها و اسلایدهای صفحه اصلی</h1>
          <p className="text-sm text-[#A7B1C5] mt-1 leading-7">
            برای هر جایگاه بنر می‌توانید چند اسلاید اضافه کنید؛ اسلایدهای فعال و
            در بازه زمانی هر جایگاه به ترتیب اولویت و با فاصله زمانی تعیین‌شده
            (پیش‌فرض ۵ ثانیه) به‌صورت خودکار و مستقل از سایر جایگاه‌ها می‌چرخند.
            هر اسلاید تصویر دسکتاپ و موبایل، عنوان، توضیح، متن دکمه و لینک
            اختصاصی خود را دارد.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openCreate()}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#4DA3FF] text-[#090D18] font-bold rounded-lg text-sm"
        >
          <Plus size={18} /> اسلاید جدید
        </button>
      </div>

      {error && (
        <p className="p-3 rounded-lg bg-[#263B61]/30 border border-[#263B61]/40 text-sm flex items-start gap-2">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
      {success && (
        <p className="p-3 rounded-lg bg-emerald-900/40 border border-emerald-700/40 text-sm text-emerald-200 flex items-start gap-2">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <span>{success}</span>
        </p>
      )}

      {form && (
        <div className="grid xl:grid-cols-[1.35fr_1fr] gap-4 items-start">
          <div className="bg-[#101B35] rounded-xl p-4 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-bold">
                {form.id ? `ویرایش اسلاید #${form.id}` : "ایجاد اسلاید جدید"}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                className="p-1.5 rounded hover:bg-[#090D18] text-[#A7B1C5] hover:text-[#FFFFFF]"
                aria-label="بستن فرم"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <label className="text-xs space-y-1.5">
                <span className="block font-medium">عنوان داخلی (برای مدیریت) *</span>
                <input
                  className={box}
                  value={form.title}
                  onChange={(e) => setField("title", e.target.value)}
                  placeholder="مثلاً کمپین کالکشن پاییز"
                />
              </label>
              <label className="text-xs space-y-1.5">
                <span className="block font-medium">جایگاه نمایش *</span>
                <select
                  className={box}
                  value={form.placement}
                  onChange={(e) =>
                    setField("placement", e.target.value as AdminBannerPlacement)
                  }
                >
                  {PLACEMENTS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <span className="block text-[10px] text-[#A7B1C5] leading-5">
                  {placementHint}
                </span>
              </label>
              <label className="text-xs space-y-1.5">
                <span className="block font-medium">عنوان نمایشی</span>
                <input
                  className={box}
                  value={form.display_title}
                  onChange={(e) => setField("display_title", e.target.value)}
                  placeholder="اگر خالی باشد از عنوان داخلی استفاده می‌شود"
                />
              </label>
              <label className="text-xs space-y-1.5">
                <span className="block font-medium">متن دکمه</span>
                <input
                  className={box}
                  value={form.button_text}
                  onChange={(e) => setField("button_text", e.target.value)}
                  placeholder="مثلاً مشاهده کالکشن"
                />
              </label>
              <label className="text-xs space-y-1.5">
                <span className="block font-medium">لینک دکمه</span>
                <input
                  className={box}
                  dir="ltr"
                  value={form.link_url}
                  onChange={(e) => setField("link_url", e.target.value)}
                  placeholder="/shop یا https://..."
                />
              </label>
              <label className="text-xs space-y-1.5">
                <span className="block font-medium">ترتیب نمایش اسلاید (عدد کوچک‌تر = زودتر)</span>
                <input
                  className={box}
                  type="number"
                  min={0}
                  dir="ltr"
                  value={form.priority}
                  onChange={(e) =>
                    setField("priority", Math.max(0, Number(e.target.value) || 0))
                  }
                />
              </label>
              <label className="text-xs space-y-1.5 md:col-span-2">
                <span className="block font-medium">فاصله چرخش اسلایدهای این جایگاه (میلی‌ثانیه)</span>
                <input
                  className={box}
                  type="number"
                  min={1000}
                  max={60000}
                  step={500}
                  dir="ltr"
                  value={form.slide_interval_ms}
                  onChange={(e) =>
                    setField(
                      "slide_interval_ms",
                      Math.max(0, Number(e.target.value) || 0)
                    )
                  }
                />
                <span className="block text-[10px] text-[#A7B1C5] leading-5">
                  پیش‌فرض ۵۰۰۰ میلی‌ثانیه (۵ ثانیه)؛ با ذخیره برای همه اسلایدهای
                  همین جایگاه اعمال می‌شود.
                </span>
              </label>
              <label className="text-xs space-y-1.5 md:col-span-2">
                <span className="block font-medium">توضیح نمایشی</span>
                <textarea
                  className={box}
                  rows={3}
                  value={form.description}
                  onChange={(e) => setField("description", e.target.value)}
                  placeholder="توضیح کوتاه زیر عنوان اسلاید"
                />
              </label>
              <label className="text-xs space-y-1.5">
                <span className="block font-medium">تاریخ و ساعت شروع *</span>
                <input
                  className={box}
                  type="datetime-local"
                  dir="ltr"
                  value={form.start_date}
                  onChange={(e) => setField("start_date", e.target.value)}
                />
              </label>
              <label className="text-xs space-y-1.5">
                <span className="block font-medium">تاریخ و ساعت پایان *</span>
                <input
                  className={box}
                  type="datetime-local"
                  dir="ltr"
                  value={form.end_date}
                  onChange={(e) => setField("end_date", e.target.value)}
                />
              </label>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-[#263B61] p-3 space-y-2">
                <span className="block text-xs font-medium">
                  تصویر دسکتاپ {form.id ? "" : "*"}
                </span>
                <div className="h-32 rounded-lg overflow-hidden border border-[#1B2944] bg-[#090D18]">
                  <PreviewImage
                    file={form.image_desktop_file}
                    url={form.image_desktop_url}
                    alt="پیش‌نمایش تصویر دسکتاپ"
                    className="w-full h-full object-cover"
                  />
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="block w-full text-xs text-[#FFFFFF]/80 file:mr-3 file:px-3 file:py-1.5 file:rounded file:border-0 file:bg-[#4DA3FF] file:text-[#090D18] file:font-bold"
                  onChange={(e) =>
                    setField("image_desktop_file", e.target.files?.[0] || null)
                  }
                />
                <span className="block text-[10px] text-[#A7B1C5]">
                  JPEG، PNG، WEBP یا GIF — حداکثر ۵ مگابایت
                </span>
              </div>
              <div className="rounded-lg border border-[#263B61] p-3 space-y-2">
                <span className="block text-xs font-medium">تصویر موبایل (اختیاری)</span>
                <div className="h-32 rounded-lg overflow-hidden border border-[#1B2944] bg-[#090D18]">
                  <PreviewImage
                    file={form.image_mobile_file}
                    url={form.image_mobile_url}
                    alt="پیش‌نمایش تصویر موبایل"
                    className="w-full h-full object-contain"
                  />
                </div>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="block w-full text-xs text-[#FFFFFF]/80 file:mr-3 file:px-3 file:py-1.5 file:rounded file:border-0 file:bg-[#4DA3FF] file:text-[#090D18] file:font-bold"
                  onChange={(e) =>
                    setField("image_mobile_file", e.target.files?.[0] || null)
                  }
                />
                <span className="block text-[10px] text-[#A7B1C5]">
                  اگر انتخاب نشود، در موبایل همان تصویر دسکتاپ نمایش داده می‌شود.
                </span>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                className="accent-[#4DA3FF]"
                checked={form.is_active}
                onChange={(e) => setField("is_active", e.target.checked)}
              />
              فعال باشد (در صورت قرار گرفتن در بازه زمانی در اسلایدر جایگاه نمایش داده می‌شود)
            </label>
            <p className="text-[11px] text-[#4DA3FF] leading-6">
              اسلایدهای فعال یک جایگاه با هم اسلایدر همان جایگاه را می‌سازند؛
              ترتیب نمایش با عدد «ترتیب نمایش» و زمان چرخش با فاصله زمانی همین
              جایگاه کنترل می‌شود. اگر فقط یک اسلاید فعال باشد، بدون فلش و نشانگر
              نمایش داده می‌شود.
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={save}
                className="px-5 py-2.5 bg-[#4DA3FF] text-[#090D18] rounded-lg font-bold text-sm disabled:opacity-50"
              >
                {busy ? "در حال ذخیره..." : form.is_active ? "ذخیره و انتشار" : "ذخیره پیش‌نویس"}
              </button>
              <button
                type="button"
                onClick={closeForm}
                className="px-4 py-2.5 border border-[#263B61] rounded-lg text-sm hover:border-[#4DA3FF]"
              >
                انصراف
              </button>
            </div>
          </div>

          <div className="bg-[#101B35] rounded-xl p-4 space-y-3 xl:sticky xl:top-24">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold text-sm flex items-center gap-2">
                <Eye size={17} className="text-[#4DA3FF]" /> پیش‌نمایش اسلایدها قبل از انتشار
              </h2>
              <div className="flex rounded-lg overflow-hidden border border-[#263B61]">
                <button
                  type="button"
                  onClick={() => setPreviewMode("desktop")}
                  className={`px-3 py-1 text-[11px] ${
                    previewMode === "desktop"
                      ? "bg-[#4DA3FF] text-[#090D18] font-bold"
                      : "text-[#FFFFFF]/70"
                  }`}
                >
                  دسکتاپ
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("mobile")}
                  className={`px-3 py-1 text-[11px] ${
                    previewMode === "mobile"
                      ? "bg-[#4DA3FF] text-[#090D18] font-bold"
                      : "text-[#FFFFFF]/70"
                  }`}
                >
                  موبایل
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-[10px]">
              <span className="px-2 py-1 rounded bg-[#090D18] border border-[#263B61]">
                {PLACEMENT_LABELS[form.placement] || form.placement}
              </span>
              {previewSchedule && (
                <span className={`px-2 py-1 rounded ${previewSchedule.tone}`}>
                  {previewSchedule.label}
                </span>
              )}
              <span className="px-2 py-1 rounded bg-[#090D18] border border-[#263B61]">
                ترتیب: {Number(form.priority || 0).toLocaleString("fa-IR")}
              </span>
              <span className="px-2 py-1 rounded bg-[#090D18] border border-[#263B61]">
                {previewSlides.length.toLocaleString("fa-IR")} اسلاید در جایگاه
              </span>
            </div>

            {previewSlides.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {previewSlides.map((slide, index) => (
                    <button
                      key={slide.key}
                      type="button"
                      onClick={() => setPreviewIndex(index)}
                      className={`px-2 py-1 rounded text-[10px] border max-w-full truncate ${
                        index === previewIndex
                          ? "bg-[#4DA3FF] text-[#090D18] border-[#4DA3FF] font-bold"
                          : "bg-[#090D18] text-[#FFFFFF]/75 border-[#263B61]"
                      }`}
                    >
                      {index + 1}. {slide.title}
                      {slide.isDraft ? " (در حال ویرایش)" : ""}
                    </button>
                  ))}
                </div>
                {activePreview && (
                  <div className="flex items-center justify-between gap-2 text-[10px] text-[#A7B1C5]">
                    <button
                      type="button"
                      onClick={previewPrev}
                      disabled={previewSlides.length <= 1}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#263B61] disabled:opacity-40"
                    >
                      <ChevronRight size={13} /> قبلی
                    </button>
                    <span>
                      اسلاید {previewSlides.length > 1 ? (previewIndex + 1).toLocaleString("fa-IR") : "۱"} از{" "}
                      {previewSlides.length.toLocaleString("fa-IR")}
                      {activePreview.isDraft ? " — پیش‌نویس" : ""}
                    </span>
                    <button
                      type="button"
                      onClick={previewNext}
                      disabled={previewSlides.length <= 1}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#263B61] disabled:opacity-40"
                    >
                      بعدی <ChevronLeft size={13} />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-center">
              {previewMode === "desktop" ? (
                <div className="w-full">
                  {isHero && (
                    <div className="relative aspect-[16/7] rounded-lg overflow-hidden border border-[#263B61] bg-[#090D18]">
                      <PreviewImage
                        file={activePreview?.desktopFile || null}
                        url={previewDesktopUrl}
                        alt="پیش‌نمایش دسکتاپ هیرو"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-l from-black/75 via-black/35 to-transparent" />
                      <div className="absolute inset-y-0 right-0 w-3/4 p-4 flex flex-col justify-center items-start gap-2 text-right">
                        <span className="text-[9px] tracking-[0.18em] text-[#4DA3FF]">
                          KATONI PURE · MOVE BEYOND LIMITS
                        </span>
                        <strong className="text-lg leading-snug text-white line-clamp-2">
                          {previewTitle}
                        </strong>
                        {previewDescription && (
                          <span className="text-[10px] text-white/80 line-clamp-2 leading-5">
                            {previewDescription}
                          </span>
                        )}
                        {previewLink && (
                          <span className="mt-1 inline-flex items-center px-3 py-1.5 bg-[#4DA3FF] text-[#090D18] text-[10px] font-bold rounded">
                            {previewButton}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  {isPromo && (
                    <div className="relative aspect-[16/8] rounded-lg overflow-hidden border border-[#263B61] bg-[#090D18]">
                      <PreviewImage
                        file={activePreview?.desktopFile || null}
                        url={previewDesktopUrl}
                        alt="پیش‌نمایش دسکتاپ بنر تبلیغاتی"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-l from-black/80 via-black/30 to-transparent" />
                      <div className="absolute inset-0 p-4 flex flex-col justify-end items-start gap-1.5 text-right">
                        <strong className="text-base text-white line-clamp-1">
                          {previewTitle}
                        </strong>
                        {previewDescription && (
                          <span className="text-[10px] text-white/80 line-clamp-2">
                            {previewDescription}
                          </span>
                        )}
                        {previewLink && (
                          <span className="text-[10px] text-[#4DA3FF] font-bold">
                            {previewButton} ←
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  {isEditorial && (
                    <div className="grid grid-cols-2 aspect-[16/8] rounded-lg overflow-hidden border border-[#263B61] bg-[#090D18]">
                      <div className="relative">
                        <PreviewImage
                          file={activePreview?.desktopFile || null}
                          url={previewDesktopUrl}
                          alt="پیش‌نمایش دسکتاپ بنر تحریریه"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 flex flex-col justify-center items-start gap-2 text-right bg-[#090D18]">
                        <span className="text-[9px] tracking-[0.18em] text-[#4DA3FF]">
                          KATONI PURE EDITORIAL
                        </span>
                        <strong className="text-base text-white line-clamp-2">
                          {previewTitle}
                        </strong>
                        {previewDescription && (
                          <span className="text-[10px] text-white/75 line-clamp-3 leading-5">
                            {previewDescription}
                          </span>
                        )}
                        {previewLink && (
                          <span className="text-[10px] text-[#4DA3FF] font-bold">
                            {previewButton} ←
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-[190px]">
                  <div
                    className={`relative rounded-[22px] overflow-hidden border-4 border-[#090D18] bg-[#090D18] ${
                      isEditorial ? "aspect-[3/4]" : "aspect-[9/14]"
                    }`}
                  >
                    <PreviewImage
                      file={
                        activePreview?.mobileFile ||
                        activePreview?.desktopFile ||
                        null
                      }
                      url={previewMobileUrl}
                      alt="پیش‌نمایش موبایل بنر"
                      className="w-full h-full object-cover"
                    />
                    <div
                      className={`absolute inset-0 ${
                        isEditorial
                          ? "bg-gradient-to-t from-black/90 via-black/20 to-transparent"
                          : "bg-gradient-to-t from-black/85 via-black/25 to-transparent"
                      }`}
                    />
                    <div className="absolute inset-x-0 bottom-0 p-3 text-right space-y-1.5">
                      <span className="block text-[8px] tracking-[0.15em] text-[#4DA3FF]">
                        {isEditorial ? "KATONI PURE EDITORIAL" : "KATONI PURE SELECTION"}
                      </span>
                      <strong className="block text-white text-sm leading-6 line-clamp-2">
                        {previewTitle}
                      </strong>
                      {previewDescription && (
                        <span className="block text-white/80 text-[9px] leading-4 line-clamp-3">
                          {previewDescription}
                        </span>
                      )}
                      {previewLink && (
                        <span className="inline-flex mt-1 px-3 py-1.5 bg-[#4DA3FF] text-[#090D18] text-[9px] font-bold rounded">
                          {previewButton}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <p className="text-[10px] text-[#A7B1C5] leading-5">
              این پیش‌نمایش اسلایدهای فعال همان جایگاه را همراه با تغییرات فعلی
              فرم نشان می‌دهد؛ پس از ذخیره، اسلاید در صورت فعال بودن و قرار گرفتن
              در بازه زمانی روی صفحه اصلی نمایش داده می‌شود.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {loading && rows.length === 0 ? (
          <div className="bg-[#101B35] rounded-xl p-4 text-sm text-[#A7B1C5]">
            در حال دریافت اسلایدها...
          </div>
        ) : (
          placementGroups.map((group) => {
            const interval = group.slides.length
              ? normalizeInterval(group.slides[0].slide_interval_ms)
              : DEFAULT_INTERVAL_MS;
            return (
              <div
                key={group.value}
                className="bg-[#101B35] rounded-xl overflow-hidden border border-[#1B2944]"
              >
                <div className="p-4 border-b border-[#1B2944] flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-bold flex flex-wrap items-center gap-2">
                      {group.label}
                      <span className="text-[10px] font-normal px-2 py-0.5 rounded bg-[#090D18] border border-[#263B61] text-[#FFFFFF]/75">
                        {group.slides.length.toLocaleString("fa-IR")} اسلاید
                      </span>
                    </h2>
                    <p className="text-[11px] text-[#A7B1C5] mt-1 leading-6">
                      {group.hint}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] px-2 py-1 rounded bg-[#090D18] border border-[#263B61] text-[#FFFFFF]/70">
                      چرخش: {interval.toLocaleString("fa-IR")} میلی‌ثانیه
                    </span>
                    <button
                      type="button"
                      onClick={() => openCreate(group.value)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4DA3FF] text-[#090D18] font-bold text-xs"
                    >
                      <Plus size={15} /> افزودن اسلاید
                    </button>
                  </div>
                </div>

                {group.slides.length === 0 ? (
                  <p className="p-4 text-sm text-[#A7B1C5]">
                    هنوز اسلایدی برای این جایگاه ثبت نشده است.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-right min-w-[980px]">
                      <thead>
                        <tr className="text-xs text-[#A7B1C5] border-b border-[#1B2944]">
                          <th className="p-3">ترتیب</th>
                          <th className="p-3">تصاویر</th>
                          <th className="p-3">عنوان</th>
                          <th className="p-3">بازه نمایش</th>
                          <th className="p-3">وضعیت / فعال</th>
                          <th className="p-3">عملیات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.slides.map((banner, index) => {
                          const status = getScheduleStatus(banner);
                          return (
                            <tr
                              key={banner.id}
                              className="border-b border-[#2A2C25] align-top"
                            >
                              <td className="p-3 text-xs text-[#FFFFFF]/80 whitespace-nowrap">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busy || index === 0}
                                    onClick={() =>
                                      moveSlide(group.value, banner, -1)
                                    }
                                    className="p-1 rounded border border-[#263B61] disabled:opacity-30"
                                    aria-label="انتقال به بالا"
                                  >
                                    <ArrowUp size={13} />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={
                                      busy || index === group.slides.length - 1
                                    }
                                    onClick={() =>
                                      moveSlide(group.value, banner, 1)
                                    }
                                    className="p-1 rounded border border-[#263B61] disabled:opacity-30"
                                    aria-label="انتقال به پایین"
                                  >
                                    <ArrowDown size={13} />
                                  </button>
                                  <span className="mx-1">
                                    {(index + 1).toLocaleString("fa-IR")}
                                  </span>
                                </div>
                              </td>
                              <td className="p-3">
                                <div className="flex items-start gap-2">
                                  <div className="w-24 h-14 rounded-lg overflow-hidden border border-[#263B61] bg-[#090D18]">
                                    {banner.image_desktop ? (
                                      <Image
                                        src={banner.image_desktop}
                                        alt={banner.title}
                                        width={96}
                                        height={56}
                                        unoptimized
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <div className="w-full h-full grid place-items-center text-[#A7B1C5]">
                                        <ImageIcon size={16} />
                                      </div>
                                    )}
                                  </div>
                                  <div className="w-9 h-14 rounded-md overflow-hidden border border-[#263B61] bg-[#090D18]">
                                    {banner.image_mobile ? (
                                      <Image
                                        src={banner.image_mobile}
                                        alt={`${banner.title} — موبایل`}
                                        width={36}
                                        height={56}
                                        unoptimized
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <div className="w-full h-full grid place-items-center text-[#A7B1C5]">
                                        <ImageIcon size={12} />
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="p-3">
                                <div className="font-medium">{banner.title}</div>
                                {banner.display_title && (
                                  <div className="text-[11px] text-[#A7B1C5] mt-0.5">
                                    نمایشی: {banner.display_title}
                                  </div>
                                )}
                                {banner.link_url && (
                                  <div
                                    dir="ltr"
                                    className="text-[10px] text-[#4DA3FF] mt-1 text-left truncate max-w-[220px]"
                                  >
                                    {banner.link_url}
                                  </div>
                                )}
                              </td>
                              <td className="p-3 text-[11px] leading-6 text-[#FFFFFF]/80">
                                <div>از: {formatDate(banner.start_date)}</div>
                                <div>تا: {formatDate(banner.end_date)}</div>
                              </td>
                              <td className="p-3">
                                <div className="space-y-2">
                                  <span
                                    className={`inline-block px-2 py-1 rounded text-[10px] ${status.tone}`}
                                  >
                                    {status.label}
                                  </span>
                                  <div>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => toggleActive(banner)}
                                      className={`px-2 py-1 rounded text-[10px] border disabled:opacity-50 ${
                                        banner.is_active
                                          ? "border-emerald-700/50 text-emerald-200 bg-emerald-900/30"
                                          : "border-[#263B61] text-[#FFFFFF]/65"
                                      }`}
                                    >
                                      {banner.is_active
                                        ? "فعال است — غیرفعال کن"
                                        : "غیرفعال است — فعال کن"}
                                    </button>
                                  </div>
                                </div>
                              </td>
                              <td className="p-3 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => openEdit(banner)}
                                  className="inline-flex items-center gap-1.5 p-1.5 text-[#4DA3FF] text-xs"
                                >
                                  <Pencil size={14} /> ویرایش
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => remove(banner.id)}
                                  className="inline-flex items-center gap-1.5 p-1.5 text-red-400 text-xs disabled:opacity-50"
                                >
                                  <Trash2 size={14} /> حذف
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
