"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchAdminOrders,
  type AdminOrder,
  type AdminOrderFilters,
} from "@/lib/api/admin";
import { getErrorMessage } from "@/lib/api-errors";
import { Search, RefreshCw, Eye, Truck, ChevronRight, ChevronLeft } from "lucide-react";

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

const PAYMENT_OPTIONS: [string, string][] = [
  ["pending", "در انتظار پرداخت"],
  ["successful", "پرداخت موفق"],
  ["failed", "ناموفق"],
  ["cancelled", "لغو شده"],
  ["refunded", "بازپرداخت"],
];

const statusStyles: Record<string, string> = {
  awaiting_payment: "is-gold",
  pending_review: "is-info",
  approved: "is-success",
  preparing: "is-info",
  ready_to_ship: "is-info",
  handed_to_post: "is-gold",
  shipped: "is-info",
  delivered: "is-success",
  cancelled: "is-danger",
};

const paymentStyles: Record<string, string> = {
  pending: "is-gold",
  successful: "is-success",
  failed: "is-danger",
  cancelled: "is-muted",
  refunded: "is-info",
};

const statusLabel = (key: string) =>
  STATUS_OPTIONS.find(([value]) => value === key)?.[1] || key;

const paymentLabel = (key: string) =>
  PAYMENT_OPTIONS.find(([value]) => value === key)?.[1] || key;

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

const inputCls = "kp-admin-input";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    q: "",
    status: "",
    payment_status: "",
    date_from: "",
    date_to: "",
  });
  const [appliedFilters, setAppliedFilters] = useState(filters);

  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: AdminOrderFilters = {
        page,
        page_size: pageSize,
      };
      if (appliedFilters.q.trim()) params.q = appliedFilters.q.trim();
      if (appliedFilters.status) params.status = appliedFilters.status;
      if (appliedFilters.payment_status) params.payment_status = appliedFilters.payment_status;
      if (appliedFilters.date_from) params.date_from = appliedFilters.date_from;
      if (appliedFilters.date_to) params.date_to = appliedFilters.date_to;
      const res = await fetchAdminOrders(params);
      setOrders(res.results || []);
      setCount(res.count || 0);
    } catch (err: unknown) {
      setError(getErrorMessage(err, "بارگذاری فهرست سفارش‌ها انجام نشد."));
    } finally {
      setLoading(false);
    }
  }, [page, appliedFilters]);

  useEffect(() => {
    load();
  }, [load]);

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedFilters({ ...filters });
  };

  const resetFilters = () => {
    const empty = { q: "", status: "", payment_status: "", date_from: "", date_to: "" };
    setFilters(empty);
    setAppliedFilters(empty);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(count / pageSize));

  return (
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">مدیریت سفارش‌ها</h1>
          <p className="kp-admin-subtitle">
            جست‌وجو، فیلتر و مدیریت وضعیت، ارسال و رهگیری سفارش‌ها
          </p>
        </div>
        <div className="kp-admin-form-buttons">
          <span className="kp-admin-pill !text-[#4DA3FF]">
            {count.toLocaleString("fa-IR")} سفارش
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
        className="kp-admin-card grid gap-4 md:grid-cols-3 lg:grid-cols-6"
      >
        <label className="kp-admin-field md:col-span-2">
          <span className="kp-admin-label">جست‌وجو (شماره سفارش، مشتری، موبایل)</span>
          <div className="relative">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B8C4D5]" />
            <input
              className={inputCls + " pr-9"}
              placeholder="FRV-... یا ۰۹۱۲..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
        </label>
        <label className="kp-admin-field">
          <span className="kp-admin-label">وضعیت سفارش</span>
          <select
            className={inputCls}
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
          >
            <option value="">همه وضعیت‌ها</option>
            {STATUS_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="kp-admin-field">
          <span className="kp-admin-label">وضعیت پرداخت</span>
          <select
            className={inputCls}
            value={filters.payment_status}
            onChange={(e) => setFilters({ ...filters, payment_status: e.target.value })}
          >
            <option value="">همه پرداخت‌ها</option>
            {PAYMENT_OPTIONS.map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <label className="kp-admin-field">
          <span className="kp-admin-label">از تاریخ</span>
          <input
            type="date"
            dir="ltr"
            className={inputCls}
            value={filters.date_from}
            onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
          />
        </label>
        <label className="kp-admin-field">
          <span className="kp-admin-label">تا تاریخ</span>
          <input
            type="date"
            dir="ltr"
            className={inputCls}
            value={filters.date_to}
            onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
          />
        </label>
        <div className="kp-admin-form-buttons md:col-span-3 lg:col-span-6">
          <button type="submit" className="kp-admin-btn kp-admin-btn-primary">
            اعمال فیلترها
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="kp-admin-btn kp-admin-btn-ghost"
          >
            پاک کردن فیلترها
          </button>
        </div>
      </form>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="kp-admin-card flex flex-col items-center gap-3 !p-10">
          <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#4DA3FF]/25 border-t-[#4DA3FF]" />
          <p className="kp-admin-hint">در حال دریافت سفارش‌ها...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="kp-admin-card !p-10 text-center">
          <p className="text-[14px] font-semibold text-[#FFFFFF]">سفارشی یافت نشد</p>
          <p className="kp-admin-hint mt-2">
            فیلترها را تغییر دهید یا در صورت نبود سفارش، منتظر ثبت اولین سفارش باشید.
          </p>
        </div>
      ) : (
        <div className="kp-admin-card kp-admin-table-card">
          <div className="kp-admin-table-wrap">
            <table className="kp-admin-table !min-w-[980px]">
              <thead>
                <tr>
                  <th>شماره سفارش</th>
                  <th>مشتری</th>
                  <th>مبلغ</th>
                  <th>اقلام</th>
                  <th>وضعیت سفارش</th>
                  <th>وضعیت پرداخت</th>
                  <th>رهگیری</th>
                  <th>تاریخ ثبت</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="whitespace-nowrap font-mono text-[12px] text-[#4DA3FF]" dir="ltr">
                      {o.order_number}
                    </td>
                    <td>
                      <div className="kp-admin-cell-main">
                        {o.user_name || o.guest_name || "مشتری مهمان"}
                      </div>
                      <div className="kp-admin-cell-sub" dir="ltr">
                        {o.user_mobile || o.guest_mobile || "—"}
                      </div>
                    </td>
                    <td className="whitespace-nowrap">{formatPrice(o.total_amount)}</td>
                    <td>{o.items_count.toLocaleString("fa-IR")}</td>
                    <td>
                      <span className={`kp-admin-badge ${statusStyles[o.status] || "is-muted"}`}>
                        {o.status_label || statusLabel(o.status)}
                      </span>
                    </td>
                    <td>
                      <span className={`kp-admin-badge ${paymentStyles[o.payment_status] || "is-muted"}`}>
                        {o.payment_status_label || paymentLabel(o.payment_status)}
                      </span>
                    </td>
                    <td>
                      {o.shipment?.tracking_code ? (
                        <div className="flex items-center gap-1.5 text-[11.5px] text-cyan-300">
                          <Truck size={14} />
                          <span dir="ltr">{o.shipment.tracking_code}</span>
                        </div>
                      ) : (
                        <span className="kp-admin-cell-sub">—</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap text-[11.5px] text-[#C8D2E1]">
                      {formatDate(o.created_at)}
                    </td>
                    <td className="whitespace-nowrap">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
                      >
                        <Eye size={14} />
                        مدیریت سفارش
                      </Link>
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
                <ChevronRight size={14} />
                قبلی
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-sm"
              >
                بعدی
                <ChevronLeft size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
