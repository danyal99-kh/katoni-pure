"use client";
import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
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
import { parseApiError } from "@/lib/api-errors";

type Variant = {
  id?: number;
  color: string;
  size: string;
  sku: string;
  stock: number;
  price_modifier?: number;
  is_active?: boolean;
  image?: File | string; // File for new upload, string (url) for existing
  imagePreview?: string;
  imageRemoved?: boolean;
};

type Placement = { section: string; sort_order: number };

type ProductForm = {
  id?: number;
  name: string;
  slug: string;
  description: string;
  short_description: string;
  category: number | "";
  brand: number | "";
  gender: string;
  base_price: number;
  status: string;
  is_featured: boolean;
  is_bestseller: boolean;
  is_new: boolean;
  discount_percent: number;
  discount_starts_at: string;
  discount_ends_at: string;
  placements: Placement[];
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

const EMPTY_VARIANT: Variant = {
  color: "",
  size: "",
  sku: "",
  stock: 0,
  price_modifier: 0,
  is_active: true,
};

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

export default function AdminProducts() {
  const [rows, setRows] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<{ id: number; name: string }[]>([]);
  const [brands, setBrands] = useState<{ id: number; name: string }[]>([]);
  const [form, setForm] = useState<ProductForm | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const fail = (e: unknown) => {
    const apiError = parseApiError(e);
    const data = apiError.response?.data;
    const record =
      typeof data === "object" && data !== null
        ? (data as Record<string, unknown>)
        : null;
    setError(JSON.stringify(record?.error ?? record?.detail ?? apiError.message));
  };

  const load = useCallback(async () => {
    try {
      const data = await fetchAdminProducts();
      setRows(data.results);
      const cats = await fetchAdminCategories();
      setCategories(cats);
      const brs = await fetchAdminBrands();
      setBrands(brs);
    } catch (e) { fail(e); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const newForm = (): ProductForm => ({
    name: "",
    slug: "",
    description: "",
    short_description: "",
    category: "",
    brand: "",
    gender: "unisex",
    base_price: 0,
    status: "draft",
    is_featured: false,
    is_bestseller: false,
    is_new: false,
    discount_percent: 0,
    discount_starts_at: "",
    discount_ends_at: "",
    placements: [],
    variants: [ { ...EMPTY_VARIANT, image: undefined } ],
  });

  const openCreate = () => {
    setError("");
    setForm(newForm());
    setEditing(false);
  };

  const openEdit = async (id: number) => {
    setError("");
    setBusy(true);
    try {
      const p = await fetchAdminProductDetail(id);
      setForm({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        short_description: p.short_description,
        category: p.category ?? "",
        brand: p.brand ?? "",
        gender: p.gender,
        base_price: p.base_price,
        status: p.status,
        is_featured: !!p.is_featured,
        is_bestseller: !!p.is_bestseller,
        is_new: !!p.is_new,
        discount_percent: p.discount_percent ?? 0,
        discount_starts_at: toLocalDateTimeInput(p.discount_starts_at),
        discount_ends_at: toLocalDateTimeInput(p.discount_ends_at),
        placements:
          p.placements && p.placements.length > 0
            ? p.placements.map((pl) => ({
                section: pl.section,
                sort_order: pl.sort_order ?? 0,
              }))
            : [
                ...(p.is_featured ? [{ section: "editor_pick", sort_order: 0 }] : []),
                ...(p.is_bestseller ? [{ section: "bestsellers", sort_order: 0 }] : []),
                ...(p.is_new ? [{ section: "newest", sort_order: 0 }] : []),
              ],
        variants: (p.variants?.length ? p.variants : [null]).map((v: AdminProductVariant | null) => {
          if (!v) return { ...EMPTY_VARIANT, image: undefined };
          const imageUrl = v.images?.[0]?.image_url || v.images?.[0]?.image || undefined;
          return {
            id: v.id,
            color: v.color,
            size: v.size,
            sku: v.sku,
            stock: v.stock,
            price_modifier: v.price_modifier ?? 0,
            is_active: v.is_active !== false,
            image: imageUrl,
            imagePreview: imageUrl,
            imageRemoved: false,
          };
        }),
      });
      setEditing(true);
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  };

  const addVariant = () => {
    if (!form) return;
    setForm({ ...form, variants: [...form.variants, { ...EMPTY_VARIANT, image: undefined }] });
  };

  const removeVariant = (idx: number) => {
    if (!form) return;
    const next = [...form.variants];
    next.splice(idx, 1);
    if (next.length === 0) next.push({ ...EMPTY_VARIANT, image: undefined });
    setForm({ ...form, variants: next });
  };

  const setField = <K extends keyof ProductForm>(k: K, v: ProductForm[K]) => {
    if (!form) return;
    setForm({ ...form, [k]: v });
  };

  const togglePlacement = (section: string, checked: boolean) => {
    if (!form) return;
    const exists = form.placements.some((pl) => pl.section === section);
    if (checked && !exists) {
      setForm({
        ...form,
        placements: [...form.placements, { section, sort_order: 0 }],
      });
    } else if (!checked && exists) {
      setForm({
        ...form,
        placements: form.placements.filter((pl) => pl.section !== section),
      });
    }
  };

  const setPlacementOrder = (section: string, value: number) => {
    if (!form) return;
    setForm({
      ...form,
      placements: form.placements.map((pl) =>
        pl.section === section
          ? { ...pl, sort_order: Math.max(0, Math.floor(value) || 0) }
          : pl
      ),
    });
  };

  const setVariantField = <K extends keyof Variant>(idx: number, k: K, v: Variant[K]) => {
    if (!form) return;
    const next = [...form.variants];
    next[idx] = { ...next[idx], [k]: v };
    setForm({ ...form, variants: next });
  };

  const onImageChange = (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!form) return;
    const file = e.target.files?.[0];
    if (!file) return;
    const next = [...form.variants];
    if (next[idx].imagePreview?.startsWith("blob:")) {
      URL.revokeObjectURL(next[idx].imagePreview!);
    }
    next[idx] = {
      ...next[idx],
      image: file,
      imagePreview: URL.createObjectURL(file),
      imageRemoved: false,
    };
    setForm({ ...form, variants: next });
  };

  const removeImage = (idx: number) => {
    if (!form) return;
    const next = [...form.variants];
    if (next[idx].imagePreview?.startsWith("blob:")) {
      URL.revokeObjectURL(next[idx].imagePreview!);
    }
    next[idx] = {
      ...next[idx],
      image: undefined,
      imagePreview: undefined,
      imageRemoved: true,
    };
    setForm({ ...form, variants: next });
  };

  const buildFormData = (f: ProductForm): FormData => {
    const fd = new FormData();
    fd.append("name", f.name);
    fd.append("slug", f.slug);
    fd.append("description", f.description);
    fd.append("short_description", f.short_description);
    fd.append("category", String(f.category));
    fd.append("brand", String(f.brand));
    fd.append("gender", f.gender);
    fd.append("base_price", String(f.base_price));
    fd.append("status", f.status);
    const selectedSections = new Set(f.placements.map((pl) => pl.section));
    fd.append("is_featured", selectedSections.has("editor_pick") ? "1" : "0");
    fd.append("is_bestseller", selectedSections.has("bestsellers") ? "1" : "0");
    fd.append("is_new", selectedSections.has("newest") ? "1" : "0");
    fd.append("discount_percent", String(f.discount_percent || 0));
    fd.append("discount_starts_at", toIsoOrEmpty(f.discount_starts_at));
    fd.append("discount_ends_at", toIsoOrEmpty(f.discount_ends_at));
    fd.append("placements", JSON.stringify(f.placements));
    fd.append("variants", JSON.stringify(f.variants.map((v) => ({
      id: v.id,
      color: v.color,
      size: v.size,
      sku: v.sku,
      stock: v.stock,
      price_modifier: v.price_modifier ?? 0,
      is_active: v.is_active !== false,
      remove_image: !!v.imageRemoved,
    }))));

    // هر تصویر جدید با ایندکس همان واریانت ارسال می‌شود تا جابه‌جا نشود.
    f.variants.forEach((v, idx) => {
      if (v.image instanceof File) {
        fd.append(`variant_image_${idx}`, v.image);
      }
    });
    return fd;
  };

  const save = async () => {
    if (!form) return;
    setBusy(true); setError("");

    if (!form.name.trim()) {
      setError("نام محصول الزامی است.");
      setBusy(false);
      return;
    }
    if (!form.category || !form.brand) {
      setError("دسته‌بندی و برند محصول الزامی است.");
      setBusy(false);
      return;
    }

    if (form.discount_percent < 0 || form.discount_percent > 100) {
      setError("درصد تخفیف محصول باید بین ۰ تا ۱۰۰ باشد.");
      setBusy(false);
      return;
    }
    if (form.discount_starts_at && form.discount_ends_at) {
      if (new Date(form.discount_ends_at) <= new Date(form.discount_starts_at)) {
        setError("تاریخ پایان تخفیف باید بعد از تاریخ شروع باشد.");
        setBusy(false);
        return;
      }
    }

    // Validate variants have color & size
    for (const v of form.variants) {
      if (!v.color.trim() || !v.size.trim()) {
        setError("رنگ و سایز برای هر واریانت الزامی است.");
        setBusy(false);
        return;
      }
    }

    const fd = buildFormData(form);

    try {
      if (editing && form.id) {
        await updateAdminProduct(form.id, fd);
      } else {
        await createAdminProduct(fd);
      }
      setForm(null);
      setEditing(false);
      load();
    } catch (e) { fail(e); }
    finally { setBusy(false); }
  };

  const remove = async (id: number) => {
    if (!confirm("حذف شود؟")) return;
    try {
      await deleteAdminProduct(id);
      load();
    } catch (e) { fail(e); }
  };

  const labelOf = (opts: [string, string][], val: string) =>
    opts.find(([v]) => v === val)?.[1] ?? val;

  return (
    <div className="space-y-4 mb-10">
      <div className="flex justify-between items-end">
        <div>
          <h1 className="text-xl font-bold">مدیریت محصولات</h1>
          <p className="text-sm text-[#A7B1C5]">
            هنگام ایجاد/ویرایش محصول، توضیحات، رنگ، سایز و عکس هر واریانت را در همین صفحه ثبت کنید.
          </p>
        </div>
        <button onClick={openCreate} className="px-4 py-2 bg-[#4DA3FF] text-[#090D18] font-bold rounded">
          + محصول جدید
        </button>
      </div>

      {error && <p className="p-3 rounded bg-[#263B61]/30 text-sm text-right">{error}</p>}

      {/* Form */}
      {form && (
        <div className="bg-[#101B35] rounded-xl p-4 space-y-4">
          <div className="grid md:grid-cols-3 gap-3 text-right">
            <label className="text-xs font-medium block mb-1">نام محصول</label>
            <input
              className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
              value={form.name} onChange={(e) => setField("name", e.target.value)}
            />

            <label className="text-xs font-medium block mb-1">Slug</label>
            <input
              className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
              value={form.slug} onChange={(e) => setField("slug", e.target.value)}
            />

            <label className="text-xs font-medium block mb-1">دسته‌بندی</label>
            <select
              className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
              value={form.category} onChange={(e) => setField("category", e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">— انتخاب کنید —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <label className="text-xs font-medium block mb-1">برند</label>
            <select
              className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
              value={form.brand} onChange={(e) => setField("brand", e.target.value ? Number(e.target.value) : "")}
            >
              <option value="">— انتخاب کنید —</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>

            <label className="text-xs font-medium block mb-1">جنسیت</label>
            <select
              className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
              value={form.gender} onChange={(e) => setField("gender", e.target.value)}
            >
              {GENDER_OPTS.map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </select>

            <label className="text-xs font-medium block mb-1">قیمت پایه (تومان)</label>
            <input
              type="number"
              className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
              value={form.base_price} onChange={(e) => setField("base_price", Number(e.target.value) || 0)}
            />
          </div>

          <div className="grid md:grid-cols-4 gap-3">
            <div>
              <label className="text-xs font-medium block mb-1">وضعیت</label>
              <select
                className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
                value={form.status} onChange={(e) => setField("status", e.target.value)}
              >
                {STATUS_OPTS.map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">درصد تخفیف محصول</label>
              <input
                type="number"
                min={0}
                max={100}
                className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
                value={form.discount_percent}
                onChange={(e) => setField("discount_percent", Number(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">شروع تخفیف</label>
              <input
                type="datetime-local"
                className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
                value={form.discount_starts_at}
                onChange={(e) => setField("discount_starts_at", e.target.value)}
              />
            </div>
            <div>
              <label className="text-xs font-medium block mb-1">پایان تخفیف</label>
              <input
                type="datetime-local"
                className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
                value={form.discount_ends_at}
                onChange={(e) => setField("discount_ends_at", e.target.value)}
              />
            </div>
          </div>
          {form.discount_percent > 0 && (
            <p className="text-xs text-[#A7B1C5]">
              تخفیف {form.discount_percent}٪ در صورت فعال بودن بازه زمانی روی قیمت نهایی همه واریانت‌ها و بخش «محصولات تخفیف‌دار» اعمال می‌شود.
            </p>
          )}

          <div className="border border-[#4DA3FF]/40 rounded p-3 space-y-3">
            <div>
              <div className="text-sm font-bold">جایگاه نمایش در صفحه اصلی</div>
              <p className="text-xs text-[#A7B1C5] mt-1">
                هر گزینه را مستقیم انتخاب کنید تا محصول در همان بخش واقعی صفحه اصلی نمایش داده شود.
              </p>
            </div>
            <div className="grid md:grid-cols-2 gap-2">
              {HOME_SECTION_OPTIONS.map((section) => {
                const placement = form.placements.find((pl) => pl.section === section.key);
                const checked = !!placement;
                return (
                  <div
                    key={section.key}
                    className={`rounded border p-3 transition ${
                      checked
                        ? "border-[#4DA3FF] bg-[#4DA3FF]/10"
                        : "border-[#1B2944] bg-[#090D18]/40"
                    }`}
                  >
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-1 accent-[#4DA3FF]"
                        checked={checked}
                        onChange={(e) => togglePlacement(section.key, e.target.checked)}
                      />
                      <span className="flex-1">
                        <span className="block text-xs font-semibold">{section.label}</span>
                        <span className="block text-[11px] text-[#A7B1C5] mt-1">
                          {section.description}
                        </span>
                      </span>
                    </label>
                    {checked && section.manual && (
                      <div className="mt-2 flex items-center gap-2">
                        <label className="text-[11px] text-[#A7B1C5]">ترتیب نمایش دستی:</label>
                        <input
                          type="number"
                          min={0}
                          className="w-24 p-1 rounded bg-[#090D18] border border-[#263B61] text-xs"
                          value={placement?.sort_order ?? 0}
                          onChange={(e) =>
                            setPlacementOrder(section.key, Number(e.target.value) || 0)
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="rounded bg-[#090D18]/60 border border-[#1B2944] p-3">
              <div className="text-xs font-semibold mb-2">پیش‌نمایش جایگاه‌های انتخاب‌شده</div>
              {form.placements.length === 0 ? (
                <p className="text-xs text-[#A7B1C5]">
                  هنوز هیچ بخشی برای نمایش این محصول انتخاب نشده است.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {HOME_SECTION_OPTIONS.filter((section) =>
                    form.placements.some((pl) => pl.section === section.key)
                  ).map((section) => {
                    const placement = form.placements.find((pl) => pl.section === section.key);
                    return (
                      <span
                        key={section.key}
                        className="px-2 py-1 rounded bg-[#4DA3FF] text-[#090D18] text-[11px] font-semibold"
                      >
                        {section.label}
                        {section.manual ? ` (ترتیب ${placement?.sort_order ?? 0})` : ""}
                      </span>
                    );
                  })}
                </div>
              )}
              <p className="text-[11px] text-[#A7B1C5] mt-2">
                بخش‌های «محصولات تخفیف‌دار» فقط هنگام داشتن تخفیف فعال نمایش داده می‌شوند و
                بخش‌های خودکار بر اساس معیار واقعی مرتب می‌شوند.
              </p>
            </div>
          </div>

          <div className="border border-[#1B2944] rounded p-3">
            <div className="text-xs font-bold mb-2">توضیحات محصول</div>
            <textarea
              className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm"
              rows={3}
              value={form.description}
              onChange={(e) => setField("description", e.target.value)}
              placeholder="توضیحات کامل محصول..."
            />
            <textarea
              className="w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm mt-2"
              rows={2}
              value={form.short_description}
              onChange={(e) => setField("short_description", e.target.value)}
              placeholder="توضیحات کوتاه..."
            />
          </div>

          <div className="border border-[#1B2944] rounded p-3">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold">رنگ و سایز (واریانت‌ها) + عکس</span>
              <button type="button" onClick={addVariant} className="text-xs text-[#4DA3FF] underline">
                + افزودن واریانت
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right border-collapse">
                <thead>
                  <tr className="border-b border-[#1B2944]">
                    <th className="p-1 text-left">رنگ</th>
                    <th className="p-1 text-left">سایز</th>
                    <th className="p-1 text-left">SKU</th>
                    <th className="p-1 text-left">موجودی</th>
                    <th className="p-1 text-left">عکس واریانت</th>
                    <th className="p-1 text-left">عملیات</th>
                  </tr>
                </thead>
                <tbody>
                  {form.variants.map((v, idx) => (
                    <tr key={idx} className="border-b border-[#2A2C25]">
                      <td className="p-1">
                        <input
                          className="w-full p-1 rounded bg-[#090D18] border border-[#263B61] text-xs"
                          value={v.color} onChange={(e) => setVariantField(idx, "color", e.target.value)}
                        />
                      </td>
                      <td className="p-1">
                        <input
                          className="w-full p-1 rounded bg-[#090D18] border border-[#263B61] text-xs"
                          value={v.size} onChange={(e) => setVariantField(idx, "size", e.target.value)}
                        />
                      </td>
                      <td className="p-1">
                        <input
                          className="w-full p-1 rounded bg-[#090D18] border border-[#263B61] text-xs"
                          value={v.sku} onChange={(e) => setVariantField(idx, "sku", e.target.value)}
                        />
                      </td>
                      <td className="p-1">
                        <input
                          type="number"
                          className="w-full p-1 rounded bg-[#090D18] border border-[#263B61] text-xs"
                          value={v.stock} onChange={(e) => setVariantField(idx, "stock", Number(e.target.value) || 0)}
                        />
                      </td>
                      <td className="p-1">
                        <div className="flex flex-col items-center gap-1">
                          {v.imagePreview ? (
                            <>
                              <Image
                                src={v.imagePreview}
                                alt="preview"
                                width={64}
                                height={64}
                                unoptimized
                                className="w-16 h-16 rounded object-cover border border-[#263B61]"
                              />
                              <button
                                type="button"
                                onClick={() => removeImage(idx)}
                                className="text-xs text-red-400 underline"
                              >
                                حذف عکس
                              </button>
                            </>
                          ) : (
                            <input
                              type="file"
                              accept="image/*"
                              className="w-full p-1 rounded bg-[#090D18] border border-[#263B61] text-xs"
                              onChange={(e) => onImageChange(idx, e)}
                            />
                          )}
                        </div>
                      </td>
                      <td className="p-1 text-left">
                        {form.variants.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeVariant(idx)}
                            className="text-xs text-red-400 underline"
                          >
                            حذف
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <button onClick={() => setForm(null)} className="px-4 py-2 border rounded">انصراف</button>
            <button disabled={busy} onClick={save} className="px-4 py-2 bg-[#4DA3FF] text-[#090D18] rounded font-bold">
              {busy ? "در حال ذخیره..." : "ذخیره محصول"}
            </button>
          </div>
        </div>
      )}

      {/* List */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-right">
          <thead>
            <tr>
              <th className="p-2">تصویر</th>
              <th className="p-2">نام محصول</th>
              <th className="p-2">توضیحات کوتاه</th>
              <th className="p-2">دسته‌بندی</th>
              <th className="p-2">برند</th>
              <th className="p-2">قیمت پایه</th>
              <th className="p-2">وضعیت</th>
              <th className="p-2">تعداد واریانت</th>
              <th className="p-2">عملیات</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const primaryImage = r.variants?.[0]?.images?.[0]?.image_url || r.variants?.[0]?.images?.[0]?.image;
              return (
                <tr key={r.id} className="border-t border-[#1B2944]">
                  <td className="p-2">
                    {primaryImage ? (
                      <Image
                        src={primaryImage}
                        alt=""
                        width={40}
                        height={40}
                        unoptimized
                        className="w-10 h-10 rounded object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded bg-[#1B2944] text-xs flex items-center justify-center">—</div>
                    )}
                  </td>
                  <td className="p-2">{r.name}</td>
                  <td className="p-2 text-[#A7B1C5] truncate max-w-[200px]">{r.short_description || "—"}</td>
                  <td className="p-2">{r.category_name}</td>
                  <td className="p-2">{r.brand_name}</td>
                  <td className="p-2">{r.base_price}</td>
                  <td className="p-2">{labelOf(STATUS_OPTS, r.status)}</td>
                  <td className="p-2">{r.variants?.length ?? "—"}</td>
                  <td className="p-2 whitespace-nowrap">
                    <button
                      onClick={() => openEdit(r.id)}
                      className="p-2 text-[#4DA3FF] text-sm"
                    >
                      ویرایش
                    </button>
                    <button
                      onClick={() => remove(r.id)}
                      className="p-2 text-red-400 text-sm"
                    >
                      حذف
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
