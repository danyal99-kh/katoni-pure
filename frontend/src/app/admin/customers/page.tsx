"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { getResponseErrorMessage } from "@/lib/api-errors";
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

const errorMessage = (err: unknown, fallback: string): string =>
  getResponseErrorMessage(err) || fallback;

const inputCls = "kp-admin-input";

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
    } catch (err: unknown) {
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
    } catch (err: unknown) {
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
    } catch (err: unknown) {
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
    } catch (err: unknown) {
      setDetailError(errorMessage(err, "ذخیره اطلاعات مشتری انجام نشد."));
    } finally {
      setActionBusy(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  if (selected || detailLoading) {
    return (
      <div className="kp-admin-page">
        <div className="kp-admin-page-header">
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setDetailError("");
                setSuccess("");
                load();
              }}
              className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm -mr-2"
            >
              <ArrowRight size={14} />
              بازگشت به فهرست مشتریان
            </button>
            <h1 className="kp-admin-title">
              پرونده مشتری {selected ? `— ${selected.full_name || selected.mobile}` : ""}
            </h1>
          </div>
        </div>

        {detailLoading ? (
          <div className="kp-admin-card flex flex-col items-center gap-3 !p-10">
            <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#4DA3FF]/25 border-t-[#4DA3FF]" />
            <p className="kp-admin-hint">در حال دریافت اطلاعات مشتری...</p>
          </div>
        ) : selected ? (
          <>
            {detailError && (
              <div className="kp-admin-alert kp-admin-alert-error" role="alert">
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                <span>{detailError}</span>
              </div>
            )}
            {success && (
              <div className="kp-admin-alert kp-admin-alert-success" role="status">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
                <span>{success}</span>
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <section className="kp-admin-card">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="kp-admin-section-title !mb-0">
                      <ShoppingCart size={16} className="text-[#4DA3FF]" />
                      سفارش‌ها و سابقه خرید
                    </h2>
                    <span className="kp-admin-hint">
                      {selected.orders?.length.toLocaleString("fa-IR") || "۰"} سفارش
                    </span>
                  </div>
                  {selected.orders && selected.orders.length > 0 ? (
                    <div className="space-y-4">
                      {selected.orders.map((o) => (
                        <article key={o.id} className="rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/40 p-4">
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <span className="font-mono text-[12px] text-[#4DA3FF]" dir="ltr">{o.order_number}</span>
                              <p className="kp-admin-hint mt-1">{formatDate(o.created_at)}</p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="kp-admin-badge is-info">
                                {o.status_label || STATUS_OPTIONS.find(([k]) => k === o.status)?.[1] || o.status}
                              </span>
                              <span className={`kp-admin-badge ${
                                o.payment_status === "successful" ? "is-success" : "is-gold"
                              }`}>
                                {o.payment_status_label || PAYMENT_LABELS[o.payment_status] || o.payment_status}
                              </span>
                              <Link
                                href={`/admin/orders/${o.id}`}
                                className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
                              >
                                مدیریت سفارش
                              </Link>
                            </div>
                          </div>
                          <div className="kp-admin-table-wrap rounded-xl border border-[rgba(200,210,225,0.18)]">
                            <table className="kp-admin-table !min-w-[520px]">
                              <thead>
                                <tr>
                                  <th>محصول</th>
                                  <th>رنگ</th>
                                  <th>سایز</th>
                                  <th>تعداد</th>
                                  <th>قیمت واحد</th>
                                  <th>جمع</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(o.items || []).map((item) => (
                                  <tr key={item.id}>
                                    <td>{item.product_name_snapshot || item.product_name || "—"}</td>
                                    <td>{item.color || "—"}</td>
                                    <td>{item.size || "—"}</td>
                                    <td>{item.quantity.toLocaleString("fa-IR")}</td>
                                    <td>{formatPrice(item.unit_price)}</td>
                                    <td className="font-semibold text-[#4DA3FF]">{formatPrice(item.total_price)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <span className="kp-admin-hint">
                              گیرنده: {o.guest_name || "—"}
                            </span>
                            <b className="text-[12.5px] text-[#4DA3FF]">مبلغ نهایی: {formatPrice(o.total_amount)}</b>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <p className="kp-admin-empty">این مشتری هنوز سفارشی ثبت نکرده است.</p>
                  )}
                </section>

                <section className="kp-admin-card">
                  <h2 className="kp-admin-section-title mb-4">
                    <MapPin size={16} className="text-[#4DA3FF]" />
                    آدرس‌های ذخیره‌شده
                  </h2>
                  {selected.addresses && selected.addresses.length > 0 ? (
                    <div className="grid md:grid-cols-2 gap-3">
                      {selected.addresses.map((a) => (
                        <div key={a.id} className="rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/40 p-3">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <b className="text-[12.5px] text-[#FFFFFF]">{a.title || "آدرس"}</b>
                            {a.is_default && (
                              <span className="kp-admin-badge is-info">پیش‌فرض</span>
                            )}
                          </div>
                          <p className="text-[12px] leading-7 text-[#E7ECF4]">
                            {a.recipient_name || "—"} {a.recipient_mobile ? `• ${a.recipient_mobile}` : ""}
                          </p>
                          <p className="text-[12px] leading-7 text-[#C8D2E1]">
                            {[a.province, a.city, a.address].filter(Boolean).join("، ")}
                          </p>
                          <p className="kp-admin-hint mt-1" dir="ltr">{a.postal_code}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="kp-admin-hint py-3">آدرسی ثبت نشده است.</p>
                  )}
                </section>
              </div>

              <div className="space-y-5">
                <section className="kp-admin-card">
                  <h2 className="kp-admin-section-title mb-4">اطلاعات حساب</h2>
                  <dl className="space-y-2.5 text-[12px]">
                    <div className="flex items-center gap-2 text-[#FFFFFF]">
                      <Phone size={13} className="text-[#4DA3FF]" />
                      <span dir="ltr">{selected.mobile}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#FFFFFF]/80">
                      <Mail size={13} className="text-[#4DA3FF]" />
                      <span dir="ltr">{selected.email || "—"}</span>
                    </div>
                    <div className="flex items-center gap-2 text-[#FFFFFF]/80">
                      <Calendar size={13} className="text-[#4DA3FF]" />
                      <span>عضویت: {formatDate(selected.date_joined)}</span>
                    </div>
                    <div className="text-[#FFFFFF]/80">آخرین ورود: {formatDate(selected.last_login)}</div>
                    <div className="flex items-center justify-between border-t border-[rgba(200,210,225,0.18)] pt-2">
                      <span className="text-[#C8D2E1]">وضعیت حساب</span>
                      <span className={`kp-admin-badge ${selected.is_active ? "is-success" : "is-danger"}`}>
                        {selected.is_active ? "فعال" : "غیرفعال"}
                      </span>
                    </div>
                  </dl>
                  <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[rgba(200,210,225,0.18)] pt-4 text-center">
                    <div>
                      <p className="kp-admin-hint">کل سفارش‌ها</p>
                      <b className="text-[13px] text-[#FFFFFF]">{selected.order_count.toLocaleString("fa-IR")}</b>
                    </div>
                    <div>
                      <p className="kp-admin-hint">خرید موفق</p>
                      <b className="text-[13px] text-emerald-300">{selected.successful_orders.toLocaleString("fa-IR")}</b>
                    </div>
                    <div>
                      <p className="kp-admin-hint">مجموع خرید</p>
                      <b className="text-[11.5px] text-[#4DA3FF]">{formatPrice(selected.total_spent)}</b>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={toggleActive}
                    disabled={actionBusy || selected.is_staff}
                    className={`kp-admin-btn kp-admin-btn-block mt-4 ${
                      selected.is_active ? "kp-admin-btn-danger" : "kp-admin-btn-primary"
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
                    <p className="kp-admin-hint mt-2">
                      وضعیت فعال/غیرفعال حساب مدیران از این بخش قابل تغییر نیست.
                    </p>
                  )}
                </section>

                <section className="kp-admin-card">
                  <h2 className="kp-admin-section-title mb-4">ویرایش مشخصات</h2>
                  <div className="space-y-3">
                    <label className="kp-admin-field">
                      <span className="kp-admin-label">نام</span>
                      <input
                        className={inputCls}
                        value={profileForm.first_name}
                        onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                      />
                    </label>
                    <label className="kp-admin-field">
                      <span className="kp-admin-label">نام خانوادگی</span>
                      <input
                        className={inputCls}
                        value={profileForm.last_name}
                        onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                      />
                    </label>
                    <label className="kp-admin-field">
                      <span className="kp-admin-label">ایمیل</span>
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
                      className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-block"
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
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">مشتریان</h1>
          <p className="kp-admin-subtitle">
            فهرست حساب‌های مشتریان، سابقه خرید، سفارش‌ها و مدیریت فعال/غیرفعال بودن حساب
          </p>
        </div>
        <div className="kp-admin-form-buttons">
          <span className="kp-admin-pill !text-[#4DA3FF]">
            {count.toLocaleString("fa-IR")} مشتری
          </span>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="kp-admin-btn kp-admin-btn-secondary"
          >
            <RefreshCw size={15} />
            به‌روزرسانی
          </button>
        </div>
      </div>

      <form
        onSubmit={applyFilters}
        className="kp-admin-card grid gap-4 md:grid-cols-4"
      >
        <label className="kp-admin-field md:col-span-2">
          <span className="kp-admin-label">جست‌وجو (نام، موبایل، ایمیل)</span>
          <div className="relative">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B8C4D5]" />
            <input
              className={inputCls + " pr-9"}
              placeholder="نام یا شماره موبایل..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
        </label>
        <label className="kp-admin-field">
          <span className="kp-admin-label">وضعیت حساب</span>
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
        <div className="kp-admin-form-buttons items-end">
          <button type="submit" className="kp-admin-btn kp-admin-btn-primary">
            اعمال فیلتر
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="kp-admin-btn kp-admin-btn-ghost"
          >
            پاک کردن
          </button>
        </div>
      </form>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">{error}</div>
      )}

      {loading ? (
        <div className="kp-admin-card flex flex-col items-center gap-3 !p-10">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#4DA3FF]/25 border-t-[#4DA3FF]" />
          <p className="kp-admin-hint">در حال دریافت مشتریان...</p>
        </div>
      ) : customers.length === 0 ? (
        <div className="kp-admin-card text-center !p-10">
          <p className="text-[14px] font-semibold text-[#FFFFFF]">مشتری‌ای یافت نشد</p>
          <p className="kp-admin-hint mt-2">فیلترها را تغییر دهید یا هنوز مشتری ثبت‌نام نکرده است.</p>
        </div>
      ) : (
        <div className="kp-admin-card kp-admin-table-card">
          <div className="kp-admin-table-wrap">
            <table className="kp-admin-table !min-w-[900px]">
              <thead>
                <tr>
                  <th>مشتری</th>
                  <th>موبایل</th>
                  <th>ایمیل</th>
                  <th>سفارش‌ها</th>
                  <th>خرید موفق</th>
                  <th>مجموع خرید</th>
                  <th>تاریخ عضویت</th>
                  <th>وضعیت</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.id}>
                    <td className="font-semibold">{c.full_name || "—"}</td>
                    <td dir="ltr">{c.mobile}</td>
                    <td dir="ltr">{c.email || "—"}</td>
                    <td>{c.order_count.toLocaleString("fa-IR")}</td>
                    <td className="text-emerald-300">{c.successful_orders.toLocaleString("fa-IR")}</td>
                    <td className="whitespace-nowrap font-semibold text-[#4DA3FF]">{formatPrice(c.total_spent)}</td>
                    <td className="whitespace-nowrap text-[11.5px] text-[#C8D2E1]">{formatDate(c.date_joined)}</td>
                    <td>
                      <span className={`kp-admin-badge ${c.is_active ? "is-success" : "is-danger"}`}>
                        {c.is_active ? "فعال" : "غیرفعال"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openCustomer(c.id)}
                        className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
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
          <div className="kp-admin-pagination border-t border-[rgba(200,210,225,0.18)] px-4 py-3">
            <span>
              صفحه {page.toLocaleString("fa-IR")} از {totalPages.toLocaleString("fa-IR")}
            </span>
            <div className="kp-admin-form-buttons">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-sm"
              >
                قبلی
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-sm"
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
