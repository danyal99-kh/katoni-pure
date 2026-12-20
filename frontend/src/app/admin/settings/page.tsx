"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2, AlertCircle } from "lucide-react";
import { fetchAdminSettings, updateAdminSettings, type StoreSettings } from "@/lib/api/admin";
import { firstErrorMessage, parseApiError } from "@/lib/api-errors";

const EMPTY: StoreSettings = {
  store_name: "KATONI PURE",
  phone: "",
  email: "",
  address: "",
  instagram: "",
  telegram: "",
  whatsapp: "",
  shipping_cost: 0,
  free_shipping_threshold: 3000000,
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
};

const box = "w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm";
const contentBox =
  "w-full p-3 rounded bg-[#090D18] border border-[#263B61] text-sm leading-7 min-h-[132px]";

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
  const [form, setForm] = useState<StoreSettings>(EMPTY);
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

  const set = (key: keyof StoreSettings, value: string | number) =>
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
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const cleanedFaq = form.faq_items.filter(
        (item) => item.question.trim() || item.answer.trim()
      );
      const cleanedChart = form.size_chart.filter(
        (item) => item.size.trim() || item.foot_length_cm.trim() || item.note.trim()
      );
      const updated = await updateAdminSettings({
        ...form,
        size_chart: cleanedChart,
        faq_items: cleanedFaq,
        shipping_cost: Number(form.shipping_cost || 0),
        free_shipping_threshold: Number(form.free_shipping_threshold || 0),
      });
      setForm({
        ...EMPTY,
        ...updated,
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
    return <div className="p-6 text-sm text-[#FFFFFF]/70">در حال بارگذاری تنظیمات...</div>;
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
    <form onSubmit={save} className="space-y-5 max-w-4xl">
      <h1 className="text-xl font-bold">تنظیمات فروشگاه</h1>
      {error && <p className="p-3 rounded bg-[#263B61]/30 text-sm">{error}</p>}
      {message && <p className="p-3 rounded bg-green-900/30 text-sm text-green-300">{message}</p>}

      {missingFields.length > 0 && (
        <div className="flex items-start gap-2 p-3 rounded-xl border border-[#4DA3FF]/30 bg-[#4DA3FF]/10 text-xs leading-6 text-[#C7D3E5]">
          <AlertCircle size={16} className="mt-1 shrink-0 text-[#4DA3FF]" />
          <p>
            موارد زیر هنوز تکمیل نشده و در صفحات عمومی به‌صورت «هنوز ثبت نشده» نمایش داده می‌شوند:{" "}
            <b className="text-white">{missingFields.join("، ")}</b>
          </p>
        </div>
      )}

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#4DA3FF]">اطلاعات عمومی و تماس</h2>
        <div className="grid md:grid-cols-2 gap-4 p-4 rounded-xl bg-[#101B35]">
          <label className="text-xs space-y-1">
            <span className="block">نام فروشگاه</span>
            <input
              className={box}
              value={form.store_name}
              onChange={(e) => set("store_name", e.target.value)}
              required
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">تلفن</span>
            <input
              className={box}
              dir="ltr"
              placeholder="مثلاً 02100000000"
              value={form.phone}
              onChange={(e) => set("phone", e.target.value)}
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">ایمیل پشتیبانی</span>
            <input
              className={box}
              dir="ltr"
              type="email"
              placeholder="support@example.com"
              value={form.email}
              onChange={(e) => set("email", e.target.value)}
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">ساعات پاسخگویی</span>
            <input
              className={box}
              placeholder="مثلاً شنبه تا پنجشنبه ۹ تا ۱۸"
              value={form.support_hours}
              onChange={(e) => set("support_hours", e.target.value)}
            />
          </label>
          <label className="text-xs space-y-1 md:col-span-2">
            <span className="block">نشانی فروشگاه</span>
            <textarea
              className={box}
              rows={2}
              value={form.address}
              onChange={(e) => set("address", e.target.value)}
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">اینستاگرام</span>
            <input
              className={box}
              dir="ltr"
              value={form.instagram}
              onChange={(e) => set("instagram", e.target.value)}
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">تلگرام</span>
            <input
              className={box}
              dir="ltr"
              value={form.telegram}
              onChange={(e) => set("telegram", e.target.value)}
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">واتساپ</span>
            <input
              className={box}
              dir="ltr"
              value={form.whatsapp}
              onChange={(e) => set("whatsapp", e.target.value)}
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">متن نوار اعلان</span>
            <input
              className={box}
              value={form.announcement}
              onChange={(e) => set("announcement", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#4DA3FF]">ارسال و پرداخت</h2>
        <div className="grid md:grid-cols-2 gap-4 p-4 rounded-xl bg-[#101B35]">
          <label className="text-xs space-y-1">
            <span className="block">هزینه ارسال (تومان)</span>
            <input
              className={box}
              dir="ltr"
              type="number"
              min={0}
              value={form.shipping_cost}
              onChange={(e) => set("shipping_cost", Number(e.target.value))}
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">سقف ارسال رایگان (تومان)</span>
            <input
              className={box}
              dir="ltr"
              type="number"
              min={0}
              value={form.free_shipping_threshold}
              onChange={(e) => set("free_shipping_threshold", Number(e.target.value))}
            />
          </label>
          <label className="text-xs space-y-1">
            <span className="block">زمان تقریبی تحویل</span>
            <input
              className={box}
              placeholder="مثلاً ۲ تا ۴ روز کاری پس از ارسال"
              value={form.delivery_time}
              onChange={(e) => set("delivery_time", e.target.value)}
            />
          </label>
          <label className="text-xs space-y-1 md:col-span-2">
            <span className="block">روش‌های ارسال (هر روش در یک خط)</span>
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

      <section className="space-y-3">
        <h2 className="text-sm font-bold text-[#4DA3FF]">متن صفحات اطلاعاتی و حقوقی</h2>
        <div className="space-y-4 p-4 rounded-xl bg-[#101B35]">
          {CONTENT_FIELDS.map((field) => (
            <label key={field.key} className="block text-xs space-y-1">
              <span className="block font-semibold">{field.label}</span>
              <span className="block text-[10px] text-[#A7B1C5]">{field.hint}</span>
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

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#4DA3FF]">جدول راهنمای سایزبندی</h2>
            <p className="text-[10px] text-[#A7B1C5] leading-6">
              مقادیر این جدول باید بر اساس جدول رسمی برند یا بررسی دقیق محصولات وارد شود؛ از
              درج اعداد تخمینی بدون منبع معتبر خودداری کنید. در صورت خالی بودن، صفحه راهنمای
              سایز بدون جدول عددی نمایش داده می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={addChartRow}
            className="flex items-center gap-1.5 px-3 py-2 rounded bg-[#4DA3FF] text-[#090D18] text-xs font-bold shrink-0"
          >
            <Plus size={14} /> افزودن ردیف
          </button>
        </div>
        <div className="space-y-3 p-4 rounded-xl bg-[#101B35]">
          {form.size_chart.length === 0 && (
            <p className="text-xs text-[#A7B1C5]">
              ردیفی ثبت نشده است؛ صفحه راهنمای سایز پیام «جدول سایزبندی به‌زودی» نمایش می‌دهد.
            </p>
          )}
          {form.size_chart.map((row, index) => (
            <div
              key={index}
              className="grid md:grid-cols-[1fr_1fr_1.5fr_auto] gap-2 items-end p-3 rounded-lg bg-[#090D18]/60 border border-[#263B61]/70"
            >
              <label className="text-xs space-y-1">
                <span className="block text-[10px] text-[#A7B1C5]">سایز کفش</span>
                <input
                  className={box}
                  placeholder="مثلاً 42"
                  value={row.size}
                  onChange={(e) => setChart(index, "size", e.target.value)}
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="block text-[10px] text-[#A7B1C5]">طول پا (سانتی‌متر)</span>
                <input
                  className={box}
                  dir="ltr"
                  placeholder="مثلاً 26.5"
                  value={row.foot_length_cm}
                  onChange={(e) => setChart(index, "foot_length_cm", e.target.value)}
                />
              </label>
              <label className="text-xs space-y-1">
                <span className="block text-[10px] text-[#A7B1C5]">توضیح (اختیاری)</span>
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
                className="flex items-center justify-center gap-1 h-9 px-3 rounded border border-[#263B61] text-[10px] text-[#A7B1C5] hover:text-[#FFB3C0]"
              >
                <Trash2 size={13} /> حذف
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-[#4DA3FF]">سوالات متداول</h2>
            <p className="text-[10px] text-[#A7B1C5]">
              در صورت خالی بودن، سوالات پیش‌فرض سایت نمایش داده می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={addFaq}
            className="flex items-center gap-1.5 px-3 py-2 rounded bg-[#4DA3FF] text-[#090D18] text-xs font-bold"
          >
            <Plus size={14} /> افزودن سوال
          </button>
        </div>
        <div className="space-y-3 p-4 rounded-xl bg-[#101B35]">
          {form.faq_items.length === 0 && (
            <p className="text-xs text-[#A7B1C5]">
              سوالی ثبت نشده است؛ سوالات پیش‌فرض نمایش داده می‌شود.
            </p>
          )}
          {form.faq_items.map((item, index) => (
            <div
              key={index}
              className="space-y-2 p-3 rounded-lg bg-[#090D18]/60 border border-[#263B61]/70"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-[#4DA3FF]">سوال {index + 1}</span>
                <button
                  type="button"
                  onClick={() => removeFaq(index)}
                  className="flex items-center gap-1 text-[10px] text-[#A7B1C5] hover:text-[#FFB3C0]"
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

      <button
        disabled={saving}
        className="px-5 py-2.5 bg-[#4DA3FF] text-[#090D18] rounded font-bold disabled:opacity-50"
      >
        {saving ? "در حال ذخیره..." : "ذخیره تنظیمات"}
      </button>
    </form>
  );
}
