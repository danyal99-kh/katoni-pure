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
  fetchAdminBrands,
  fetchAdminCategories,
  fetchAdminProductDetail,
  fetchAdminProducts,
  patchAdminBanner,
  updateAdminBanner,
  type AdminBanner,
  type AdminBannerPlacement,
} from "@/lib/api/admin";
import NumberInput, {
  parseIntegerInput,
  toInputValue,
} from "@/components/admin/NumberInput";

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

const DESTINATION_OPTIONS: { value: string; label: string; hint: string }[] = [
  { value: "shop", label: "صفحه فروشگاه / همه محصولات", hint: "کاربر به صفحه فروشگاه (/shop) هدایت می‌شود." },
  { value: "home", label: "صفحه اصلی", hint: "کاربر به صفحه اصلی سایت هدایت می‌شود." },
  { value: "categories", label: "فهرست دسته‌بندی‌ها", hint: "کاربر به صفحه همه دسته‌بندی‌ها هدایت می‌شود." },
  { value: "category", label: "دسته‌بندی مشخص", hint: "یکی از دسته‌بندی‌های موجود را انتخاب کنید." },
  { value: "product", label: "محصول مشخص", hint: "محصول موردنظر را جست‌وجو و انتخاب کنید." },
  { value: "brand", label: "محصولات برند مشخص", hint: "کاربر به محصولات برند انتخاب‌شده هدایت می‌شود." },
  { value: "page", label: "صفحه داخلی ثابت", hint: "یکی از صفحات داخلی سایت را انتخاب کنید." },
  { value: "custom", label: "لینک دلخواه / خارجی", hint: "برای لینک‌های خارجی یا مسیرهای سفارشی استفاده کنید." },
];

const STATIC_PAGES: { value: string; label: string }[] = [
  { value: "about", label: "درباره ما" },
  { value: "contact", label: "تماس با ما" },
  { value: "faq", label: "سوالات متداول" },
  { value: "shipping", label: "شرایط ارسال" },
  { value: "returns", label: "شرایط مرجوعی" },
  { value: "size-guide", label: "راهنمای انتخاب سایز" },
  { value: "terms", label: "قوانین و مقررات" },
  { value: "privacy", label: "حریم خصوصی" },
  { value: "order-track", label: "پیگیری سفارش" },
  { value: "wishlist", label: "علاقه‌مندی‌ها" },
  { value: "compare", label: "مقایسه محصولات" },
  { value: "cart", label: "سبد خرید" },
];

const box = "kp-admin-input";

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
  if (!banner.is_active) return { label: "غیرفعال", tone: "is-muted" };
  const now = Date.now();
  const start = new Date(banner.start_date).getTime();
  const end = new Date(banner.end_date).getTime();
  if (!Number.isNaN(end) && end < now) {
    return { label: "منقضی شده", tone: "is-danger" };
  }
  if (!Number.isNaN(start) && start > now) {
    return { label: "زمان‌بندی‌شده", tone: "is-info" };
  }
  return { label: "در حال نمایش", tone: "is-success" };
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
  destination_type: string;
  destination_page: string;
  destination_category: string;
  destination_product: string;
  destination_brand: string;
  placement: AdminBannerPlacement;
  start_date: string;
  end_date: string;
  priority: string;
  slide_interval_ms: string;
  is_active: boolean;
  image_desktop_file: File | null;
  image_mobile_file: File | null;
  image_desktop_url: string;
  image_mobile_url: string;
};

function newForm(placement: AdminBannerPlacement = "HERO"): BannerFormState {
  const now = new Date();
  const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return {
    title: "",
    display_title: "",
    description: "",
    button_text: "",
    link_url: "",
    destination_type: "shop",
    destination_page: "",
    destination_category: "",
    destination_product: "",
    destination_brand: "",
    placement,
    start_date: toLocalInput(now.toISOString()),
    end_date: toLocalInput(end.toISOString()),
    priority: "",
    slide_interval_ms: "",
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
      <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-[#C8D2E1] text-xs bg-[#1D2430]">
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
  const [categories, setCategories] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [brands, setBrands] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [productOptions, setProductOptions] = useState<{ id: number; name: string; slug: string }[]>([]);
  const [pinnedProduct, setPinnedProduct] = useState<{ id: number; name: string; slug: string } | null>(null);
  const [productQuery, setProductQuery] = useState("");
  const [productsLoading, setProductsLoading] = useState(false);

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

  useEffect(() => {
    fetchAdminCategories()
      .then((items) =>
        setCategories(
          (items || []).map((item) => ({
            id: item.id,
            name: item.name,
            slug: item.slug,
          }))
        )
      )
      .catch(() => undefined);
    fetchAdminBrands()
      .then((items) =>
        setBrands(
          (items || []).map((item) => ({
            id: item.id,
            name: item.name,
            slug: item.slug || "",
          }))
        )
      )
      .catch(() => undefined);
  }, []);

  const isProductDestination = form?.destination_type === "product";

  useEffect(() => {
    if (!isProductDestination) return;
    let alive = true;
    setProductsLoading(true);
    const timer = setTimeout(() => {
      fetchAdminProducts({
        search: productQuery.trim() || undefined,
        page_size: 50,
      })
        .then((res) => {
          if (!alive) return;
          setProductOptions(
            (res.results || []).map((product) => ({
              id: product.id,
              name: product.name,
              slug: product.slug,
            }))
          );
        })
        .catch(() => {
          if (alive) setProductOptions([]);
        })
        .finally(() => {
          if (alive) setProductsLoading(false);
        });
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [isProductDestination, productQuery]);

  const productChoices = useMemo(() => {
    const list = [...productOptions];
    const selected = form?.destination_product;
    if (selected) {
      const selectedId = Number(selected);
      if (selectedId && !list.some((item) => item.id === selectedId)) {
        if (pinnedProduct && pinnedProduct.id === selectedId) {
          list.unshift(pinnedProduct);
        } else {
          list.unshift({ id: selectedId, name: `محصول #${selectedId}`, slug: "" });
        }
      }
    }
    return list;
  }, [productOptions, form?.destination_product, pinnedProduct]);

  const destinationPreviewUrl = useMemo(() => {
    if (!form) return "";
    switch (form.destination_type) {
      case "home":
        return "/";
      case "shop":
        return "/shop";
      case "categories":
        return "/categories";
      case "category": {
        const category = categories.find((item) => String(item.id) === form.destination_category);
        return category?.slug
          ? `/categories/${encodeURIComponent(category.slug)}`
          : "";
      }
      case "product": {
        const product = productChoices.find(
          (item) => String(item.id) === form.destination_product
        );
        return product?.slug
          ? `/products/${encodeURIComponent(product.slug)}`
          : "";
      }
      case "brand": {
        const brand = brands.find((item) => String(item.id) === form.destination_brand);
        return brand?.slug ? `/shop?brand=${encodeURIComponent(brand.slug)}` : "";
      }
      case "page":
        return form.destination_page ? `/${form.destination_page}` : "";
      default:
        return form.link_url.trim();
    }
  }, [
    form,
    categories,
    brands,
    productChoices,
  ]);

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
    setProductQuery("");
    setPinnedProduct(null);
    const existing = sortSlides(
      rows.filter((row) => row.placement === placement)
    );
    const activeSiblings = existing.filter((row) => row.is_active);
    setForm(newForm(placement));
    // پیش‌نمایش را روی اسلاید در حال ایجاد قرار می‌دهیم.
    setPreviewIndex(activeSiblings.length);
  };

  const openEdit = (banner: AdminBanner) => {
    setError("");
    setSuccess("");
    setProductQuery("");
    setPinnedProduct(null);
    if (banner.destination_product) {
      const productId = banner.destination_product;
      fetchAdminProductDetail(productId)
        .then((product) =>
          setPinnedProduct({
            id: product.id,
            name: product.name,
            slug: product.slug,
          })
        )
        .catch(() => undefined);
    }
    setForm({
      id: banner.id,
      title: banner.title || "",
      display_title: banner.display_title || "",
      description: banner.description || "",
      button_text: banner.button_text || "",
      link_url: banner.link_url || "",
      destination_type: banner.destination_type || "custom",
      destination_page: banner.destination_page || "",
      destination_category:
        banner.destination_category != null ? String(banner.destination_category) : "",
      destination_product:
        banner.destination_product != null ? String(banner.destination_product) : "",
      destination_brand:
        banner.destination_brand != null ? String(banner.destination_brand) : "",
      placement: (banner.placement || "HERO") as AdminBannerPlacement,
      start_date: toLocalInput(banner.start_date),
      end_date: toLocalInput(banner.end_date),
      priority: toInputValue(slideSortOrder(banner)),
      slide_interval_ms: toInputValue(normalizeInterval(banner.slide_interval_ms)),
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
    if (form.destination_type === "custom") {
      if (link && !(link.startsWith("/") || link.startsWith("http://") || link.startsWith("https://"))) {
        setError("لینک دکمه باید با / یا http(s):// شروع شود.");
        return;
      }
    } else if (form.destination_type === "category" && !form.destination_category) {
      setError("برای مقصد دسته‌بندی، یک دسته‌بندی انتخاب کنید.");
      return;
    } else if (form.destination_type === "product" && !form.destination_product) {
      setError("برای مقصد محصول، یک محصول انتخاب کنید.");
      return;
    } else if (form.destination_type === "brand" && !form.destination_brand) {
      setError("برای مقصد برند، یک برند انتخاب کنید.");
      return;
    } else if (form.destination_type === "page" && !form.destination_page) {
      setError("صفحه داخلی مقصد را انتخاب کنید.");
      return;
    }
    const priorityValue = parseIntegerInput(form.priority);
    if (priorityValue === null) {
      // خالی بودن ترتیب نمایش مجاز است و مطابق قرارداد API مقدار پیش‌فرض ۰ اعمال می‌شود.
    } else if (Number.isNaN(priorityValue) || priorityValue < 0) {
      setError("ترتیب نمایش اسلاید باید عدد صحیح نامنفی باشد.");
      return;
    }
    const intervalValue = parseIntegerInput(form.slide_interval_ms);
    if (
      intervalValue !== null &&
      (Number.isNaN(intervalValue) || intervalValue < 1000 || intervalValue > 60000)
    ) {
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
        link_url: form.destination_type === "custom" ? link : "",
        destination_type: form.destination_type,
        destination_page:
          form.destination_type === "page" ? form.destination_page : "",
        destination_category:
          form.destination_type === "category" ? Number(form.destination_category) : null,
        destination_product:
          form.destination_type === "product" ? Number(form.destination_product) : null,
        destination_brand:
          form.destination_type === "brand" ? Number(form.destination_brand) : null,
        placement: form.placement,
        start_date: start.toISOString(),
        end_date: end.toISOString(),
        priority: priorityValue ?? 0,
        slide_interval_ms: intervalValue ?? undefined,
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
    const formPriority = parseIntegerInput(form.priority) ?? 0;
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
      link_url: destinationPreviewUrl,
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
  }, [form, rows, destinationPreviewUrl]);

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
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div className="max-w-4xl">
          <h1 className="kp-admin-title">مدیریت بنرها و اسلایدهای صفحه اصلی</h1>
          <p className="kp-admin-subtitle">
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
          className="kp-admin-btn kp-admin-btn-primary"
        >
          <Plus size={16} /> اسلاید جدید
        </button>
      </div>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="kp-admin-alert kp-admin-alert-success" role="status">
          <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {form && (
        <div className="grid xl:grid-cols-[1.35fr_1fr] gap-4 items-start">
          <div className="kp-admin-card space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <h2 className="kp-admin-section-title !mb-0">
                {form.id ? `ویرایش اسلاید #${form.id}` : "ایجاد اسلاید جدید"}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-icon"
                aria-label="بستن فرم"
              >
                <X size={18} />
              </button>
            </div>

            <div className="kp-admin-grid kp-admin-grid-2">
              <label className="kp-admin-field">
                <span className="kp-admin-label">عنوان داخلی (برای مدیریت) *</span>
                <input
                  className={box}
                  value={form.title}
                  onChange={(e) => setField("title", e.target.value)}
                  placeholder="مثلاً کمپین کالکشن پاییز"
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">جایگاه نمایش *</span>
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
                <span className="kp-admin-hint">
                  {placementHint}
                </span>
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">عنوان نمایشی</span>
                <input
                  className={box}
                  value={form.display_title}
                  onChange={(e) => setField("display_title", e.target.value)}
                  placeholder="اگر خالی باشد از عنوان داخلی استفاده می‌شود"
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">متن دکمه</span>
                <input
                  className={box}
                  value={form.button_text}
                  onChange={(e) => setField("button_text", e.target.value)}
                  placeholder="مثلاً مشاهده کالکشن"
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">مقصد کلیک روی بنر *</span>
                <select
                  className={box}
                  value={form.destination_type}
                  onChange={(e) => setField("destination_type", e.target.value)}
                >
                  {DESTINATION_OPTIONS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <span className="kp-admin-hint">
                  {DESTINATION_OPTIONS.find((item) => item.value === form.destination_type)?.hint}
                  {destinationPreviewUrl ? (
                    <>
                      {" "}
                      — مسیر: <span dir="ltr">{destinationPreviewUrl}</span>
                    </>
                  ) : null}
                </span>
              </label>
              {form.destination_type === "category" && (
                <label className="kp-admin-field">
                  <span className="kp-admin-label">انتخاب دسته‌بندی *</span>
                  <select
                    className={box}
                    value={form.destination_category}
                    onChange={(e) => setField("destination_category", e.target.value)}
                  >
                    <option value="">— انتخاب کنید —</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {form.destination_type === "product" && (
                <>
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">جستجوی محصول</span>
                    <input
                      className={box}
                      value={productQuery}
                      onChange={(e) => setProductQuery(e.target.value)}
                      placeholder="نام یا اسلاگ محصول..."
                    />
                  </label>
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">انتخاب محصول *</span>
                    <select
                      className={box}
                      value={form.destination_product}
                      onChange={(e) => {
                        const value = e.target.value;
                        setField("destination_product", value);
                        const found =
                          productChoices.find((item) => String(item.id) === value) || null;
                        setPinnedProduct(found);
                      }}
                    >
                      <option value="">
                        {productsLoading ? "در حال جستجو..." : "— انتخاب کنید —"}
                      </option>
                      {productChoices.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {form.destination_type === "brand" && (
                <label className="kp-admin-field">
                  <span className="kp-admin-label">انتخاب برند *</span>
                  <select
                    className={box}
                    value={form.destination_brand}
                    onChange={(e) => setField("destination_brand", e.target.value)}
                  >
                    <option value="">— انتخاب کنید —</option>
                    {brands.map((brand) => (
                      <option key={brand.id} value={brand.id}>
                        {brand.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {form.destination_type === "page" && (
                <label className="kp-admin-field">
                  <span className="kp-admin-label">انتخاب صفحه داخلی *</span>
                  <select
                    className={box}
                    value={form.destination_page}
                    onChange={(e) => setField("destination_page", e.target.value)}
                  >
                    <option value="">— انتخاب کنید —</option>
                    {STATIC_PAGES.map((page) => (
                      <option key={page.value} value={page.value}>
                        {page.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {form.destination_type === "custom" && (
                <label className="kp-admin-field">
                  <span className="kp-admin-label">لینک دلخواه (داخلی یا خارجی)</span>
                  <input
                    className={box}
                    dir="ltr"
                    value={form.link_url}
                    onChange={(e) => setField("link_url", e.target.value)}
                    placeholder="/shop یا https://..."
                  />
                  <span className="kp-admin-hint">
                    برای لینک‌های خارجی از آدرس کامل https:// و برای مسیر داخلی از / استفاده کنید.
                  </span>
                </label>
              )}
              <label className="kp-admin-field">
                <span className="kp-admin-label">ترتیب نمایش اسلاید (عدد کوچک‌تر = زودتر)</span>
                <NumberInput
                  min={0}
                  value={form.priority}
                  onValueChange={(v) => setField("priority", v)}
                  placeholder=""
                />
              </label>
              <label className="kp-admin-field md:col-span-2">
                <span className="kp-admin-label">فاصله چرخش اسلایدهای این جایگاه (میلی‌ثانیه)</span>
                <NumberInput
                  min={1000}
                  max={60000}
                  step={500}
                  value={form.slide_interval_ms}
                  onValueChange={(v) => setField("slide_interval_ms", v)}
                  placeholder=""
                />
                <span className="kp-admin-hint">
                  پیش‌فرض ۵۰۰۰ میلی‌ثانیه (۵ ثانیه)؛ با ذخیره برای همه اسلایدهای
                  همین جایگاه اعمال می‌شود.
                </span>
              </label>
              <label className="kp-admin-field md:col-span-2">
                <span className="kp-admin-label">توضیح نمایشی</span>
                <textarea
                  className={box}
                  rows={3}
                  value={form.description}
                  onChange={(e) => setField("description", e.target.value)}
                  placeholder="توضیح کوتاه زیر عنوان اسلاید"
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">تاریخ و ساعت شروع *</span>
                <input
                  className={box}
                  type="datetime-local"
                  dir="ltr"
                  value={form.start_date}
                  onChange={(e) => setField("start_date", e.target.value)}
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">تاریخ و ساعت پایان *</span>
                <input
                  className={box}
                  type="datetime-local"
                  dir="ltr"
                  value={form.end_date}
                  onChange={(e) => setField("end_date", e.target.value)}
                />
              </label>
            </div>

            <div className="kp-admin-grid kp-admin-grid-2">
              <div className="rounded-xl border border-[rgba(200,210,225,0.18)] p-3 space-y-2">
                <span className="kp-admin-label">
                  تصویر دسکتاپ {form.id ? "" : "*"}
                </span>
                <div className="h-32 rounded-lg overflow-hidden border border-[#3C4A60] bg-[#1D2430]">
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
                  className="kp-admin-input kp-admin-file block w-full"
                  onChange={(e) =>
                    setField("image_desktop_file", e.target.files?.[0] || null)
                  }
                />
                <span className="kp-admin-hint">
                  JPEG، PNG، WEBP یا GIF — حداکثر ۵ مگابایت
                </span>
              </div>
              <div className="rounded-xl border border-[rgba(200,210,225,0.18)] p-3 space-y-2">
                <span className="kp-admin-label">تصویر موبایل (اختیاری)</span>
                <div className="h-32 rounded-lg overflow-hidden border border-[#3C4A60] bg-[#1D2430]">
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
                  className="kp-admin-input kp-admin-file block w-full"
                  onChange={(e) =>
                    setField("image_mobile_file", e.target.files?.[0] || null)
                  }
                />
                <span className="kp-admin-hint">
                  اگر انتخاب نشود، در موبایل همان تصویر دسکتاپ نمایش داده می‌شود.
                </span>
              </div>
            </div>

            <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
              <input
                type="checkbox"
                className="accent-[#4DA3FF]"
                checked={form.is_active}
                onChange={(e) => setField("is_active", e.target.checked)}
              />
              فعال باشد (در صورت قرار گرفتن در بازه زمانی در اسلایدر جایگاه نمایش داده می‌شود)
            </label>
            <p className="kp-admin-alert kp-admin-alert-info">
              اسلایدهای فعال یک جایگاه با هم اسلایدر همان جایگاه را می‌سازند؛
              ترتیب نمایش با عدد «ترتیب نمایش» و زمان چرخش با فاصله زمانی همین
              جایگاه کنترل می‌شود. اگر فقط یک اسلاید فعال باشد، بدون فلش و نشانگر
              نمایش داده می‌شود.
            </p>

            <div className="kp-admin-form-buttons pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={save}
                className="kp-admin-btn kp-admin-btn-primary"
              >
                {busy ? "در حال ذخیره..." : form.is_active ? "ذخیره و انتشار" : "ذخیره پیش‌نویس"}
              </button>
              <button
                type="button"
                onClick={closeForm}
                className="kp-admin-btn kp-admin-btn-ghost"
              >
                انصراف
              </button>
            </div>
          </div>

          <div className="kp-admin-card space-y-3 xl:sticky xl:top-24">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="kp-admin-section-title !mb-0">
                <Eye size={16} className="text-[#4DA3FF]" /> پیش‌نمایش اسلایدها قبل از انتشار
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

            <div className="flex flex-wrap gap-2">
              <span className="kp-admin-badge is-muted">
                {PLACEMENT_LABELS[form.placement] || form.placement}
              </span>
              {previewSchedule && (
                <span className={`kp-admin-badge ${previewSchedule.tone}`}>
                  {previewSchedule.label}
                </span>
              )}
              <span className="kp-admin-badge is-muted">
                ترتیب: {(parseIntegerInput(form.priority) ?? 0).toLocaleString("fa-IR")}
              </span>
              <span className="kp-admin-badge is-muted">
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
                      className={`kp-admin-btn kp-admin-btn-sm max-w-full truncate ${
                        index === previewIndex
                          ? "kp-admin-btn-primary"
                          : "kp-admin-btn-secondary"
                      }`}
                    >
                      {index + 1}. {slide.title}
                      {slide.isDraft ? " (در حال ویرایش)" : ""}
                    </button>
                  ))}
                </div>
                {activePreview && (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#C8D2E1]">
                    <button
                      type="button"
                      onClick={previewPrev}
                      disabled={previewSlides.length <= 1}
                      className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-sm"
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
                      className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-sm"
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
                    <div className="relative aspect-[16/7] rounded-lg overflow-hidden border border-[#44536D] bg-[#1D2430]">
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
                          <span className="mt-1 inline-flex items-center px-3 py-1.5 bg-[#4DA3FF] text-[#0F1724] text-[10px] font-bold rounded">
                            {previewButton}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                  {isPromo && (
                    <div className="relative aspect-[16/8] rounded-lg overflow-hidden border border-[#44536D] bg-[#1D2430]">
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
                    <div className="grid grid-cols-2 aspect-[16/8] rounded-lg overflow-hidden border border-[#44536D] bg-[#1D2430]">
                      <div className="relative">
                        <PreviewImage
                          file={activePreview?.desktopFile || null}
                          url={previewDesktopUrl}
                          alt="پیش‌نمایش دسکتاپ بنر تحریریه"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-4 flex flex-col justify-center items-start gap-2 text-right bg-[#1D2430]">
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
                    className={`relative rounded-[22px] overflow-hidden border-4 border-[#1D2430] bg-[#1D2430] ${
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
                        <span className="inline-flex mt-1 px-3 py-1.5 bg-[#4DA3FF] text-[#0F1724] text-[9px] font-bold rounded">
                          {previewButton}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <p className="kp-admin-hint">
              این پیش‌نمایش اسلایدهای فعال همان جایگاه را همراه با تغییرات فعلی
              فرم نشان می‌دهد؛ پس از ذخیره، اسلاید در صورت فعال بودن و قرار گرفتن
              در بازه زمانی روی صفحه اصلی نمایش داده می‌شود.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {loading && rows.length === 0 ? (
          <div className="kp-admin-card kp-admin-hint">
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
                className="kp-admin-card kp-admin-table-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(200,210,225,0.18)] p-4">
                  <div className="min-w-0">
                    <h2 className="kp-admin-section-title !mb-1">
                      {group.label}
                      <span className="kp-admin-badge is-muted">
                        {group.slides.length.toLocaleString("fa-IR")} اسلاید
                      </span>
                    </h2>
                    <p className="kp-admin-hint">
                      {group.hint}
                    </p>
                  </div>
                  <div className="kp-admin-form-buttons">
                    <span className="kp-admin-pill">
                      چرخش: {interval.toLocaleString("fa-IR")} میلی‌ثانیه
                    </span>
                    <button
                      type="button"
                      onClick={() => openCreate(group.value)}
                      className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-sm"
                    >
                      <Plus size={15} /> افزودن اسلاید
                    </button>
                  </div>
                </div>

                {group.slides.length === 0 ? (
                  <p className="kp-admin-empty">
                    هنوز اسلایدی برای این جایگاه ثبت نشده است.
                  </p>
                ) : (
                  <div className="kp-admin-table-wrap">
                    <table className="kp-admin-table !min-w-[980px]">
                      <thead>
                        <tr>
                          <th>ترتیب</th>
                          <th>تصاویر</th>
                          <th>عنوان</th>
                          <th>بازه نمایش</th>
                          <th>وضعیت / فعال</th>
                          <th>عملیات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.slides.map((banner, index) => {
                          const status = getScheduleStatus(banner);
                          return (
                            <tr key={banner.id} className="align-top">
                              <td className="whitespace-nowrap">
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={busy || index === 0}
                                    onClick={() =>
                                      moveSlide(group.value, banner, -1)
                                    }
                                    className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-icon"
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
                                    className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-icon"
                                    aria-label="انتقال به پایین"
                                  >
                                    <ArrowDown size={13} />
                                  </button>
                                  <span className="mx-1">
                                    {(index + 1).toLocaleString("fa-IR")}
                                  </span>
                                </div>
                              </td>
                              <td>
                                <div className="flex items-start gap-2">
                                  <div className="w-24 h-14 rounded-lg overflow-hidden border border-[#44536D] bg-[#1D2430]">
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
                                      <div className="w-full h-full grid place-items-center text-[#C8D2E1]">
                                        <ImageIcon size={16} />
                                      </div>
                                    )}
                                  </div>
                                  <div className="w-9 h-14 rounded-md overflow-hidden border border-[#44536D] bg-[#1D2430]">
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
                                      <div className="w-full h-full grid place-items-center text-[#C8D2E1]">
                                        <ImageIcon size={12} />
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td>
                                <div className="kp-admin-cell-main">{banner.title}</div>
                                {banner.display_title && (
                                  <div className="kp-admin-hint mt-0.5">
                                    نمایشی: {banner.display_title}
                                  </div>
                                )}
                                {banner.link_url && (
                                  <div
                                    dir="ltr"
                                    className="mt-1 max-w-[220px] truncate text-left text-[11px] text-[#4DA3FF]"
                                  >
                                    {banner.link_url}
                                  </div>
                                )}
                              </td>
                              <td className="whitespace-nowrap text-[11.5px] leading-6 text-[#C8D2E1]">
                                <div>از: {formatDate(banner.start_date)}</div>
                                <div>تا: {formatDate(banner.end_date)}</div>
                              </td>
                              <td>
                                <div className="space-y-2">
                                  <span className={`kp-admin-badge ${status.tone}`}>
                                    {status.label}
                                  </span>
                                  <div>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => toggleActive(banner)}
                                      className={`kp-admin-btn kp-admin-btn-sm ${
                                        banner.is_active
                                          ? "kp-admin-btn-danger"
                                          : "kp-admin-btn-secondary"
                                      }`}
                                    >
                                      {banner.is_active
                                        ? "فعال است — غیرفعال کن"
                                        : "غیرفعال است — فعال کن"}
                                    </button>
                                  </div>
                                </div>
                              </td>
                              <td className="whitespace-nowrap">
                                <div className="kp-admin-form-buttons">
                                  <button
                                    type="button"
                                    onClick={() => openEdit(banner)}
                                    className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
                                  >
                                    <Pencil size={14} /> ویرایش
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => remove(banner.id)}
                                    className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                                  >
                                    <Trash2 size={14} /> حذف
                                  </button>
                                </div>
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
