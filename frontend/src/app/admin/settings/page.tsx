"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, AlertCircle, Save } from "lucide-react";
import { fetchAdminSettings, updateAdminSettings, type StoreSettings } from "@/lib/api/admin";
import { firstErrorMessage, parseApiError } from "@/lib/api-errors";
import NumberInput, {
  parseIntegerInput,
  toInputValue,
} from "@/components/admin/NumberInput";

type SettingsForm = Omit<StoreSettings, "shipping_cost" | "free_shipping_threshold"> & {
  shipping_cost: string;
  free_shipping_threshold: string;
};

const EMPTY: SettingsForm = {
  store_name: "KATONI PURE",
  phone: "",
  email: "",
  address: "",
  instagram: "",
  telegram: "",
  whatsapp: "",
  shipping_cost: "",
  free_shipping_threshold: "",
  announcement: "",
  support_hours: "",
  shipping_methods: "",
  delivery_time: "",
  about_content: "",
  terms_content: "",
  privacy_content: "",
  shipping_policy_content: "",
  return_policy_content: "",
  size_guide_content: "",
  size_chart: [],
  faq_items: [],
  card_payment_enabled: false,
  card_payment_account_name: "",
  card_payment_bank_name: "",
  card_payment_card_number: "",
  card_payment_instructions: "",
};

const box = "kp-admin-input";
const contentBox = "kp-admin-input";

const CONTENT_FIELDS: Array<{
  key: keyof StoreSettings;
  label: string;
  hint: string;
}> = [
  {
    key: "about_content",
    label: "متن صفحه درباره ما",
    hint: "اختیاری؛ اگر خالی بماند متن پیش‌فرض صفحه درباره ما نمایش داده می‌شود.",
  },
  {
    key: "terms_content",
    label: "متن قوانین و مقررات",
    hint: 'برای تیتر از "## عنوان" و برای هر مورد از "- متن" در ابتدای خط استفاده کنید. خالی یعنی متن پیش‌فرض.',
  },
  {
    key: "privacy_content",
    label: "متن حریم خصوصی",
    hint: 'با همان قالب: "## عنوان" برای تیتر و "- متن" برای موارد فهرست. خالی یعنی متن پیش‌فرض.',
  },
  {
    key: "shipping_policy_content",
    label: "متن شرایط ارسال سفارش",
    hint: 'با همان قالب: "## عنوان" و "- متن". هزینه و سقف ارسال رایگان به‌صورت خودکار از فیلدهای بالا نمایش داده می‌شود.',
  },
  {
    key: "return_policy_content",
    label: "متن شرایط تعویض و مرجوعی",
    hint: 'با همان قالب: "## عنوان" و "- متن". خالی یعنی متن پیش‌فرض.',
  },
  {
    key: "size_guide_content",
    label: "متن راهنمای انتخاب سایز",
    hint: 'با همان قالب: "## عنوان" و "- متن". جدول سایزبندی از بخش پایین همین صفحه مدیریت می‌شود. خالی یعنی متن پیش‌فرض.',
  },
];

export default function AdminSettings() {
  const [form, setForm] = useState<SettingsForm>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetchAdminSettings()
      .then((data) =>
        setForm({
          ...EMPTY,
          ...data,
          shipping_cost: toInputValue(data.shipping_cost),
          free_shipping_threshold: toInputValue(data.free_shipping_threshold),
          size_chart: Array.isArray(data.size_chart) ? data.size_chart : [],
          faq_items: Array.isArray(data.faq_items) ? data.faq_items : [],
        })
      )
      .catch((e: unknown) =>
        setError(
          firstErrorMessage(parseApiError(e).response?.data) ||
            "خطا در دریافت تنظیمات"
        )
      )
      .finally(() => setLoading(false));
  }, []);

  const set = (key: keyof SettingsForm, value: string | number | boolean) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const setFaq = (index: number, field: "question" | "answer", value: string) =>
    setForm((prev) => ({
      ...prev,
      faq_items: prev.faq_items.map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));

  const addFaq = () =>
    setForm((prev) => ({ ...prev, faq_items: [...prev.faq_items, { question: "", answer: "" }] }));

  const removeFaq = (index: number) =>
    setForm((prev) => ({ ...prev, faq_items: prev.faq_items.filter((_, i) => i !== index) }));

  const setChart = (
    index: number,
    field: "size" | "foot_length_cm" | "note",
    value: string
  ) =>
    setForm((prev) => ({
      ...prev,
      size_chart: prev.size_chart.map((item, i) =>
        i === index ? { ...item, [field]: value } : item
      ),
    }));

  const addChartRow = () =>
    setForm((prev) => ({
      ...prev,
      size_chart: [...prev.size_chart, { size: "", foot_length_cm: "", note: "" }],
    }));

  const removeChartRow = (index: number) =>
    setForm((prev) => ({
      ...prev,
      size_chart: prev.size_chart.filter((_, i) => i !== index),
    }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setMessage("");
    const shippingCost = parseIntegerInput(form.shipping_cost);
    if (shippingCost !== null && (Number.isNaN(shippingCost) || shippingCost < 0)) {
      setError("هزینه ارسال باید عدد صحیح نامنفی باشد.");
      return;
    }
    const freeShippingThreshold = parseIntegerInput(form.free_shipping_threshold);
    if (
      freeShippingThreshold !== null &&
      (Number.isNaN(freeShippingThreshold) || freeShippingThreshold < 0)
    ) {
      setError("سقف ارسال رایگان باید عدد صحیح نامنفی باشد.");
      return;
    }
    const normalizedCardNumber = form.card_payment_card_number
      .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
      .replace(/[\s-]/g, "");
    if (form.card_payment_enabled) {
      if (
        !form.card_payment_account_name.trim() ||
        !form.card_payment_bank_name.trim()
      ) {
        setError("برای فعال‌سازی پرداخت کارت‌به‌کارت، نام صاحب حساب و نام بانک الزامی است.");
        return;
      }
      if (!/^\d{16}$/.test(normalizedCardNumber)) {
        setError("شماره کارت باید ۱۶ رقم باشد.");
        return;
      }
    } else if (
      form.card_payment_card_number.trim() &&
      !/^\d{16}$/.test(normalizedCardNumber)
    ) {
      setError("شماره کارت باید ۱۶ رقم باشد.");
      return;
    }
    setSaving(true);
    try {
      const cleanedFaq = form.faq_items.filter(
        (item) => item.question.trim() || item.answer.trim()
      );
      const cleanedChart = form.size_chart.filter(
        (item) => item.size.trim() || item.foot_length_cm.trim() || item.note.trim()
      );
      const updated = await updateAdminSettings({
        ...form,
        card_payment_card_number: normalizedCardNumber,
        size_chart: cleanedChart,
        faq_items: cleanedFaq,
        shipping_cost: shippingCost ?? 0,
        free_shipping_threshold: freeShippingThreshold ?? 0,
      });
      setForm({
        ...EMPTY,
        ...updated,
        shipping_cost: toInputValue(updated.shipping_cost),
        free_shipping_threshold: toInputValue(updated.free_shipping_threshold),
        size_chart: Array.isArray(updated.size_chart) ? updated.size_chart : [],
        faq_items: Array.isArray(updated.faq_items) ? updated.faq_items : [],
      });
      setMessage("تنظیمات با موفقیت ذخیره شد.");
    } catch (err: unknown) {
      const data = parseApiError(err).response?.data;
      const record =
        typeof data === "object" && data !== null
          ? (data as Record<string, unknown>)
          : null;
      const raw = record?.error ?? data;
      setError(
        typeof raw === "string"
          ? raw
          : JSON.stringify(raw || "خطا در ذخیره تنظیمات")
      );
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="kp-admin-card kp-admin-hint">در حال بارگذاری تنظیمات...</div>;
  }

  const missingFields = [
    !form.phone && "تلفن",
    !form.email && "ایمیل",
    !form.address && "نشانی",
    !form.support_hours && "ساعات پاسخگویی",
    !form.shipping_methods.trim() && "روش‌های ارسال",
    !form.delivery_time && "زمان تقریبی تحویل",
    !form.instagram && !form.telegram && !form.whatsapp && "شبکه‌های اجتماعی",
  ].filter(Boolean) as string[];

  return (
    <form onSubmit={save} className="kp-admin-page max-w-5xl">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">تنظیمات فروشگاه</h1>
          <p className="kp-admin-subtitle">
            اطلاعات تماس، ارسال، متون صفحات و محتوای راهنمای سایز و سوالات متداول.
          </p>
        </div>
      </div>
      {error && <div className="kp-admin-alert kp-admin-alert-error" role="alert">{error}</div>}
      {message && <div className="kp-admin-alert kp-admin-alert-success" role="status">{message}</div>}

      {missingFields.length > 0 && (
        <div className="kp-admin-alert kp-admin-alert-info">
          <AlertCircle size={16} className="mt-1 shrink-0 text-[#4DA3FF]" />
          <p className="leading-7">
            موارد زیر هنوز تکمیل نشده و در صفحات عمومی به‌صورت «هنوز ثبت نشده» نمایش داده می‌شوند:{" "}
            <b className="text-white">{missingFields.join("، ")}</b>
          </p>
        </div>
      )}

      <section className="kp-admin-card space-y-4">
        <h2 className="kp-admin-section-title !mb-0 !text-[#4DA3FF]">اطلاعات عمومی و تماس</h2>
        <div className="kp-admin-grid kp-admin-grid-2">
          <label className="kp-admin-field">
            <span className="kp-admin-label">نام فروشگاه</span>
            <input
              className={box}
              value={form.store_name}
              onChange={(e) => set("store_name", e.target.value)}
              required
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">تلفن</span>
            <input
              className={box}
              dir="ltr"
              placeholder="مثلاً 02100000000"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">ایمیل پشتیبانی</span>
            <input
              className={box}
              dir="ltr"
              type="email"
              placeholder="support@example.com"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">ساعات پاسخگویی</span>
            <input
              className={box}
              placeholder="مثلاً شنبه تا پنجشنبه ۹ تا ۱۸"
              value={form.support_hours}
              onChange={(e) => set("support_hours", e.target.value)}
            />
          </label>
          <label className="kp-admin-field md:col-span-2">
            <span className="kp-admin-label">نشانی فروشگاه</span>
            <textarea
              className={box}
              rows={2}
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">اینستاگرام</span>
            <input
              className={box}
              dir="ltr"
              value={form.instagram}
              onChange={(e) => set("instagram", e.target.value)}
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">تلگرام</span>
            <input
              className={box}
              dir="ltr"
              value={form.telegram}
              onChange={(e) => set("telegram", e.target.value)}
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">واتساپ</span>
            <input
              className={box}
              dir="ltr"
              value={form.whatsapp}
              onChange={(e) => set("whatsapp", e.target.value)}
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">متن نوار اعلان</span>
            <input
              className={box}
              value={form.announcement}
              onChange={(e) => set("announcement", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="kp-admin-card space-y-4">
        <h2 className="kp-admin-section-title !mb-0 !text-[#4DA3FF]">ارسال و پرداخت</h2>
        <div className="kp-admin-grid kp-admin-grid-2">
          <label className="kp-admin-field">
            <span className="kp-admin-label">هزینه ارسال (تومان)</span>
            <NumberInput
              min={0}
              value={form.shipping_cost}
              onValueChange={(value) => set("shipping_cost", value)}
              placeholder=""
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">سقف ارسال رایگان (تومان)</span>
            <NumberInput
              min={0}
              value={form.free_shipping_threshold}
              onValueChange={(value) => set("free_shipping_threshold", value)}
              placeholder=""
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">زمان تقریبی تحویل</span>
            <input
              className={box}
              placeholder="مثلاً ۲ تا ۴ روز کاری پس از ارسال"
              value={form.delivery_time}
              onChange={(e) => set("delivery_time", e.target.value)}
            />
          </label>
          <label className="kp-admin-field md:col-span-2">
            <span className="kp-admin-label">روش‌های ارسال (هر روش در یک خط)</span>
            <textarea
              className={box}
              rows={3}
              placeholder="در صورت خالی بودن، اطلاعاتی به‌عنوان روش ارسال منتشر نمی‌شود."
              value={form.shipping_methods}
              onChange={(e) => set("shipping_methods", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="kp-admin-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="kp-admin-section-title !mb-0 !text-[#4DA3FF]">پرداخت کارت‌به‌کارت</h2>
            <p className="kp-admin-hint mt-1">
              در صورت فعال‌سازی، روش پرداخت کارت‌به‌کارت با اطلاعات زیر در صفحه پرداخت سایت نمایش
              داده می‌شود و تایید رسید فقط از پنل مدیریت انجام می‌شود.
            </p>
          </div>
          <span
            className={`kp-admin-badge ${
              form.card_payment_enabled ? "is-success" : "is-muted"
            }`}
          >
            {form.card_payment_enabled ? "فعال" : "غیرفعال"}
          </span>
        </div>
        <label className="kp-admin-toggle">
          <input
            type="checkbox"
            checked={form.card_payment_enabled}
            onChange={(e) => set("card_payment_enabled", e.target.checked)}
          />
          <span>
            <b>پرداخت کارت‌به‌کارت فعال باشد</b>
            <small>
              مشتری می‌تواند پس از واریز، مبلغ و تصویر رسید را ثبت کند؛ سفارش پس از تایید مدیر
              پرداخت‌شده می‌شود.
            </small>
          </span>
        </label>
        <div className="kp-admin-grid kp-admin-grid-2">
          <label className="kp-admin-field">
            <span className="kp-admin-label">نام صاحب حساب</span>
            <input
              className={box}
              placeholder="مثلاً نام و نام خانوادگی صاحب کارت"
              value={form.card_payment_account_name}
              onChange={(e) => set("card_payment_account_name", e.target.value)}
            />
          </label>
          <label className="kp-admin-field">
            <span className="kp-admin-label">نام بانک</span>
            <input
              className={box}
              placeholder="مثلاً بانک ملت"
              value={form.card_payment_bank_name}
              onChange={(e) => set("card_payment_bank_name", e.target.value)}
            />
          </label>
          <label className="kp-admin-field md:col-span-2">
            <span className="kp-admin-label">شماره کارت (۱۶ رقم)</span>
            <input
              className={box}
              dir="ltr"
              inputMode="numeric"
              placeholder="6104337812345678"
              value={form.card_payment_card_number}
              onChange={(e) => set("card_payment_card_number", e.target.value)}
            />
          </label>
          <label className="kp-admin-field md:col-span-2">
            <span className="kp-admin-label">راهنمای پرداخت برای مشتری (اختیاری)</span>
            <textarea
              className={box}
              rows={3}
              placeholder="مثلاً لطفاً مبلغ دقیق سفارش را واریز و تصویر رسید را بارگذاری کنید."
              value={form.card_payment_instructions}
              onChange={(e) => set("card_payment_instructions", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="kp-admin-card space-y-4">
        <h2 className="kp-admin-section-title !mb-0 !text-[#4DA3FF]">متن صفحات اطلاعاتی و حقوقی</h2>
        <div className="space-y-4">
          {CONTENT_FIELDS.map((field) => (
            <label key={field.key} className="kp-admin-field">
              <span className="kp-admin-label">{field.label}</span>
              <span className="kp-admin-hint">{field.hint}</span>
              <textarea
                className={contentBox}
                dir="rtl"
                value={String(form[field.key] ?? "")}
                onChange={(e) => set(field.key, e.target.value)}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="kp-admin-card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="kp-admin-section-title !mb-0 !text-[#4DA3FF]">جدول راهنمای سایزبندی</h2>
            <p className="kp-admin-hint mt-1">
              مقادیر این جدول باید بر اساس جدول رسمی برند یا بررسی دقیق محصولات وارد شود؛ از
              درج اعداد تخمینی بدون منبع معتبر خودداری کنید. در صورت خالی بودن، صفحه راهنمای
              سایز بدون جدول عددی نمایش داده می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={addChartRow}
            className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-sm shrink-0"
          >
            <Plus size={14} /> افزودن ردیف
          </button>
        </div>
        <div className="space-y-3">
          {form.size_chart.length === 0 && (
            <p className="kp-admin-hint">
              ردیفی ثبت نشده است؛ صفحه راهنمای سایز پیام «جدول سایزبندی به‌زودی» نمایش می‌دهد.
            </p>
          )}
          {form.size_chart.map((row, index) => (
            <div
              key={index}
              className="grid items-end gap-3 rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/60 p-3 md:grid-cols-[1fr_1fr_1.5fr_auto]"
            >
              <label className="kp-admin-field">
                <span className="kp-admin-hint">سایز کفش</span>
                <input
                  className={box}
                  placeholder="مثلاً 42"
                  value={row.size}
                  onChange={(e) => setChart(index, "size", e.target.value)}
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-hint">طول پا (سانتی‌متر)</span>
                <input
                  className={box}
                  dir="ltr"
                  placeholder="مثلاً 26.5"
                  value={row.foot_length_cm}
                  onChange={(e) => setChart(index, "foot_length_cm", e.target.value)}
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-hint">توضیح (اختیاری)</span>
                <input
                  className={box}
                  placeholder="مثلاً برند / قالب"
                  value={row.note}
                  onChange={(e) => setChart(index, "note", e.target.value)}
                />
              </label>
              <button
                type="button"
                onClick={() => removeChartRow(index)}
                className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
              >
                <Trash2 size={13} /> حذف
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="kp-admin-card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="kp-admin-section-title !mb-0 !text-[#4DA3FF]">سوالات متداول</h2>
            <p className="kp-admin-hint mt-1">
              در صورت خالی بودن، سوالات پیش‌فرض سایت نمایش داده می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={addFaq}
            className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-sm shrink-0"
          >
            <Plus size={14} /> افزودن سوال
          </button>
        </div>
        <div className="space-y-3">
          {form.faq_items.length === 0 && (
            <p className="kp-admin-hint">
              سوالی ثبت نشده است؛ سوالات پیش‌فرض نمایش داده می‌شود.
            </p>
          )}
          {form.faq_items.map((item, index) => (
            <div
              key={index}
              className="space-y-3 rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/60 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="kp-admin-badge is-info">سوال {index + 1}</span>
                <button
                  type="button"
                  onClick={() => removeFaq(index)}
                  className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                >
                  <Trash2 size={13} /> حذف
                </button>
              </div>
              <input
                className={box}
                placeholder="عنوان سوال"
                value={item.question}
                onChange={(e) => setFaq(index, "question", e.target.value)}
              />
              <textarea
                className={box}
                rows={3}
                placeholder="پاسخ سوال"
                value={item.answer}
                onChange={(e) => setFaq(index, "answer", e.target.value)}
              />
            </div>
          ))}
        </div>
      </section>

      <div className="kp-admin-form-actions">
        <span className="kp-admin-form-status">تغییرات پس از ذخیره در سایت عمومی اعمال می‌شود.</span>
        <button
          type="submit"
          disabled={saving}
          className="kp-admin-btn kp-admin-btn-primary"
        >
          <Save size={15} />
          {saving ? "در حال ذخیره..." : "ذخیره تنظیمات"}
        </button>
      </div>
    </form>
  );
}
