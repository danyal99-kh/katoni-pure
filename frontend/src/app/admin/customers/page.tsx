"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchAdminCustomers,
  fetchAdminCustomerDetail,
  updateAdminCustomer,
  type AdminCustomer,
} from "@/lib/api/admin";
import {
  Search,
  RefreshCw,
  Eye,
  ArrowRight,
  UserCheck,
  UserX,
  Save,
  MapPin,
  ShoppingCart,
  Phone,
  Mail,
  Calendar,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";

const STATUS_OPTIONS: [string, string][] = [
  ["awaiting_payment", "در انتظار پرداخت"],
  ["pending_review", "در انتظار بررسی"],
  ["approved", "تایید شده"],
  ["preparing", "در حال آماده‌سازی"],
  ["ready_to_ship", "آماده ارسال"],
  ["handed_to_post", "تحویل به شرکت حمل‌ونقل"],
  ["shipped", "ارسال‌شده"],
  ["delivered", "تحویل‌شده"],
  ["cancelled", "لغوشده یا ناموفق"],
];

const PAYMENT_LABELS: Record<string, string> = {
  pending: "در انتظار پرداخت",
  successful: "پرداخت موفق",
  failed: "ناموفق",
  cancelled: "لغو شده",
  refunded: "بازپرداخت",
};

const formatPrice = (value: number) =>
  `${Number(value || 0).toLocaleString("fa-IR")} تومان`;

const formatDate = (value?: string | null) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("fa-IR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const errorMessage = (err: any, fallback: string): string => {
  const raw = err?.response?.data?.error ?? err?.response?.data?.detail ?? err?.response?.data;
  const pick = (v: any): string => {
    if (v == null) return "";
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return pick(v[0]);
    if (typeof v === "object") {
      if ("error" in v) return pick(v.error);
      return pick(Object.values(v)[0]);
    }
    return String(v);
  };
  return pick(raw) || fallback;
};

const inputCls =
  "w-full px-3 py-2.5 rounded-lg bg-[#090D18] border border-[#263B61] text-sm text-[#FFFFFF] placeholder:text-[#777] focus:border-[#4DA3FF] focus:outline-none";

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({ q: "", is_active: "" as "" | "true" | "false" });
  const [applied, setApplied] = useState(filters);

  const [selected, setSelected] = useState<AdminCustomer | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [success, setSuccess] = useState("");
  const [profileForm, setProfileForm] = useState({ first_name: "", last_name: "", email: "" });

  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAdminCustomers({
        q: applied.q.trim() || undefined,
        is_active: applied.is_active || undefined,
        page,
        page_size: pageSize,
      });
      setCustomers(res.results || []);
      setCount(res.count || 0);
    } catch (err: any) {
      setError(errorMessage(err, "بارگذاری فهرست مشتریان انجام نشد."));
    } finally {
      setLoading(false);
    }
  }, [page, applied]);

  useEffect(() => {
    load();
  }, [load]);

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setApplied({ ...filters });
  };

  const resetFilters = () => {
    const empty = { q: "", is_active: "" as "" | "true" | "false" };
    setFilters(empty);
    setApplied(empty);
    setPage(1);
  };

  const openCustomer = async (id: number) => {
    setDetailLoading(true);
    setDetailError("");
    setSuccess("");
    try {
      const detail = await fetchAdminCustomerDetail(id);
      setSelected(detail);
      setProfileForm({
        first_name: detail.first_name || "",
        last_name: detail.last_name || "",
        email: detail.email || "",
      });
    } catch (err: any) {
      setDetailError(errorMessage(err, "دریافت اطلاعات مشتری انجام نشد."));
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleActive = async () => {
    if (!selected) return;
    const next = !selected.is_active;
    if (!next && !window.confirm("حساب این مشتری غیرفعال شود؟ ورود و خرید او محدود می‌شود.")) {
      return;
    }
    setActionBusy(true);
    setDetailError("");
    setSuccess("");
    try {
      const updated = await updateAdminCustomer(selected.id, { is_active: next });
      setSelected(updated);
      setCustomers((list) => list.map((c) => (c.id === updated.id ? { ...c, is_active: updated.is_active } : c)));
      setSuccess(next ? "حساب مشتری فعال شد." : "حساب مشتری غیرفعال شد.");
    } catch (err: any) {
      setDetailError(errorMessage(err, "تغییر وضعیت حساب انجام نشد."));
    } finally {
      setActionBusy(false);
    }
  };

  const saveProfile = async () => {
    if (!selected) return;
    setActionBusy(true);
    setDetailError("");
    setSuccess("");
    try {
      const updated = await updateAdminCustomer(selected.id, {
        first_name: profileForm.first_name.trim(),
        last_name: profileForm.last_name.trim(),
        email: profileForm.email.trim(),
      });
      setSelected(updated);
      setCustomers((list) =>
        list.map((c) =>
          c.id === updated.id
            ? {
                ...c,
                first_name: updated.first_name,
                last_name: updated.last_name,
                full_name: updated.full_name,
                email: updated.email,
              }
            : c
        )
      );
      setSuccess("اطلاعات مشتری ذخیره شد.");
    } catch (err: any) {
      setDetailError(errorMessage(err, "ذخیره اطلاعات مشتری انجام نشد."));
    } finally {
      setActionBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  if (selected || detailLoading) {
    return (
      <div className="space-y-6 pb-14">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setDetailError("");
                setSuccess("");
                load();
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[#4DA3FF] hover:underline"
            >
              <ArrowRight size={14} />
              بازگشت به فهرست مشتریان
            </button>
            <h1 className="text-xl font-bold text-[#FFFFFF]">
              پرونده مشتری {selected ? `— ${selected.full_name || selected.mobile}` : ""}
            </h1>
          </div>
        </div>

        {detailLoading ? (
          <div className="bg-[#101B35] border border-[#1B2944] rounded-xl p-10 flex flex-col items-center gap-3">
            <span className="w-8 h-8 rounded-full border-2 border-[#4DA3FF]/25 border-t-[#4DA3FF] animate-spin" />
            <p className="text-xs text-[#FFFFFF]/60">در حال دریافت اطلاعات مشتری...</p>
          </div>
        ) : selected ? (
          <>
            {detailError && (
              <div className="p-3 rounded-lg bg-[#263B61]/20 border border-[#263B61]/40 text-sm text-[#FFD4DC] flex items-center gap-2">
                <AlertCircle size={16} />
                <span>{detailError}</span>
              </div>
            )}
            {success && (
              <div className="p-3 rounded-lg bg-emerald-900/20 border border-emerald-600/40 text-sm text-emerald-200 flex items-center gap-2">
                <CheckCircle2 size={16} />
                <span>{success}</span>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
                  <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
                    <h2 className="text-sm font-bold text-[#FFFFFF] flex items-center gap-2">
                      <ShoppingCart size={16} className="text-[#4DA3FF]" />
                      سفارش‌ها و سابقه خرید
                    </h2>
                    <span className="text-[11px] text-[#FFFFFF]/50">
                      {selected.orders?.length.toLocaleString("fa-IR") || "۰"} سفارش
                    </span>
                  </div>
                  {selected.orders && selected.orders.length > 0 ? (
                    <div className="space-y-4">
                      {selected.orders.map((o) => (
                        <article key={o.id} className="rounded-lg border border-[#1B2944] bg-[#090D18]/40 p-4">
                          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
                            <div>
                              <span className="font-mono text-xs text-[#4DA3FF]" dir="ltr">{o.order_number}</span>
                              <p className="text-[10px] text-[#FFFFFF]/45 mt-1">{formatDate(o.created_at)}</p>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="px-2 py-0.5 rounded-full border border-[#4DA3FF]/30 bg-[#4DA3FF]/10 text-[10px] text-[#4DA3FF]">
                                {o.status_label || STATUS_OPTIONS.find(([k]) => k === o.status)?.[1] || o.status}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full border text-[10px] ${
                                o.payment_status === "successful"
                                  ? "border-emerald-600/40 bg-emerald-600/15 text-emerald-300"
                                  : "border-yellow-500/30 bg-yellow-500/10 text-yellow-300"
                              }`}>
                                {o.payment_status_label || PAYMENT_LABELS[o.payment_status] || o.payment_status}
                              </span>
                              <Link
                                href={`/admin/orders/${o.id}`}
                                className="text-[10px] text-[#4DA3FF] hover:underline"
                              >
                                مدیریت سفارش
                              </Link>
                            </div>
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-[#1B2944]">
                            <table className="w-full text-[11px] text-right min-w-[520px]">
                              <thead className="bg-[#090D18] text-[10px] text-[#FFFFFF]/45">
                                <tr>
                                  <th className="p-2 font-medium">محصول</th>
                                  <th className="p-2 font-medium">رنگ</th>
                                  <th className="p-2 font-medium">سایز</th>
                                  <th className="p-2 font-medium">تعداد</th>
                                  <th className="p-2 font-medium">قیمت واحد</th>
                                  <th className="p-2 font-medium">جمع</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(o.items || []).map((item) => (
                                  <tr key={item.id} className="border-t border-[#1B2944]">
                                    <td className="p-2 text-[#FFFFFF]">{item.product_name_snapshot || item.product_name || "—"}</td>
                                    <td className="p-2 text-[#FFFFFF]/65">{item.color || "—"}</td>
                                    <td className="p-2 text-[#FFFFFF]/65">{item.size || "—"}</td>
                                    <td className="p-2 text-[#FFFFFF]/65">{item.quantity.toLocaleString("fa-IR")}</td>
                                    <td className="p-2 text-[#FFFFFF]/65">{formatPrice(item.unit_price)}</td>
                                    <td className="p-2 text-[#4DA3FF]">{formatPrice(item.total_price)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
                            <span className="text-[10px] text-[#FFFFFF]/50">
                              گیرنده: {o.guest_name || "—"}
                            </span>
                            <b className="text-xs text-[#4DA3FF]">مبلغ نهایی: {formatPrice(o.total_amount)}</b>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#FFFFFF]/50 py-5 text-center">این مشتری هنوز سفارشی ثبت نکرده است.</p>
                  )}
                </section>

                <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
                  <h2 className="text-sm font-bold text-[#FFFFFF] mb-4 flex items-center gap-2">
                    <MapPin size={16} className="text-[#4DA3FF]" />
                    آدرس‌های ذخیره‌شده
                  </h2>
                  {selected.addresses && selected.addresses.length > 0 ? (
                    <div className="grid md:grid-cols-2 gap-3">
                      {selected.addresses.map((a) => (
                        <div key={a.id} className="rounded-lg border border-[#1B2944] bg-[#090D18]/40 p-3">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <b className="text-xs text-[#FFFFFF]">{a.title || "آدرس"}</b>
                            {a.is_default && (
                              <span className="text-[9px] px-2 py-0.5 rounded-full border border-[#4DA3FF]/35 text-[#4DA3FF]">
                                پیش‌فرض
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#FFFFFF]/70 leading-6">
                            {a.recipient_name || "—"} {a.recipient_mobile ? `• ${a.recipient_mobile}` : ""}
                          </p>
                          <p className="text-[11px] text-[#FFFFFF]/55 leading-6">
                            {[a.province, a.city, a.address].filter(Boolean).join("، ")}
                          </p>
                          <p className="text-[10px] text-[#FFFFFF]/40 mt-1" dir="ltr">{a.postal_code}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#FFFFFF]/50 py-3">آدرسی ثبت نشده است.</p>
                  )}
                </section>
              </div>

              <div className="space-y-6">
                <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
                  <h2 className="text-sm font-bold text-[#FFFFFF] mb-4">اطلاعات حساب</h2>
                  <dl className="space-y-2.5 text-[11px]">
                    <div className="flex items-center gap-2 text-[#FFFFFF]">
                      <Phone size={13} className="text-[#4DA3FF]" />
                      <span dir="ltr">{selected.mobile}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#FFFFFF]/75">
                      <Mail size={13} className="text-[#4DA3FF]" />
                      <span dir="ltr">{selected.email || "—"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#FFFFFF]/75">
                      <Calendar size={13} className="text-[#4DA3FF]" />
                      <span>عضویت: {formatDate(selected.date_joined)}</span>
                    </div>
                    <div className="text-[#FFFFFF]/75">آخرین ورود: {formatDate(selected.last_login)}</div>
                    <div className="flex items-center justify-between pt-2 border-t border-[#1B2944]">
                      <span className="text-[#FFFFFF]/50">وضعیت حساب</span>
                      <span className={`px-2.5 py-1 rounded-full border text-[10px] ${
                        selected.is_active
                          ? "border-emerald-600/40 bg-emerald-600/15 text-emerald-300"
                          : "border-[#263B61]/50 bg-[#263B61]/20 text-[#FFC5CF]"
                      }`}>
                        {selected.is_active ? "فعال" : "غیرفعال"}
                      </span>
                    </div>
                  </dl>
                  <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-[#1B2944] text-center">
                    <div>
                      <p className="text-[10px] text-[#FFFFFF]/45">کل سفارش‌ها</p>
                      <b className="text-sm text-[#FFFFFF]">{selected.order_count.toLocaleString("fa-IR")}</b>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#FFFFFF]/45">خرید موفق</p>
                      <b className="text-sm text-emerald-300">{selected.successful_orders.toLocaleString("fa-IR")}</b>
                    </div>
                    <div>
                      <p className="text-[10px] text-[#FFFFFF]/45">مجموع خرید</p>
                      <b className="text-[11px] text-[#4DA3FF]">{formatPrice(selected.total_spent)}</b>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleActive}
                    disabled={actionBusy || selected.is_staff}
                    className={`mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition disabled:opacity-45 ${
                      selected.is_active
                        ? "border border-[#263B61]/60 bg-[#263B61]/15 text-[#FFC5CF] hover:bg-[#263B61]/25"
                        : "bg-[#4DA3FF] text-[#090D18] hover:opacity-90"
                    }`}
                  >
                    {selected.is_active ? <UserX size={14} /> : <UserCheck size={14} />}
                    {actionBusy
                      ? "در حال اعمال..."
                      : selected.is_active
                      ? "غیرفعال کردن حساب مشتری"
                      : "فعال کردن حساب مشتری"}
                  </button>
                  {selected.is_staff && (
                    <p className="text-[10px] text-[#FFFFFF]/40 mt-2 leading-6">
                      وضعیت فعال/غیرفعال حساب مدیران از این بخش قابل تغییر نیست.
                    </p>
                  )}
                </section>

                <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
                  <h2 className="text-sm font-bold text-[#FFFFFF] mb-4">ویرایش مشخصات</h2>
                  <div className="space-y-3">
                    <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                      <span>نام</span>
                      <input
                        className={inputCls}
                        value={profileForm.first_name}
                        onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                      />
                    </label>
                    <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                      <span>نام خانوادگی</span>
                      <input
                        className={inputCls}
                        value={profileForm.last_name}
                        onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                      />
                    </label>
                    <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                      <span>ایمیل</span>
                      <input
                        dir="ltr"
                        type="email"
                        className={inputCls}
                        value={profileForm.email}
                        onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={saveProfile}
                      disabled={actionBusy}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#4DA3FF] text-[#4DA3FF] text-xs font-bold disabled:opacity-50 hover:bg-[#4DA3FF]/10 transition"
                    >
                      <Save size={14} />
                      {actionBusy ? "در حال ذخیره..." : "ذخیره مشخصات"}
                    </button>
                  </div>
                </section>
              </div>
            </div>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-10">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-[#FFFFFF]">مشتریان</h1>
          <p className="text-xs text-[#FFFFFF]/55 mt-1">
            فهرست حساب‌های مشتریان، سابقه خرید، سفارش‌ها و مدیریت فعال/غیرفعال بودن حساب
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-[#101B35] border border-[#1B2944] text-xs text-[#4DA3FF]">
            {count.toLocaleString("fa-IR")} مشتری
          </span>
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#101B35] border border-[#1B2944] text-xs text-[#FFFFFF]/80 hover:border-[#4DA3FF] transition disabled:opacity-50"
          >
            <RefreshCw size={14} />
            به‌روزرسانی
          </button>
        </div>
      </div>

      <form
        onSubmit={applyFilters}
        className="bg-[#101B35] border border-[#1B2944] rounded-xl p-4 grid md:grid-cols-4 gap-3"
      >
        <label className="text-[11px] text-[#FFFFFF]/70 space-y-1.5 md:col-span-2">
          <span>جست‌وجو (نام، موبایل، ایمیل)</span>
          <div className="relative">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9AA6BA]" />
            <input
              className={inputCls + " pr-9"}
              placeholder="نام یا شماره موبایل..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
        </label>
        <label className="text-[11px] text-[#FFFFFF]/70 space-y-1.5">
          <span>وضعیت حساب</span>
          <select
            className={inputCls}
            value={filters.is_active}
            onChange={(e) => setFilters({ ...filters, is_active: e.target.value as "" | "true" | "false" })}
          >
            <option value="">همه</option>
            <option value="true">فعال</option>
            <option value="false">غیرفعال</option>
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="px-4 py-2.5 rounded-lg bg-[#4DA3FF] text-[#090D18] text-xs font-bold hover:opacity-90 transition"
          >
            اعمال فیلتر
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="px-3 py-2.5 rounded-lg border border-[#263B61] text-xs text-[#FFFFFF]/75 hover:border-[#4DA3FF] transition"
          >
            پاک کردن
          </button>
        </div>
      </form>

      {error && (
        <div className="p-3 rounded-lg bg-[#263B61]/20 border border-[#263B61]/40 text-sm text-[#FFD4DC]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="bg-[#101B35] border border-[#1B2944] rounded-xl p-10 flex flex-col items-center gap-3">
          <span className="w-8 h-8 rounded-full border-2 border-[#4DA3FF]/25 border-t-[#4DA3FF] animate-spin" />
          <p className="text-xs text-[#FFFFFF]/60">در حال دریافت مشتریان...</p>
        </div>
      ) : customers.length === 0 ? (
        <div className="bg-[#101B35] border border-[#1B2944] rounded-xl p-10 text-center">
          <p className="text-sm text-[#FFFFFF]">مشتری‌ای یافت نشد</p>
          <p className="text-xs text-[#FFFFFF]/50 mt-2">فیلترها را تغییر دهید یا هنوز مشتری ثبت‌نام نکرده است.</p>
        </div>
      ) : (
        <div className="bg-[#101B35] border border-[#1B2944] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right min-w-[900px]">
              <thead>
                <tr className="bg-[#090D18]/60 text-[10px] text-[#FFFFFF]/55">
                  <th className="p-3 font-medium">مشتری</th>
                  <th className="p-3 font-medium">موبایل</th>
                  <th className="p-3 font-medium">ایمیل</th>
                  <th className="p-3 font-medium">سفارش‌ها</th>
                  <th className="p-3 font-medium">خرید موفق</th>
                  <th className="p-3 font-medium">مجموع خرید</th>
                  <th className="p-3 font-medium">تاریخ عضویت</th>
                  <th className="p-3 font-medium">وضعیت</th>
                  <th className="p-3 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id} className="border-t border-[#1B2944] hover:bg-[#090D18]/35 transition">
                    <td className="p-3 text-xs text-[#FFFFFF]">{c.full_name || "—"}</td>
                    <td className="p-3 text-xs text-[#FFFFFF]/70" dir="ltr">{c.mobile}</td>
                    <td className="p-3 text-xs text-[#FFFFFF]/55" dir="ltr">{c.email || "—"}</td>
                    <td className="p-3 text-xs text-[#FFFFFF]/70">{c.order_count.toLocaleString("fa-IR")}</td>
                    <td className="p-3 text-xs text-emerald-300">{c.successful_orders.toLocaleString("fa-IR")}</td>
                    <td className="p-3 text-xs text-[#4DA3FF] whitespace-nowrap">{formatPrice(c.total_spent)}</td>
                    <td className="p-3 text-[10px] text-[#FFFFFF]/55 whitespace-nowrap">{formatDate(c.date_joined)}</td>
                    <td className="p-3">
                      <span className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] ${
                        c.is_active
                          ? "border-emerald-600/40 bg-emerald-600/15 text-emerald-300"
                          : "border-[#263B61]/50 bg-[#263B61]/20 text-[#FFC5CF]"
                      }`}>
                        {c.is_active ? "فعال" : "غیرفعال"}
                      </span>
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openCustomer(c.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4DA3FF]/40 text-[#4DA3FF] text-[11px] hover:bg-[#4DA3FF]/10 transition"
                      >
                        <Eye size={14} />
                        مشاهده پرونده
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 p-3 border-t border-[#1B2944] flex-wrap">
            <span className="text-[11px] text-[#FFFFFF]/55">
              صفحه {page.toLocaleString("fa-IR")} از {totalPages.toLocaleString("fa-IR")}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="px-3 py-1.5 rounded-lg border border-[#263B61] text-xs text-[#FFFFFF]/75 disabled:opacity-40 hover:border-[#4DA3FF] transition"
              >
                قبلی
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="px-3 py-1.5 rounded-lg border border-[#263B61] text-xs text-[#FFFFFF]/75 disabled:opacity-40 hover:border-[#4DA3FF] transition"
              >
                بعدی
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
