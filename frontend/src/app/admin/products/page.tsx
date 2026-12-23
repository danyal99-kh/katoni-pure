"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  Plus,
  Trash2,
  Save,
  Send,
  X,
  Palette,
  Image as ImageIcon,
} from "lucide-react";
import {
  fetchAdminProducts,
  fetchAdminProductDetail,
  createAdminProduct,
  updateAdminProduct,
  deleteAdminProduct,
  fetchAdminCategories,
  fetchAdminBrands,
  type AdminProduct,
  type AdminProductVariant,
} from "@/lib/api/admin";
import { getResponseErrorMessage, parseApiError } from "@/lib/api-errors";
import NumberInput, {
  normalizeDigits,
  parseIntegerInput,
  toInputValue,
} from "@/components/admin/NumberInput";

type ColorEntry = {
  key: string;
  name: string;
  hex: string;
};

type Variant = {
  key: string;
  id?: number;
  color: string;
  color_hex: string;
  size: string;
  sku: string;
  stock: string;
  reserved_stock?: number;
  price_modifier?: string;
  is_active?: boolean;
  image?: File | string;
  imagePreview?: string;
  imageRemoved?: boolean;
};

type Placement = { section: string; sort_order: string };

type ProductForm = {
  id?: number;
  name: string;
  slug: string;
  description: string;
  short_description: string;
  category: number | "";
  brand: number | "";
  gender: string;
  base_price: string;
  status: string;
  is_featured: boolean;
  is_bestseller: boolean;
  is_new: boolean;
  discount_percent: string;
  discount_starts_at: string;
  discount_ends_at: string;
  placements: Placement[];
  colors: ColorEntry[];
  variants: Variant[];
};

const HOME_SECTION_OPTIONS: {
  key: string;
  label: string;
  description: string;
  manual: boolean;
}[] = [
  {
    key: "editor_pick",
    label: "پیشنهاد ویژه مدیر",
    description: "انتخاب مستقیم مدیر با ترتیب دستی",
    manual: true,
  },
  {
    key: "bestsellers",
    label: "پرفروش‌ترین محصولات",
    description: "مرتب‌سازی خودکار بر اساس فروش واقعی",
    manual: false,
  },
  {
    key: "newest",
    label: "جدیدترین محصولات",
    description: "مرتب‌سازی خودکار بر اساس تاریخ انتشار",
    manual: false,
  },
  {
    key: "cheapest",
    label: "ارزان‌ترین محصولات",
    description: "مرتب‌سازی خودکار بر اساس قیمت نهایی فروش",
    manual: false,
  },
  {
    key: "discounted",
    label: "محصولات تخفیف‌دار",
    description: "فقط با تخفیف فعال و معتبر نمایش داده می‌شود",
    manual: false,
  },
  {
    key: "special",
    label: "محصولات ویژه",
    description: "انتخاب مستقیم مدیر با ترتیب دستی",
    manual: true,
  },
  {
    key: "popular",
    label: "محبوب‌ترین محصولات",
    description: "مرتب‌سازی خودکار بر اساس تعداد علاقه‌مندی واقعی",
    manual: false,
  },
];

const COLOR_PRESETS: { name: string; hex: string }[] = [
  { name: "مشکی", hex: "#000000" },
  { name: "سفید", hex: "#FFFFFF" },
  { name: "خاکستری", hex: "#808080" },
  { name: "قرمز", hex: "#DC2626" },
  { name: "آبی", hex: "#2563EB" },
  { name: "سبز", hex: "#16A34A" },
  { name: "کرم", hex: "#F5F0E1" },
];

const GENDER_OPTS: [string, string][] = [
  ["male", "مردانه"],
  ["female", "زنانه"],
  ["unisex", "یونیسکس"],
];

const STATUS_OPTS: [string, string][] = [
  ["draft", "پیش‌نویس"],
  ["published", "منتشر شده"],
  ["inactive", "غیرفعال"],
];

let keyCounter = 0;
function makeKey(prefix = "k"): string {
  keyCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${keyCounter}`;
}

const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

const SIZE_TOKEN_RE = /^[A-Za-z0-9\u0600-\u06FF][A-Za-z0-9.\-+\u0600-\u06FF]{0,19}$/;

function parseSizesInput(raw: string): string[] {
  const tokens = normalizeDigits(String(raw || ""))
    .split(/[\s,،;؛|]+/)
    .map((token) => token.trim())
    .filter((token) => token && SIZE_TOKEN_RE.test(token));
  const seen = new Set<string>();
  const result: string[] = [];
  tokens.forEach((token) => {
    const key = token.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(token);
  });
  return result;
}

function normalizeHex(value?: string | null): string {
  let hex = String(value || "").trim();
  if (!hex) return "";
  if (!hex.startsWith("#")) hex = `#${hex}`;
  if (!HEX_RE.test(hex)) return "";
  return hex.toUpperCase();
}

function isValidHex(value: string): boolean {
  return HEX_RE.test(String(value || "").trim());
}

function isLightHex(hex: string): boolean {
  if (!isValidHex(hex)) return false;
  const raw = hex.replace("#", "");
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  return (r * 299 + g * 587 + b * 114) / 1000 > 185;
}

function swatchStyle(hex: string): React.CSSProperties {
  const valid = isValidHex(hex);
  return {
    backgroundColor: valid ? hex : "transparent",
    borderColor: isLightHex(hex)
      ? "rgba(15, 23, 36, 0.45)"
      : "rgba(255, 255, 255, 0.35)",
  };
}

function toLocalDateTimeInput(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toIsoOrEmpty(value: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
}

function formatApiError(e: unknown, fallback = "خطایی رخ داد."): string {
  return (
    getResponseErrorMessage(e) ||
    parseApiError(e).message ||
    fallback
  );
}

export default function AdminProducts() {
  const [rows, setRows] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [brands, setBrands] = useState<{ id: number; name: string }[]>([]);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [newColor, setNewColor] = useState({ name: "", hex: "#000000" });
  const [sizeDrafts, setSizeDrafts] = useState<Record<string, string>>({});

  const fail = (e: unknown) => {
    setError(formatApiError(e));
  };

  const load = useCallback(async () => {
    try {
      const data = await fetchAdminProducts();
      setRows(data.results);
      const cats = await fetchAdminCategories();
      setCategories(cats);
      const brs = await fetchAdminBrands();
      setBrands(brs);
    } catch (e) {
      fail(e);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const newForm = (): ProductForm => ({
    name: "",
    slug: "",
    description: "",
    short_description: "",
    category: "",
    brand: "",
    gender: "unisex",
    base_price: "",
    status: "draft",
    is_featured: false,
    is_bestseller: false,
    is_new: false,
    discount_percent: "",
    discount_starts_at: "",
    discount_ends_at: "",
    placements: [],
    colors: [{ key: makeKey("c"), name: "", hex: "#000000" }],
    variants: [],
  });

  const openCreate = () => {
    setError("");
    setSuccess("");
    setNewColor({ name: "", hex: "#000000" });
    setSizeDrafts({});
    setForm(newForm());
    setEditing(false);
  };

  const closeForm = () => {
    if (form) {
      form.variants.forEach((v) => {
        if (v.imagePreview?.startsWith("blob:")) URL.revokeObjectURL(v.imagePreview);
      });
    }
    setForm(null);
    setEditing(false);
    setError("");
  };

  const openEdit = async (id: number) => {
    setError("");
    setSuccess("");
    setBusy(true);
    try {
      const p = await fetchAdminProductDetail(id);
      const colorEntries: ColorEntry[] = [];
      const seenColors = new Map<string, ColorEntry>();
      const variants: Variant[] = (p.variants || []).map(
        (v: AdminProductVariant) => {
          const colorName = String(v.color || "").trim();
          const hex = normalizeHex(v.color_hex) || "#CCCCCC";
          if (colorName && !seenColors.has(colorName)) {
            const entry: ColorEntry = {
              key: makeKey("c"),
              name: colorName,
              hex,
            };
            seenColors.set(colorName, entry);
            colorEntries.push(entry);
          }
          const imageUrl =
            v.images?.[0]?.image_url || v.images?.[0]?.image || undefined;
          return {
            key: makeKey("v"),
            id: v.id,
            color: colorName,
            color_hex: hex,
            size: v.size,
            sku: v.sku,
            stock: toInputValue(v.stock ?? 0),
            reserved_stock: Number(v.reserved_stock ?? 0),
            price_modifier: toInputValue(v.price_modifier ?? 0),
            is_active: v.is_active !== false,
            image: imageUrl,
            imagePreview: imageUrl,
            imageRemoved: false,
          };
        }
      );
      if (colorEntries.length === 0) {
        colorEntries.push({ key: makeKey("c"), name: "", hex: "#000000" });
      }
      setNewColor({ name: "", hex: "#000000" });
      setSizeDrafts({});
      setForm({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        short_description: p.short_description,
        category: p.category ?? "",
        brand: p.brand ?? "",
        gender: p.gender,
        base_price: toInputValue(p.base_price),
        status: p.status,
        is_featured: !!p.is_featured,
        is_bestseller: !!p.is_bestseller,
        is_new: !!p.is_new,
        discount_percent: toInputValue(p.discount_percent ?? 0),
        discount_starts_at: toLocalDateTimeInput(p.discount_starts_at),
        discount_ends_at: toLocalDateTimeInput(p.discount_ends_at),
        placements:
          p.placements && p.placements.length > 0
            ? p.placements.map((pl) => ({
                section: pl.section,
                sort_order: toInputValue(pl.sort_order ?? 0),
              }))
            : [
                ...(p.is_featured
                  ? [{ section: "editor_pick", sort_order: "0" }]
                  : []),
                ...(p.is_bestseller
                  ? [{ section: "bestsellers", sort_order: "0" }]
                  : []),
                ...(p.is_new ? [{ section: "newest", sort_order: "0" }] : []),
              ],
        colors: colorEntries,
        variants,
      });
      setEditing(true);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const setField = <K extends keyof ProductForm>(k: K, v: ProductForm[K]) => {
    if (!form) return;
    setForm({ ...form, [k]: v });
  };

  const setColorField = (key: string, field: "name" | "hex", value: string) => {
    if (!form) return;
    const prev = form.colors.find((c) => c.key === key);
    if (!prev) return;
    const oldName = prev.name.trim();
    const nextHex = field === "hex" ? value : prev.hex;
    const nextName = field === "name" ? value : prev.name;
    setForm({
      ...form,
      colors: form.colors.map((c) =>
        c.key === key ? { ...c, [field]: value } : c
      ),
      variants: form.variants.map((v) => {
        if (v.color !== oldName) return v;
        return {
          ...v,
          color: field === "name" ? nextName : v.color,
          color_hex: field === "hex" ? nextHex : v.color_hex,
        };
      }),
    });
  };

  const normalizeColorInput = (key: string) => {
    if (!form) return;
    setForm({
      ...form,
      colors: form.colors.map((c) => {
        if (c.key !== key) return c;
        const normalized = normalizeHex(c.hex) || c.hex.trim().toUpperCase();
        return { ...c, hex: normalized };
      }),
      variants: form.variants.map((v) => {
        const color = form.colors.find((c) => c.key === key);
        if (!color || v.color !== color.name.trim()) return v;
        return { ...v, color_hex: normalizeHex(color.hex) || v.color_hex };
      }),
    });
  };

  const addColor = () => {
    if (!form) return;
    const name = newColor.name.trim();
    const hex = normalizeHex(newColor.hex);
    if (!name) {
      setError("نام رنگ جدید را وارد کنید.");
      return;
    }
    if (!hex) {
      setError("کد رنگ HEX باید به شکل #RRGGBB باشد.");
      return;
    }
    if (
      form.colors.some(
        (c) => c.name.trim().toLowerCase() === name.toLowerCase()
      )
    ) {
      setError(`رنگ «${name}» قبلاً تعریف شده است.`);
      return;
    }
    setError("");
    setForm({
      ...form,
      colors: [
        ...form.colors.filter((c) => c.name.trim() || form.variants.some((v) => v.color === c.name.trim())),
        { key: makeKey("c"), name, hex },
      ],
    });
    setNewColor({ name: "", hex: "#000000" });
  };

  const removeColor = (key: string) => {
    if (!form) return;
    const color = form.colors.find((c) => c.key === key);
    if (!color) return;
    const name = color.name.trim();
    const removedVariants = form.variants.filter((v) => v.color === name);
    const hasReserved = removedVariants.some((v) => (v.id ?? 0) > 0);
    if (hasReserved) {
      const ok = window.confirm(
        `با حذف رنگ «${name}» سایزهای آن نیز از محصول حذف/غیرفعال می‌شوند. ادامه می‌دهید؟`
      );
      if (!ok) return;
    }
    removedVariants.forEach((v) => {
      if (v.imagePreview?.startsWith("blob:")) {
        URL.revokeObjectURL(v.imagePreview);
      }
    });
    setForm({
      ...form,
      colors: form.colors.filter((c) => c.key !== key),
      variants: form.variants.filter((v) => v.color !== name),
    });
  };

  const addSize = (color: ColorEntry) => {
    if (!form) return;
    const sizes = parseSizesInput(sizeDrafts[color.key] || "");
    const colorName = color.name.trim();
    const hex = normalizeHex(color.hex);
    if (!colorName) {
      setError("ابتدا نام رنگ را وارد کنید.");
      return;
    }
    if (!hex) {
      setError(`کد رنگ HEX برای رنگ «${colorName}» باید به شکل #RRGGBB باشد.`);
      return;
    }
    if (sizes.length === 0) {
      setError("سایز مورد نظر را وارد کنید. می‌توانید چند سایز را با کاما یا فاصله جدا کنید.");
      return;
    }
    const existingSizes = new Set(
      form.variants
        .filter((v) => v.color.trim() === colorName)
        .map((v) => v.size.trim().toLowerCase())
    );
    const newSizes = sizes.filter((size) => !existingSizes.has(size.toLowerCase()));
    if (newSizes.length === 0) {
      setError(
        `همه سایزهای واردشده برای رنگ «${colorName}» قبلاً ثبت شده‌اند.`
      );
      return;
    }
    setError("");
    setForm({
      ...form,
      variants: [
        ...form.variants,
        ...newSizes.map((size) => ({
          key: makeKey("v"),
          color: colorName,
          color_hex: hex,
          size,
          sku: "",
          stock: "",
          price_modifier: "",
          is_active: true,
        })),
      ],
    });
    setSizeDrafts((prev) => ({ ...prev, [color.key]: "" }));
  };

  const removeVariant = (key: string) => {
    if (!form) return;
    const target = form.variants.find((v) => v.key === key);
    if ((target?.reserved_stock ?? 0) > 0) {
      const ok = window.confirm(
        `این سایز ${target?.reserved_stock} مورد رزرو فعال دارد؛ حذف آن فقط سایز را غیرفعال می‌کند و سابقه سفارش حفظ می‌شود. ادامه می‌دهید؟`
      );
      if (!ok) return;
    }
    if (target?.imagePreview?.startsWith("blob:")) {
      URL.revokeObjectURL(target.imagePreview);
    }
    setForm({
      ...form,
      variants: form.variants.filter((v) => v.key !== key),
    });
  };

  const setVariantField = <K extends keyof Variant>(
    key: string,
    field: K,
    value: Variant[K]
  ) => {
    if (!form) return;
    setForm({
      ...form,
      variants: form.variants.map((v) =>
        v.key === key ? { ...v, [field]: value } : v
      ),
    });
  };

  const onImageChange = (
    key: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (!form) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setForm({
      ...form,
      variants: form.variants.map((v) => {
        if (v.key !== key) return v;
        if (v.imagePreview?.startsWith("blob:")) {
          URL.revokeObjectURL(v.imagePreview);
        }
        return {
          ...v,
          image: file,
          imagePreview: URL.createObjectURL(file),
          imageRemoved: false,
        };
      }),
    });
  };

  const removeImage = (key: string) => {
    if (!form) return;
    setForm({
      ...form,
      variants: form.variants.map((v) => {
        if (v.key !== key) return v;
        if (v.imagePreview?.startsWith("blob:")) {
          URL.revokeObjectURL(v.imagePreview);
        }
        return {
          ...v,
          image: undefined,
          imagePreview: undefined,
          imageRemoved: true,
        };
      }),
    });
  };

  const togglePlacement = (section: string, checked: boolean) => {
    if (!form) return;
    const exists = form.placements.some((pl) => pl.section === section);
    if (checked && !exists) {
      setForm({
        ...form,
        placements: [...form.placements, { section, sort_order: "" }],
      });
    } else if (!checked && exists) {
      setForm({
        ...form,
        placements: form.placements.filter((pl) => pl.section !== section),
      });
    }
  };

  const setPlacementOrder = (section: string, value: string) => {
    if (!form) return;
    setForm({
      ...form,
      placements: form.placements.map((pl) =>
        pl.section === section ? { ...pl, sort_order: value } : pl
      ),
    });
  };

  const variantsByColor = useMemo(() => {
    const map: Record<string, Variant[]> = {};
    if (!form) return map;
    form.colors.forEach((c) => {
      const name = c.name.trim();
      map[c.key] = form.variants.filter((v) => v.color.trim() === name);
    });
    return map;
  }, [form]);

  const validate = (f: ProductForm, targetStatus: string): string | null => {
    if (!f.name.trim()) return "نام محصول الزامی است.";
    if (!f.category || !f.brand) return "دسته‌بندی و برند محصول الزامی است.";
    const basePrice = parseIntegerInput(f.base_price);
    if (basePrice === null) return "قیمت پایه الزامی است.";
    if (Number.isNaN(basePrice) || basePrice < 0) {
      return "قیمت پایه نمی‌تواند منفی باشد.";
    }
    const discountPercent = parseIntegerInput(f.discount_percent);
    if (
      discountPercent !== null &&
      (Number.isNaN(discountPercent) ||
        discountPercent < 0 ||
        discountPercent > 100)
    ) {
      return "درصد تخفیف محصول باید بین ۰ تا ۱۰۰ باشد.";
    }
    for (const pl of f.placements) {
      const order = parseIntegerInput(pl.sort_order);
      if (order !== null && (Number.isNaN(order) || order < 0)) {
        return "ترتیب نمایش در جایگاه‌ها باید عدد صحیح نامنفی باشد.";
      }
    }
    if (
      f.discount_starts_at &&
      f.discount_ends_at &&
      new Date(f.discount_ends_at) <= new Date(f.discount_starts_at)
    ) {
      return "تاریخ پایان تخفیف باید بعد از تاریخ شروع باشد.";
    }

    if (f.colors.length === 0) return "حداقل یک رنگ برای محصول تعریف کنید.";
    const colorNames = new Set<string>();
    for (const color of f.colors) {
      const name = color.name.trim();
      if (!name) return "نام همه رنگ‌ها باید وارد شود.";
      if (colorNames.has(name)) return `رنگ «${name}» تکراری است.`;
      colorNames.add(name);
      if (!isValidHex(color.hex)) {
        return `کد رنگ HEX برای رنگ «${name}» باید به شکل #RRGGBB باشد.`;
      }
      if (!f.variants.some((v) => v.color.trim() === name)) {
        return `برای رنگ «${name}» حداقل یک سایز تعریف کنید.`;
      }
    }

    const pairs = new Set<string>();
    const skus = new Set<string>();
    for (const v of f.variants) {
      const color = v.color.trim();
      const size = v.size.trim();
      if (!color || !size) return "رنگ و سایز برای هر سایز موجودی الزامی است.";
      if (!colorNames.has(color)) {
        return `رنگ «${color}» در بخش رنگ‌ها تعریف نشده است.`;
      }
      const stock = parseIntegerInput(v.stock);
      if (stock === null) {
        return `موجودی سایز «${size}» رنگ «${color}» را وارد کنید.`;
      }
      if (Number.isNaN(stock) || stock < 0) {
        return `موجودی سایز «${size}» رنگ «${color}» باید عدد صحیح نامنفی باشد.`;
      }
      if (v.id && stock < Number(v.reserved_stock ?? 0)) {
        return `موجودی سایز «${size}» رنگ «${color}» نمی‌تواند کمتر از مقدار رزروشده (${v.reserved_stock ?? 0}) باشد.`;
      }
      const priceModifier = parseIntegerInput(v.price_modifier);
      if (priceModifier !== null) {
        if (Number.isNaN(priceModifier)) {
          return `تغییر قیمت سایز «${size}» رنگ «${color}» باید عدد صحیح باشد.`;
        }
        if (basePrice + priceModifier < 0) {
          return `قیمت نهایی سایز «${size}» رنگ «${color}» نمی‌تواند منفی باشد.`;
        }
      }
      const pair = `${color.toLowerCase()}::${size}`;
      if (pairs.has(pair)) {
        return `سایز «${size}» برای رنگ «${color}» تکراری است.`;
      }
      pairs.add(pair);
      const sku = v.sku.trim();
      if (sku) {
        if (skus.has(sku)) return `SKU تکراری است: ${sku}`;
        skus.add(sku);
      }
    }
    if (targetStatus === "published") {
      if (!f.variants.some((v) => v.is_active !== false)) {
        return "برای انتشار محصول حداقل یک سایز فعال لازم است.";
      }
    }
    return null;
  };

  const buildFormData = (
    f: ProductForm,
    targetStatus: string
  ): FormData => {
    const fd = new FormData();
    fd.append("name", f.name.trim());
    fd.append("slug", f.slug.trim());
    fd.append("description", f.description);
    fd.append("short_description", f.short_description);
    fd.append("category", String(f.category));
    fd.append("brand", String(f.brand));
    fd.append("gender", f.gender);
    fd.append("base_price", String(parseIntegerInput(f.base_price) ?? 0));
    fd.append("status", targetStatus);
    const selectedSections = new Set(f.placements.map((pl) => pl.section));
    fd.append("is_featured", selectedSections.has("editor_pick") ? "1" : "0");
    fd.append("is_bestseller", selectedSections.has("bestsellers") ? "1" : "0");
    fd.append("is_new", selectedSections.has("newest") ? "1" : "0");
    fd.append(
      "discount_percent",
      String(parseIntegerInput(f.discount_percent) ?? 0)
    );
    fd.append("discount_starts_at", toIsoOrEmpty(f.discount_starts_at));
    fd.append("discount_ends_at", toIsoOrEmpty(f.discount_ends_at));
    fd.append(
      "placements",
      JSON.stringify(
        f.placements.map((pl) => ({
          section: pl.section,
          sort_order: parseIntegerInput(pl.sort_order) ?? 0,
        }))
      )
    );

    const colorHexByName = new Map(
      f.colors.map((c) => [c.name.trim(), normalizeHex(c.hex) || "#CCCCCC"])
    );
    const normalizedVariants = f.variants.map((v) => {
      const color = v.color.trim();
      return {
        key: v.key,
        id: v.id,
        color,
        color_hex: colorHexByName.get(color) || normalizeHex(v.color_hex) || "#CCCCCC",
        size: v.size.trim(),
        sku: v.sku.trim(),
        stock: Math.max(0, parseIntegerInput(v.stock) ?? 0),
        price_modifier: parseIntegerInput(v.price_modifier) ?? 0,
        is_active: v.is_active !== false,
        image: v.image,
        imageRemoved: !!v.imageRemoved,
      };
    });
    fd.append(
      "variants",
      JSON.stringify(
        normalizedVariants.map((v) => ({
          id: v.id,
          color: v.color,
          color_hex: v.color_hex,
          size: v.size,
          sku: v.sku,
          stock: v.stock,
          price_modifier: v.price_modifier,
          is_active: v.is_active,
          remove_image: v.imageRemoved,
        }))
      )
    );
    normalizedVariants.forEach((v, idx) => {
      if (v.image instanceof File) {
        fd.append(`variant_image_${idx}`, v.image);
      }
    });
    return fd;
  };

  const save = async (targetStatus?: string) => {
    if (!form) return;
    const statusToSave = targetStatus || form.status;
    const validationError = validate(form, statusToSave);
    if (validationError) {
      setError(validationError);
      setSuccess("");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const fd = buildFormData(form, statusToSave);
      if (editing && form.id) {
        await updateAdminProduct(form.id, fd);
        setSuccess("محصول با موفقیت ویرایش شد.");
      } else {
        await createAdminProduct(fd);
        setSuccess("محصول با موفقیت ایجاد شد.");
      }
      closeForm();
      await load();
    } catch (e) {
      fail(e);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    if (!confirm("حذف شود؟")) return;
    setError("");
    setSuccess("");
    try {
      await deleteAdminProduct(id);
      setSuccess("محصول حذف شد.");
      await load();
    } catch (e) {
      fail(e);
    }
  };

  const labelOf = (opts: [string, string][], val: string) =>
    opts.find(([v]) => v === val)?.[1] ?? val;

  return (
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">مدیریت محصولات</h1>
          <p className="kp-admin-subtitle">
            محصول، رنگ با کد HEX واقعی، سایز و موجودی مستقل هر سایز، تصاویر و
            جایگاه نمایش را در همین صفحه مدیریت کنید.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="kp-admin-btn kp-admin-btn-primary"
        >
          <Plus size={16} />
          محصول جدید
        </button>
      </div>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      {success && !form && (
        <div className="kp-admin-alert kp-admin-alert-success" role="status">
          <span>{success}</span>
        </div>
      )}

      {form && (
        <form
          className="kp-admin-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="kp-admin-form-head">
            <div>
              <h2 className="kp-admin-section-title">
                {editing ? "ویرایش محصول" : "ایجاد محصول جدید"}
              </h2>
              <p className="kp-admin-hint">
                فیلدهای ستاره‌دار الزامی هستند. موجودی هر سایز مستقل است و
                موجودی صفر یعنی آن سایز در فروشگاه نمایش داده نمی‌شود.
              </p>
            </div>
            <button
              type="button"
              className="kp-admin-btn kp-admin-btn-icon kp-admin-btn-ghost"
              onClick={closeForm}
              aria-label="بستن فرم"
            >
              <X size={18} />
            </button>
          </div>

          {/* General info */}
          <section className="kp-admin-section">
            <h3 className="kp-admin-section-title">اطلاعات عمومی</h3>
            <div className="kp-admin-grid kp-admin-grid-2">
              <label className="kp-admin-field">
                <span className="kp-admin-label">نام محصول *</span>
                <input
                  className="kp-admin-input"
                  value={form.name}
                  onChange={(e) => setField("name", e.target.value)}
                  placeholder="مثلاً کتانی رانینگ نایکی"
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">Slug (اختیاری)</span>
                <input
                  className="kp-admin-input"
                  dir="ltr"
                  value={form.slug}
                  onChange={(e) => setField("slug", e.target.value)}
                  placeholder="auto-generated"
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">دسته‌بندی *</span>
                <select
                  className="kp-admin-input"
                  value={form.category}
                  onChange={(e) =>
                    setField(
                      "category",
                      e.target.value ? Number(e.target.value) : ""
                    )
                  }
                >
                  <option value="">— انتخاب کنید —</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">برند *</span>
                <select
                  className="kp-admin-input"
                  value={form.brand}
                  onChange={(e) =>
                    setField("brand", e.target.value ? Number(e.target.value) : "")
                  }
                >
                  <option value="">— انتخاب کنید —</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">جنسیت</span>
                <select
                  className="kp-admin-input"
                  value={form.gender}
                  onChange={(e) => setField("gender", e.target.value)}
                >
                  {GENDER_OPTS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">وضعیت</span>
                <select
                  className="kp-admin-input"
                  value={form.status}
                  onChange={(e) => setField("status", e.target.value)}
                >
                  {STATUS_OPTS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="kp-admin-field kp-admin-col-span-2">
                <span className="kp-admin-label">توضیحات کوتاه</span>
                <textarea
                  className="kp-admin-input"
                  rows={2}
                  value={form.short_description}
                  onChange={(e) => setField("short_description", e.target.value)}
                  placeholder="توضیح کوتاه نمایش در کارت محصول"
                />
              </label>
              <label className="kp-admin-field kp-admin-col-span-2">
                <span className="kp-admin-label">توضیحات کامل</span>
                <textarea
                  className="kp-admin-input"
                  rows={4}
                  value={form.description}
                  onChange={(e) => setField("description", e.target.value)}
                  placeholder="توضیحات کامل محصول..."
                />
              </label>
            </div>
          </section>

          {/* Price & discount */}
          <section className="kp-admin-section">
            <h3 className="kp-admin-section-title">قیمت و تخفیف</h3>
            <div className="kp-admin-grid kp-admin-grid-4">
              <label className="kp-admin-field">
                <span className="kp-admin-label">قیمت پایه (تومان) *</span>
                <NumberInput
                  value={form.base_price}
                  onValueChange={(v) => setField("base_price", v)}
                  placeholder=""
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">درصد تخفیف محصول</span>
                <NumberInput
                  min={0}
                  max={100}
                  value={form.discount_percent}
                  onValueChange={(v) => setField("discount_percent", v)}
                  placeholder=""
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">شروع تخفیف</span>
                <input
                  type="datetime-local"
                  className="kp-admin-input"
                  dir="ltr"
                  value={form.discount_starts_at}
                  onChange={(e) =>
                    setField("discount_starts_at", e.target.value)
                  }
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">پایان تخفیف</span>
                <input
                  type="datetime-local"
                  className="kp-admin-input"
                  dir="ltr"
                  value={form.discount_ends_at}
                  onChange={(e) =>
                    setField("discount_ends_at", e.target.value)
                  }
                />
              </label>
            </div>
            {(parseIntegerInput(form.discount_percent) ?? 0) > 0 && (
              <p className="kp-admin-hint">
                تخفیف {parseIntegerInput(form.discount_percent)}٪ در صورت فعال بودن بازه زمانی روی
                قیمت نهایی همه واریانت‌ها و بخش «محصولات تخفیف‌دار» اعمال می‌شود.
              </p>
            )}
          </section>

          {/* Colors & sizes */}
          <section className="kp-admin-section">
            <div className="kp-admin-section-head">
              <div>
                <h3 className="kp-admin-section-title">
                  <Palette size={16} /> رنگ‌ها و سایزها
                </h3>
                <p className="kp-admin-hint">
                  برای هر رنگ نام و کد HEX واقعی وارد کنید؛ دایره رنگ در صفحه محصول
                  دقیقاً از همین کد HEX ساخته می‌شود. از رنگ‌های آماده یا کد دلخواه
                  استفاده کنید.
                </p>
              </div>
            </div>

            <div className="kp-admin-add-color">
              <div className="kp-admin-presets" aria-label="رنگ‌های آماده">
                {COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    className="kp-admin-preset"
                    onClick={() => setNewColor({ name: preset.name, hex: preset.hex })}
                    title={`${preset.name} ${preset.hex}`}
                  >
                    <span
                      className="kp-admin-swatch"
                      style={swatchStyle(preset.hex)}
                    />
                    {preset.name}
                  </button>
                ))}
              </div>
              <div className="kp-admin-add-color-row">
                <label className="kp-admin-field">
                  <span className="kp-admin-label">نام رنگ جدید</span>
                  <input
                    className="kp-admin-input"
                    value={newColor.name}
                    onChange={(e) =>
                      setNewColor({ ...newColor, name: e.target.value })
                    }
                    placeholder="مثلاً سرمه‌ای"
                  />
                </label>
                <label className="kp-admin-field kp-admin-color-hex-field">
                  <span className="kp-admin-label">کد HEX</span>
                  <div className="kp-admin-color-input-wrap">
                    <input
                      type="color"
                      className="kp-admin-color-picker"
                      value={isValidHex(newColor.hex) ? newColor.hex.toLowerCase() : "#000000"}
                      onChange={(e) =>
                        setNewColor({
                          ...newColor,
                          hex: e.target.value.toUpperCase(),
                        })
                      }
                      aria-label="انتخابگر رنگ"
                    />
                    <input
                      className="kp-admin-input"
                      dir="ltr"
                      maxLength={7}
                      value={newColor.hex}
                      onChange={(e) =>
                        setNewColor({ ...newColor, hex: e.target.value })
                      }
                      placeholder="#RRGGBB"
                    />
                  </div>
                </label>
                <span
                  className="kp-admin-swatch kp-admin-swatch-lg"
                  style={swatchStyle(newColor.hex)}
                  aria-label="پیش‌نمایش رنگ"
                />
                <button
                  type="button"
                  className="kp-admin-btn kp-admin-btn-primary"
                  onClick={addColor}
                >
                  <Plus size={15} />
                  افزودن رنگ
                </button>
              </div>
            </div>

            <div className="kp-admin-colors-list">
              {form.colors.map((color) => {
                const sizes = variantsByColor[color.key] || [];
                const sizeDraft = sizeDrafts[color.key] || "";
                const parsedSizes = parseSizesInput(sizeDraft);
                return (
                  <div key={color.key} className="kp-admin-color-card">
                    <div className="kp-admin-color-card-head">
                      <span
                        className="kp-admin-swatch kp-admin-swatch-lg"
                        style={swatchStyle(color.hex)}
                        aria-hidden
                      />
                      <label className="kp-admin-field">
                        <span className="kp-admin-label">نام رنگ</span>
                        <input
                          className="kp-admin-input"
                          value={color.name}
                          onChange={(e) =>
                            setColorField(color.key, "name", e.target.value)
                          }
                          placeholder="نام رنگ"
                        />
                      </label>
                      <label className="kp-admin-field kp-admin-color-hex-field">
                        <span className="kp-admin-label">کد HEX (پیش‌نمایش زنده)</span>
                        <div className="kp-admin-color-input-wrap">
                          <input
                            type="color"
                            className="kp-admin-color-picker"
                            value={isValidHex(color.hex) ? color.hex.toLowerCase() : "#000000"}
                            onChange={(e) =>
                              setColorField(
                                color.key,
                                "hex",
                                e.target.value.toUpperCase()
                              )
                            }
                            aria-label={`انتخابگر رنگ ${color.name || ""}`}
                          />
                          <input
                            className="kp-admin-input"
                            dir="ltr"
                            maxLength={7}
                            value={color.hex}
                            onChange={(e) =>
                              setColorField(color.key, "hex", e.target.value)
                            }
                            onBlur={() => normalizeColorInput(color.key)}
                            placeholder="#RRGGBB"
                          />
                        </div>
                      </label>
                      <button
                        type="button"
                        className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                        onClick={() => removeColor(color.key)}
                      >
                        <Trash2 size={14} />
                        حذف رنگ
                      </button>
                    </div>
                    {!isValidHex(color.hex) && (
                      <p className="kp-admin-field-error">
                        کد رنگ HEX باید به شکل #RRGGBB باشد.
                      </p>
                    )}
                    <div className="kp-admin-size-add">
                      <label className="kp-admin-field">
                        <span className="kp-admin-label">
                          افزودن سایزها برای این رنگ (با کاما، فاصله یا خط جدید جدا کنید)
                        </span>
                        <textarea
                          className="kp-admin-input"
                          rows={2}
                          value={sizeDraft}
                          onChange={(e) =>
                            setSizeDrafts((prev) => ({
                              ...prev,
                              [color.key]: e.target.value,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                              e.preventDefault();
                              addSize(color);
                            }
                          }}
                          placeholder={"مثلاً: 40، 41، 42، 43، 44\nیا در هر خط یک سایز"}
                        />
                        {sizeDraft.trim() && (
                          <span className="kp-admin-hint">
                            سایزهای شناسایی‌شده ({parsedSizes.length.toLocaleString("fa-IR")}):{" "}
                            {parsedSizes.length
                              ? parsedSizes.join("، ")
                              : "سایز معتبری تشخیص داده نشد"}
                          </span>
                        )}
                      </label>
                      <button
                        type="button"
                        className="kp-admin-btn kp-admin-btn-outline"
                        onClick={() => addSize(color)}
                      >
                        <Plus size={15} />
                        افزودن سایزها
                      </button>
                    </div>
                    <div className="kp-admin-size-chips">
                      {sizes.length === 0 ? (
                        <span className="kp-admin-hint">
                          هنوز سایزی برای این رنگ تعریف نشده است.
                        </span>
                      ) : (
                        sizes.map((v) => (
                          <span key={v.key} className="kp-admin-chip">
                            سایز {v.size || "—"}
                            <button
                              type="button"
                              onClick={() => removeVariant(v.key)}
                              aria-label={`حذف سایز ${v.size}`}
                            >
                              <X size={13} />
                            </button>
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Images */}
          <section className="kp-admin-section">
            <h3 className="kp-admin-section-title">
              <ImageIcon size={16} /> تصاویر واریانت‌ها
            </h3>
            <p className="kp-admin-hint">
              برای هر رنگ و سایز می‌توانید یک تصویر اختصاصی بارگذاری کنید. تصویر
              رنگ انتخاب‌شده در صفحه محصول نمایش داده می‌شود.
            </p>
            {form.variants.length === 0 ? (
              <p className="kp-admin-empty">
                پس از تعریف رنگ و افزودن سایز، تصویر هر سایز در این بخش قابل بارگذاری است.
              </p>
            ) : (
              <div className="kp-admin-images-grid">
                {form.variants.map((v) => {
                  const colorEntry = form.colors.find(
                    (c) => c.name.trim() === v.color.trim()
                  );
                  return (
                    <div key={v.key} className="kp-admin-image-card">
                      <div className="kp-admin-image-card-head">
                        <span
                          className="kp-admin-swatch"
                          style={swatchStyle(colorEntry?.hex || v.color_hex)}
                        />
                        <span>
                          {v.color || "—"} / سایز {v.size || "—"}
                        </span>
                      </div>
                      {v.imagePreview ? (
                        <>
                          <Image
                            src={v.imagePreview}
                            alt="پیش‌نمایش تصویر واریانت"
                            width={160}
                            height={160}
                            unoptimized
                            className="kp-admin-image-preview"
                          />
                          <button
                            type="button"
                            className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                            onClick={() => removeImage(v.key)}
                          >
                            <Trash2 size={13} />
                            حذف تصویر
                          </button>
                        </>
                      ) : (
                        <label className="kp-admin-file-btn">
                          <ImageIcon size={16} />
                          انتخاب تصویر
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => onImageChange(v.key, e)}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Size inventory */}
          <section className="kp-admin-section">
            <h3 className="kp-admin-section-title">موجودی سایزها</h3>
            <p className="kp-admin-hint">
              موجودی هر رنگ و سایز مستقل است. عدد موجودی ۰ یعنی آن سایز ناموجود و
              در صفحه محصول مخفی می‌شود. تغییرات موجودی در زمان ویرایش قابل اعمال است.
            </p>
            {form.variants.length === 0 ? (
              <p className="kp-admin-empty">
                هنوز سایزی تعریف نشده است؛ از بخش «رنگ‌ها و سایزها» سایز اضافه کنید.
              </p>
            ) : (
              <div className="kp-admin-inventory">
                <div className="kp-admin-inventory-head">
                  <span>رنگ</span>
                  <span>سایز</span>
                  <span>SKU</span>
                  <span>موجودی</span>
                  <span>تغییر قیمت (تومان)</span>
                  <span>فعال</span>
                  <span>عملیات</span>
                </div>
                {form.variants.map((v) => {
                  const colorEntry = form.colors.find(
                    (c) => c.name.trim() === v.color.trim()
                  );
                  return (
                    <div key={v.key} className="kp-admin-inventory-row">
                      <div className="kp-admin-inventory-color">
                        <span
                          className="kp-admin-swatch"
                          style={swatchStyle(colorEntry?.hex || v.color_hex)}
                        />
                        <span>{v.color || "—"}</span>
                      </div>
                      <label className="kp-admin-cell">
                        <span className="kp-admin-cell-label">سایز</span>
                        <input
                          className="kp-admin-input"
                          value={v.size}
                          onChange={(e) =>
                            setVariantField(v.key, "size", e.target.value)
                          }
                        />
                      </label>
                      <label className="kp-admin-cell">
                        <span className="kp-admin-cell-label">SKU</span>
                        <input
                          className="kp-admin-input"
                          dir="ltr"
                          value={v.sku}
                          onChange={(e) =>
                            setVariantField(v.key, "sku", e.target.value)
                          }
                          placeholder="خودکار"
                        />
                      </label>
                      <label className="kp-admin-cell">
                        <span className="kp-admin-cell-label">
                          موجودی
                          {(v.reserved_stock ?? 0) > 0
                            ? ` (رزرو: ${v.reserved_stock})`
                            : ""}
                        </span>
                        <NumberInput
                          min={0}
                          value={v.stock}
                          onValueChange={(value) =>
                            setVariantField(v.key, "stock", value)
                          }
                          placeholder=""
                        />
                      </label>
                      <label className="kp-admin-cell">
                        <span className="kp-admin-cell-label">تغییر قیمت</span>
                        <NumberInput
                          allowNegative
                          value={v.price_modifier ?? ""}
                          onValueChange={(value) =>
                            setVariantField(v.key, "price_modifier", value)
                          }
                          placeholder=""
                        />
                      </label>
                      <label className="kp-admin-checkbox-cell">
                        <input
                          type="checkbox"
                          checked={v.is_active !== false}
                          onChange={(e) =>
                            setVariantField(v.key, "is_active", e.target.checked)
                          }
                        />
                        <span className="kp-admin-cell-label">فعال</span>
                      </label>
                      <button
                        type="button"
                        className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                        onClick={() => removeVariant(v.key)}
                        aria-label={`حذف سایز ${v.size}`}
                      >
                        <Trash2 size={14} />
                        حذف سایز
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Homepage placements */}
          <section className="kp-admin-section">
            <h3 className="kp-admin-section-title">جایگاه نمایش در صفحه اصلی</h3>
            <p className="kp-admin-hint">
              هر گزینه را انتخاب کنید تا محصول در همان بخش واقعی صفحه اصلی نمایش
              داده شود. بخش‌های خودکار بر اساس معیار واقعی مرتب می‌شوند.
            </p>
            <div className="kp-admin-placements">
              {HOME_SECTION_OPTIONS.map((section) => {
                const placement = form.placements.find(
                  (pl) => pl.section === section.key
                );
                const checked = !!placement;
                return (
                  <div
                    key={section.key}
                    className={`kp-admin-placement ${checked ? "is-checked" : ""}`}
                  >
                    <label className="kp-admin-placement-label">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          togglePlacement(section.key, e.target.checked)
                        }
                      />
                      <span>
                        <b>{section.label}</b>
                        <small>{section.description}</small>
                      </span>
                    </label>
                    {checked && section.manual && (
                      <label className="kp-admin-placement-order">
                        <span>ترتیب دستی:</span>
                        <NumberInput
                          min={0}
                          value={placement?.sort_order ?? ""}
                          onValueChange={(value) =>
                            setPlacementOrder(section.key, value)
                          }
                          placeholder=""
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <div className="kp-admin-form-actions">
            <div className="kp-admin-form-status">
              وضعیت فعلی:{" "}
              <b>{labelOf(STATUS_OPTS, form.status)}</b>
              {form.variants.length > 0 && (
                <> • {form.variants.length} سایز • {form.colors.length} رنگ</>
              )}
            </div>
            <div className="kp-admin-form-buttons">
              <button
                type="button"
                className="kp-admin-btn kp-admin-btn-ghost"
                onClick={closeForm}
              >
                انصراف
              </button>
              {form.status !== "published" && (
                <button
                  type="button"
                  disabled={busy}
                  className="kp-admin-btn kp-admin-btn-secondary"
                  onClick={() => save("published")}
                >
                  <Send size={15} />
                  ذخیره و انتشار
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="kp-admin-btn kp-admin-btn-primary"
              >
                <Save size={15} />
                {busy
                  ? "در حال ذخیره..."
                  : editing
                  ? "ذخیره تغییرات"
                  : "ذخیره محصول"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* List */}
      <div className="kp-admin-card kp-admin-table-card">
        <div className="kp-admin-table-wrap">
          <table className="kp-admin-table">
            <thead>
              <tr>
                <th>تصویر</th>
                <th>نام محصول</th>
                <th>دسته‌بندی / برند</th>
                <th>قیمت پایه</th>
                <th>رنگ‌ها و سایزها</th>
                <th>موجودی کل</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const primaryImage =
                  r.variants?.[0]?.images?.[0]?.image_url ||
                  r.variants?.[0]?.images?.[0]?.image;
                const colors: { name: string; hex: string }[] = [];
                const seen = new Set<string>();
                let totalStock = 0;
                (r.variants || []).forEach((v) => {
                  totalStock += Number(v.stock || 0);
                  if (v.color && !seen.has(v.color)) {
                    seen.add(v.color);
                    colors.push({
                      name: v.color,
                      hex: normalizeHex(v.color_hex) || "#CCCCCC",
                    });
                  }
                });
                const sizes = (r.variants || [])
                  .map((v) => v.size)
                  .filter(Boolean);
                return (
                  <tr key={r.id}>
                    <td>
                      {primaryImage ? (
                        <Image
                          src={primaryImage}
                          alt=""
                          width={44}
                          height={44}
                          unoptimized
                          className="kp-admin-thumb"
                        />
                      ) : (
                        <div className="kp-admin-thumb kp-admin-thumb-empty">—</div>
                      )}
                    </td>
                    <td>
                      <div className="kp-admin-cell-main">{r.name}</div>
                      <div className="kp-admin-cell-sub" dir="ltr">
                        {r.slug}
                      </div>
                    </td>
                    <td>
                      <div className="kp-admin-cell-main">{r.category_name}</div>
                      <div className="kp-admin-cell-sub">{r.brand_name}</div>
                    </td>
                    <td dir="ltr">
                      {Number(r.base_price || 0).toLocaleString("fa-IR")} تومان
                    </td>
                    <td>
                      <div className="kp-admin-swatches">
                        {colors.map((c) => (
                          <span
                            key={c.name}
                            className="kp-admin-swatch"
                            style={swatchStyle(c.hex)}
                            title={`${c.name} ${c.hex}`}
                          />
                        ))}
                      </div>
                      <div className="kp-admin-cell-sub">
                        {r.variants?.length
                          ? `${r.variants.length.toLocaleString("fa-IR")} سایز (${sizes
                              .slice(0, 4)
                              .join("، ")}${sizes.length > 4 ? "…" : ""})`
                          : "بدون سایز"}
                      </div>
                    </td>
                    <td>{totalStock.toLocaleString("fa-IR")}</td>
                    <td>
                      <span
                        className={`kp-admin-badge ${
                          r.status === "published"
                            ? "is-success"
                            : r.status === "draft"
                            ? "is-muted"
                            : "is-danger"
                        }`}
                      >
                        {labelOf(STATUS_OPTS, r.status)}
                      </span>
                    </td>
                    <td>
                      <div className="kp-admin-row-actions">
                        <button
                          type="button"
                          onClick={() => openEdit(r.id)}
                          className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
                        >
                          ویرایش
                        </button>
                        <button
                          type="button"
                          onClick={() => remove(r.id)}
                          className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                        >
                          <Trash2 size={13} />
                          حذف
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="kp-admin-empty">
                      هنوز محصولی ثبت نشده است. با دکمه «محصول جدید» شروع کنید.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
