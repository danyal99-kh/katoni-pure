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
import NumberInput, {
  parseIntegerInput,
  toInputValue,
} from "@/components/admin/NumberInput";

type SectionForm = {
  title: string;
  subtitle: string;
  is_active: boolean;
  display_limit: string;
  sort_order: string;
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
  const [orders, setOrders] = useState<Record<number, string>>({});
  const [form, setForm] = useState<SectionForm | null>(null);
  const [allProducts, setAllProducts] = useState<AdminProduct[]>([]);
  const [addProductId, setAddProductId] = useState("");
  const [addOrder, setAddOrder] = useState("");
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
        display_limit: toInputValue(data.section.display_limit),
        sort_order: toInputValue(data.section.sort_order),
        show_view_all: data.section.show_view_all,
      });
      const nextOrders: Record<number, string> = {};
      data.products.forEach((p, idx) => {
        nextOrders[p.id] = String(idx + 1);
      });
      setOrders(nextOrders);
      setAddProductId("");
      setAddOrder("");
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
    const displayLimit = parseIntegerInput(form.display_limit);
    if (displayLimit === null) {
      setError("تعداد نمایش الزامی است.");
      return;
    }
    if (Number.isNaN(displayLimit) || displayLimit < 1 || displayLimit > 50) {
      setError("تعداد نمایش باید بین ۱ تا ۵۰ باشد.");
      return;
    }
    const sortOrder = parseIntegerInput(form.sort_order);
    if (sortOrder !== null && (Number.isNaN(sortOrder) || sortOrder < 0)) {
      setError("ترتیب بخش باید عدد صحیح نامنفی باشد.");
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
        display_limit: displayLimit,
        sort_order: sortOrder ?? 0,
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
    const items: { product_id: number; sort_order: number }[] = [];
    for (const p of products) {
      const order = parseIntegerInput(orders[p.id]);
      if (order === null) {
        setError("ترتیب نمایش همه محصولات را وارد کنید.");
        return;
      }
      if (Number.isNaN(order) || order < 0) {
        setError("ترتیب نمایش باید عدد صحیح نامنفی باشد.");
        return;
      }
      items.push({ product_id: p.id, sort_order: order });
    }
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
    let sortOrder = 0;
    if (isManual) {
      const parsedOrder = parseIntegerInput(addOrder);
      if (parsedOrder !== null && (Number.isNaN(parsedOrder) || parsedOrder < 0)) {
        setError("ترتیب نمایش باید عدد صحیح نامنفی باشد.");
        return;
      }
      sortOrder = parsedOrder ?? 0;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await addAdminHomeSectionProduct(section.key, id, sortOrder);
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
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">مدیریت بخش‌های صفحه اصلی</h1>
          <p className="kp-admin-subtitle">
            عنوان، توضیح، فعال/غیرفعال بودن، تعداد نمایش و ترتیب بخش‌ها را مدیریت کنید و
            محصولات هر بخش را جابه‌جا یا از همان بخش حذف کنید.
          </p>
        </div>
      </div>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">{error}</div>
      )}
      {success && (
        <div className="kp-admin-alert kp-admin-alert-success" role="status">{success}</div>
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
              className={`w-full cursor-pointer rounded-xl border p-3 text-right transition ${
                selectedKey === item.key
                  ? "border-[#4DA3FF] bg-[#4DA3FF]/10"
                  : "border-[rgba(200,210,225,0.18)] bg-[#2B3544]/60 hover:border-[#4DA3FF]/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-[#FFFFFF]">{item.title}</span>
                <span className={`kp-admin-badge ${item.is_active ? "is-success" : "is-muted"}`}>
                  {item.is_active ? "فعال" : "غیرفعال"}
                </span>
              </div>
              <div className="mt-2 flex flex-wrap gap-2 text-[11.5px] leading-6 text-[#C8D2E1]">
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
                className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm mt-2"
              >
                {item.is_active ? "غیرفعال‌سازی در صفحه اصلی" : "فعال‌سازی در صفحه اصلی"}
              </button>
            </div>
          ))}
          {sections.length === 0 && (
            <p className="kp-admin-hint">در حال دریافت بخش‌ها...</p>
          )}
        </div>

        <div className="space-y-4 min-w-0">
          {section && form && (
            <>
              <div className="kp-admin-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="kp-admin-section-title">تنظیمات بخش: {section.title}</h2>
                    <p className="kp-admin-hint">
                      کلید: {section.key} —{" "}
                      {section.is_manual
                        ? "مرتب‌سازی دستی توسط مدیر"
                        : "مرتب‌سازی خودکار بر اساس معیار واقعی"}
                    </p>
                  </div>
                  {selectedListSection && (
                    <span className="kp-admin-hint">
                      {selectedListSection.is_active
                        ? "نمایش در صفحه اصلی: فعال"
                        : "نمایش در صفحه اصلی: غیرفعال"}
                    </span>
                  )}
                </div>

                <div className="kp-admin-grid kp-admin-grid-2">
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">عنوان بخش</span>
                    <input
                      className="kp-admin-input"
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                  </label>
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">توضیح کوتاه</span>
                    <input
                      className="kp-admin-input"
                      value={form.subtitle}
                      onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    />
                  </label>
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">تعداد نمایش (سقف)</span>
                    <NumberInput
                      min={1}
                      max={50}
                      value={form.display_limit}
                      onValueChange={(value) =>
                        setForm({ ...form, display_limit: value })
                      }
                      placeholder=""
                    />
                  </label>
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">ترتیب بخش در صفحه اصلی</span>
                    <NumberInput
                      min={0}
                      value={form.sort_order}
                      onValueChange={(value) =>
                        setForm({ ...form, sort_order: value })
                      }
                      placeholder=""
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                    <input
                      type="checkbox"
                      className="kp-admin-input"
                      checked={form.is_active}
                      onChange={(e) =>
                        setForm({ ...form, is_active: e.target.checked })
                      }
                    />
                    فعال در صفحه اصلی
                  </label>
                  <label className="flex items-center gap-2 text-[12px] font-medium text-[#E7ECF4]">
                    <input
                      type="checkbox"
                      className="kp-admin-input"
                      checked={form.show_view_all}
                      onChange={(e) =>
                        setForm({ ...form, show_view_all: e.target.checked })
                      }
                    />
                    نمایش لینک «مشاهده همه»
                  </label>
                </div>
                <div className="kp-admin-form-actions !border-0 !pt-0">
                  <span />
                  <button
                    type="button"
                    disabled={busy}
                    onClick={saveSettings}
                    className="kp-admin-btn kp-admin-btn-primary"
                  >
                    ذخیره تنظیمات بخش
                  </button>
                </div>
              </div>

              <div className="kp-admin-card space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="kp-admin-section-title !mb-0">
                    محصولات این بخش ({formatNumber(products.length)})
                  </h2>
                  {isManual && products.length > 1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={saveOrder}
                      className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-sm"
                    >
                      ذخیره ترتیب نمایش دستی
                    </button>
                  )}
                </div>
                <p className="kp-admin-hint">
                  {isManual
                    ? "عدد کوچک‌تر زودتر نمایش داده می‌شود. ترتیب باید برای هر محصول یکتا باشد."
                    : "ترتیب محصولات این بخش به‌صورت خودکار بر اساس معیار واقعی محاسبه می‌شود."}{" "}
                  فقط محصولات «منتشر شده» با دسته‌بندی و برند فعال در سایت عمومی نمایش داده
                  می‌شوند.
                </p>

                {products.length === 0 ? (
                  <p className="kp-admin-empty">
                    هنوز محصولی به این بخش اضافه نشده است. از فرم پایین محصول اضافه کنید یا
                    از فرم محصولات گزینه این بخش را فعال کنید.
                  </p>
                ) : (
                  <div className="kp-admin-table-wrap rounded-xl border border-[rgba(200,210,225,0.18)]">
                    <table className="kp-admin-table !min-w-[760px]">
                      <thead>
                        <tr>
                          <th>محصول</th>
                          <th>وضعیت</th>
                          <th>قیمت نهایی</th>
                          <th>موجودی</th>
                          <th>فروش واقعی</th>
                          <th>علاقه‌مندی</th>
                          <th>جایگاه‌ها</th>
                          {isManual && <th>ترتیب دستی</th>}
                          <th>عملیات</th>
                        </tr>
                      </thead>
                      <tbody>
                        {products.map((p) => (
                          <tr key={p.id}>
                            <td>
                              <div className="kp-admin-cell-main">{p.name}</div>
                              <div className="kp-admin-cell-sub" dir="ltr">{p.slug}</div>
                            </td>
                            <td>
                              <span className={`kp-admin-badge ${
                                p.status === "published"
                                  ? "is-success"
                                  : p.status === "draft"
                                  ? "is-muted"
                                  : "is-danger"
                              }`}>
                                {STATUS_LABELS[p.status] || p.status}
                              </span>
                            </td>
                            <td>
                              {formatNumber(p.final_price ?? p.base_price)} تومان
                              {p.is_discounted && p.discount_percent ? (
                                <span className="block text-[11px] text-[#4DA3FF]">
                                  {formatNumber(p.discount_percent)}٪ تخفیف
                                </span>
                              ) : null}
                            </td>
                            <td>
                              {p.in_stock === false
                                ? "ناموجود"
                                : formatNumber(p.available_stock)}
                            </td>
                            <td>{formatNumber(p.sales_count)}</td>
                            <td>{formatNumber(p.favorite_count)}</td>
                            <td>
                              <div className="flex flex-wrap gap-1">
                                {(p.placements || []).map((pl) => (
                                  <span
                                    key={pl.section}
                                    className={`kp-admin-badge ${
                                      pl.section === section.key ? "is-info" : "is-muted"
                                    }`}
                                  >
                                    {pl.section_label || pl.section}
                                  </span>
                                ))}
                              </div>
                            </td>
                            {isManual && (
                              <td>
                                <NumberInput
                                  min={0}
                                  className="kp-admin-input !w-20 !min-h-[34px] !px-2 !py-1"
                                  value={orders[p.id] ?? ""}
                                  onValueChange={(value) =>
                                    setOrders({
                                      ...orders,
                                      [p.id]: value,
                                    })
                                  }
                                  placeholder=""
                                />
                              </td>
                            )}
                            <td>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => removeProduct(p.id)}
                                className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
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

              <div className="kp-admin-card space-y-4">
                <h2 className="kp-admin-section-title !mb-0">افزودن محصول به این بخش</h2>
                <div className="grid items-end gap-3 md:grid-cols-[1fr_140px_auto]">
                  <label className="kp-admin-field">
                    <span className="kp-admin-label">انتخاب محصول</span>
                    <select
                      className="kp-admin-input"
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
                  </label>
                  {isManual && (
                    <label className="kp-admin-field">
                      <span className="kp-admin-label">ترتیب نمایش</span>
                      <NumberInput
                        min={0}
                        value={addOrder}
                        onValueChange={setAddOrder}
                        placeholder=""
                      />
                    </label>
                  )}
                  <button
                    type="button"
                    disabled={busy || !addProductId}
                    onClick={addProduct}
                    className="kp-admin-btn kp-admin-btn-primary"
                  >
                    افزودن به بخش
                  </button>
                </div>
                <p className="kp-admin-hint">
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
