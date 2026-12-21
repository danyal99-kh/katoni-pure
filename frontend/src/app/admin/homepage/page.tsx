"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  addAdminHomeSectionProduct,
  fetchAdminHomeSection,
  fetchAdminHomeSections,
  fetchAdminProducts,
  removeAdminHomeSectionProduct,
  reorderAdminHomeSectionProducts,
  updateAdminHomeSection,
  type AdminHomeSection,
  type AdminHomeSectionProduct,
  type AdminProduct,
} from "@/lib/api/admin";
import { parseApiError } from "@/lib/api-errors";

type SectionForm = {
  title: string;
  subtitle: string;
  is_active: boolean;
  display_limit: number;
  sort_order: number;
  show_view_all: boolean;
};

const STATUS_LABELS: Record<string, string> = {
  draft: "پیش‌نویس",
  published: "منتشر شده",
  inactive: "غیرفعال",
};

function formatNumber(value?: number | null) {
  return Number(value || 0).toLocaleString("fa-IR");
}

export default function AdminHomepagePage() {
  const [sections, setSections] = useState<AdminHomeSection[]>([]);
  const [selectedKey, setSelectedKey] = useState("");
  const [section, setSection] = useState<AdminHomeSection | null>(null);
  const [products, setProducts] = useState<AdminHomeSectionProduct[]>([]);
  const [orders, setOrders] = useState<Record<number, number>>({});
  const [form, setForm] = useState<SectionForm | null>(null);
  const [allProducts, setAllProducts] = useState<AdminProduct[]>([]);
  const [addProductId, setAddProductId] = useState("");
  const [addOrder, setAddOrder] = useState(0);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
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

  const loadSections = useCallback(async () => {
    try {
      const data = await fetchAdminHomeSections();
      setSections(data);
      setSelectedKey((current) => current || data[0]?.key || "");
    } catch (e) {
      fail(e);
    }
  }, []);

  const loadProducts = useCallback(async () => {
    try {
      const data = await fetchAdminProducts({ page_size: 100 });
      setAllProducts(data.results || []);
    } catch {
      setAllProducts([]);
    }
  }, []);

  useEffect(() => {
    loadSections();
    loadProducts();
  }, [loadSections, loadProducts]);

  const loadSection = useCallback(async (key: string) => {
    if (!key) return;
    setBusy(true);
    setError("");
    try {
      const data = await fetchAdminHomeSection(key);
      setSection(data.section);
      setProducts(data.products);
      setForm({
        title: data.section.title,
        subtitle: data.section.subtitle,
        is_active: data.section.is_active,
        display_limit: data.section.display_limit,
        sort_order: data.section.sort_order,
        show_view_all: data.section.show_view_all,
      });
      const nextOrders: Record<number, number> = {};
      data.products.forEach((p, idx) => {
        nextOrders[p.id] = idx + 1;
      });
      setOrders(nextOrders);
      setAddProductId("");
      setAddOrder(data.products.length + 1);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (selectedKey) loadSection(selectedKey);
  }, [selectedKey, loadSection]);

  const selectedListSection = useMemo(
    () => sections.find((s) => s.key === selectedKey) || null,
    [sections, selectedKey]
  );
  const isManual = !!section?.is_manual;

  const availableToAdd = useMemo(() => {
    const existing = new Set(products.map((p) => p.id));
    return allProducts.filter((p) => !existing.has(p.id));
  }, [allProducts, products]);

  const saveSettings = async () => {
    if (!section || !form) return;
    if (!form.title.trim()) {
      setError("عنوان بخش الزامی است.");
      return;
    }
    if (form.display_limit < 1 || form.display_limit > 50) {
      setError("تعداد نمایش باید بین ۱ تا ۵۰ باشد.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await updateAdminHomeSection(section.key, {
        title: form.title.trim(),
        subtitle: form.subtitle.trim(),
        is_active: form.is_active,
        display_limit: form.display_limit,
        sort_order: form.sort_order,
        show_view_all: form.show_view_all,
      });
      setSuccess("تنظیمات بخش ذخیره شد.");
      await loadSections();
      await loadSection(section.key);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const toggleSectionActive = async (item: AdminHomeSection) => {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await updateAdminHomeSection(item.key, { is_active: !item.is_active });
      await loadSections();
      if (item.key === selectedKey) {
        await loadSection(item.key);
      }
      setSuccess(
        !item.is_active ? "بخش در صفحه اصلی فعال شد." : "بخش در صفحه اصلی غیرفعال شد."
      );
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const saveOrder = async () => {
    if (!section) return;
    const items = products.map((p, idx) => ({
      product_id: p.id,
      sort_order: Math.max(0, Math.floor(orders[p.id] ?? idx + 1)),
    }));
    const unique = new Set(items.map((i) => i.sort_order));
    if (unique.size !== items.length) {
      setError("ترتیب نمایش هر محصول باید یکتا باشد.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await reorderAdminHomeSectionProducts(section.key, items);
      setSuccess("ترتیب نمایش دستی ذخیره شد.");
      await loadSection(section.key);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const removeProduct = async (productId: number) => {
    if (!section) return;
    if (!confirm("این محصول از این بخش حذف شود؟ محصول و جایگاه‌های دیگر آن حفظ می‌شوند.")) {
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await removeAdminHomeSectionProduct(section.key, productId);
      setSuccess("محصول از این بخش حذف شد.");
      await loadSections();
      await loadSection(section.key);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const addProduct = async () => {
    if (!section) return;
    const id = Number(addProductId);
    if (!id) {
      setError("محصول مورد نظر را انتخاب کنید.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await addAdminHomeSectionProduct(
        section.key,
        id,
        isManual ? Math.max(0, Math.floor(addOrder) || 0) : 0
      );
      setSuccess("محصول به این بخش اضافه شد.");
      await loadSections();
      await loadSection(section.key);
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 mb-10">
      <div>
        <h1 className="text-xl font-bold">مدیریت بخش‌های صفحه اصلی</h1>
        <p className="text-sm text-[#C8D2E1] mt-1">
          عنوان، توضیح، فعال/غیرفعال بودن، تعداد نمایش و ترتیب بخش‌ها را مدیریت کنید و
          محصولات هر بخش را جابه‌جا یا از همان بخش حذف کنید.
        </p>
      </div>

      {error && (
        <p className="p-3 rounded bg-[#44536D]/30 text-sm text-right">{error}</p>
      )}
      {success && (
        <p className="p-3 rounded bg-emerald-900/40 border border-emerald-700/40 text-sm text-right">
          {success}
        </p>
      )}

      <div className="grid lg:grid-cols-[300px_1fr] gap-4 items-start">
        <div className="space-y-2">
          {sections.map((item) => (
            <div
              key={item.key}
              role="button"
              tabIndex={0}
              onClick={() => setSelectedKey(item.key)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") setSelectedKey(item.key);
              }}
              className={`w-full text-right cursor-pointer rounded-xl border p-3 transition ${
                selectedKey === item.key
                  ? "border-[#4DA3FF] bg-[#4DA3FF]/10"
                  : "border-[#2B3544] bg-[#2B3544]/60 hover:border-[#44536D]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">{item.title}</span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded ${
                    item.is_active
                      ? "bg-emerald-900/50 text-emerald-200"
                      : "bg-[#44536D]/40 text-[#FFFFFF]/85"
                  }`}
                >
                  {item.is_active ? "فعال" : "غیرفعال"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[10px] text-[#C8D2E1]">
                <span>{item.is_manual ? "چینش دستی" : "چینش خودکار"}</span>
                <span>•</span>
                <span>سقف نمایش: {formatNumber(item.display_limit)}</span>
                <span>•</span>
                <span>محصولات: {formatNumber(item.product_count)}</span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleSectionActive(item);
                }}
                className="mt-2 text-[11px] text-[#4DA3FF] underline disabled:opacity-50"
              >
                {item.is_active ? "غیرفعال‌سازی در صفحه اصلی" : "فعال‌سازی در صفحه اصلی"}
              </button>
            </div>
          ))}
          {sections.length === 0 && (
            <p className="text-sm text-[#C8D2E1]">در حال دریافت بخش‌ها...</p>
          )}
        </div>

        <div className="space-y-4 min-w-0">
          {section && form && (
            <>
              <div className="bg-[#2B3544] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-bold">تنظیمات بخش: {section.title}</h2>
                    <p className="text-xs text-[#C8D2E1] mt-1">
                      کلید: {section.key} —{" "}
                      {section.is_manual
                        ? "مرتب‌سازی دستی توسط مدیر"
                        : "مرتب‌سازی خودکار بر اساس معیار واقعی"}
                    </p>
                  </div>
                  {selectedListSection && (
                    <span className="text-xs text-[#C8D2E1]">
                      {selectedListSection.is_active
                        ? "نمایش در صفحه اصلی: فعال"
                        : "نمایش در صفحه اصلی: غیرفعال"}
                    </span>
                  )}
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-medium block mb-1">عنوان بخش</label>
                    <input
                      className="w-full p-2 rounded bg-[#1D2430] border border-[#44536D] text-sm"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">توضیح کوتاه</label>
                    <input
                      className="w-full p-2 rounded bg-[#1D2430] border border-[#44536D] text-sm"
                      value={form.subtitle}
                      onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">تعداد نمایش (سقف)</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      className="w-full p-2 rounded bg-[#1D2430] border border-[#44536D] text-sm"
                      value={form.display_limit}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          display_limit: Number(e.target.value) || 1,
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium block mb-1">ترتیب بخش در صفحه اصلی</label>
                    <input
                      type="number"
                      min={0}
                      className="w-full p-2 rounded bg-[#1D2430] border border-[#44536D] text-sm"
                      value={form.sort_order}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          sort_order: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      className="accent-[#4DA3FF]"
                      checked={form.is_active}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.checked })
                      }
                    />
                    فعال در صفحه اصلی
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      className="accent-[#4DA3FF]"
                      checked={form.show_view_all}
                      onChange={(e) =>
                        setForm({ ...form, show_view_all: e.target.checked })
                      }
                    />
                    نمایش لینک «مشاهده همه»
                  </label>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={saveSettings}
                    className="px-4 py-2 bg-[#4DA3FF] text-[#0F1724] rounded font-bold text-sm disabled:opacity-50"
                  >
                    ذخیره تنظیمات بخش
                  </button>
                </div>
              </div>

              <div className="bg-[#2B3544] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-bold">
                    محصولات این بخش ({formatNumber(products.length)})
                  </h2>
                  {isManual && products.length > 1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={saveOrder}
                      className="px-3 py-1.5 bg-[#4DA3FF] text-[#0F1724] rounded text-xs font-bold disabled:opacity-50"
                    >
                      ذخیره ترتیب نمایش دستی
                    </button>
                  )}
                </div>
                <p className="text-xs text-[#C8D2E1]">
                  {isManual
                    ? "عدد کوچک‌تر زودتر نمایش داده می‌شود. ترتیب باید برای هر محصول یکتا باشد."
                    : "ترتیب محصولات این بخش به‌صورت خودکار بر اساس معیار واقعی محاسبه می‌شود."}{" "}
                  فقط محصولات «منتشر شده» با دسته‌بندی و برند فعال در سایت عمومی نمایش داده
                  می‌شوند.
                </p>

                {products.length === 0 ? (
                  <p className="text-sm text-[#C8D2E1] py-4">
                    هنوز محصولی به این بخش اضافه نشده است. از فرم پایین محصول اضافه کنید یا
                    از فرم محصولات گزینه این بخش را فعال کنید.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-right min-w-[760px]">
                      <thead>
                        <tr className="text-xs text-[#C8D2E1] border-b border-[#3C4A60]">
                          <th className="p-2">محصول</th>
                          <th className="p-2">وضعیت</th>
                          <th className="p-2">قیمت نهایی</th>
                          <th className="p-2">موجودی</th>
                          <th className="p-2">فروش واقعی</th>
                          <th className="p-2">علاقه‌مندی</th>
                          <th className="p-2">جایگاه‌ها</th>
                          {isManual && <th className="p-2">ترتیب دستی</th>}
                          <th className="p-2">عملیات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((p) => (
                          <tr key={p.id} className="border-b border-[#3C4A60]">
                            <td className="p-2">
                              <div className="font-medium">{p.name}</div>
                              <div className="text-[10px] text-[#C8D2E1]">{p.slug}</div>
                            </td>
                            <td className="p-2 text-xs">
                              {STATUS_LABELS[p.status] || p.status}
                            </td>
                            <td className="p-2 text-xs">
                              {formatNumber(p.final_price ?? p.base_price)} تومان
                              {p.is_discounted && p.discount_percent ? (
                                <span className="block text-[10px] text-[#4DA3FF]">
                                  {formatNumber(p.discount_percent)}٪ تخفیف
                                </span>
                              ) : null}
                            </td>
                            <td className="p-2 text-xs">
                              {p.in_stock === false
                                ? "ناموجود"
                                : formatNumber(p.available_stock)}
                            </td>
                            <td className="p-2 text-xs">{formatNumber(p.sales_count)}</td>
                            <td className="p-2 text-xs">{formatNumber(p.favorite_count)}</td>
                            <td className="p-2">
                              <div className="flex flex-wrap gap-1">
                                {(p.placements || []).map((pl) => (
                                  <span
                                    key={pl.section}
                                    className={`text-[10px] px-1.5 py-0.5 rounded ${
                                      pl.section === section.key
                                        ? "bg-[#4DA3FF] text-[#0F1724]"
                                        : "bg-[#1D2430] border border-[#44536D]"
                                    }`}
                                  >
                                    {pl.section_label || pl.section}
                                  </span>
                                ))}
                              </div>
                            </td>
                            {isManual && (
                              <td className="p-2">
                                <input
                                  type="number"
                                  min={0}
                                  className="w-20 p-1 rounded bg-[#1D2430] border border-[#44536D] text-xs"
                                  value={orders[p.id] ?? 0}
                                  onChange={(e) =>
                                    setOrders({
                                      ...orders,
                                      [p.id]: Math.max(0, Number(e.target.value) || 0),
                                    })
                                  }
                                />
                              </td>
                            )}
                            <td className="p-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => removeProduct(p.id)}
                                className="text-xs text-red-400 underline disabled:opacity-50"
                              >
                                حذف از این بخش
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="bg-[#2B3544] rounded-xl p-4 space-y-3">
                <h2 className="font-bold">افزودن محصول به این بخش</h2>
                <div className="grid md:grid-cols-[1fr_140px_auto] gap-3 items-end">
                  <div>
                    <label className="text-xs font-medium block mb-1">انتخاب محصول</label>
                    <select
                      className="w-full p-2 rounded bg-[#1D2430] border border-[#44536D] text-sm"
                      value={addProductId}
                      onChange={(e) => setAddProductId(e.target.value)}
                    >
                      <option value="">— انتخاب کنید —</option>
                      {availableToAdd.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({STATUS_LABELS[p.status] || p.status})
                        </option>
                      ))}
                    </select>
                  </div>
                  {isManual && (
                    <div>
                      <label className="text-xs font-medium block mb-1">ترتیب نمایش</label>
                      <input
                        type="number"
                        min={0}
                        className="w-full p-2 rounded bg-[#1D2430] border border-[#44536D] text-sm"
                        value={addOrder}
                        onChange={(e) =>
                          setAddOrder(Math.max(0, Number(e.target.value) || 0))
                        }
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={busy || !addProductId}
                    onClick={addProduct}
                    className="px-4 py-2 bg-[#4DA3FF] text-[#0F1724] rounded font-bold text-sm disabled:opacity-50"
                  >
                    افزودن به بخش
                  </button>
                </div>
                <p className="text-[11px] text-[#C8D2E1]">
                  افزودن یا حذف از این بخش فقط جایگاه همین بخش را تغییر می‌دهد و محصول یا
                  جایگاه‌های آن در سایر بخش‌ها حذف نمی‌شود.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
