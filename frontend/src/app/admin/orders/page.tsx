"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchAdminOrders,
  type AdminOrder,
  type AdminOrderFilters,
} from "@/lib/api/admin";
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
  awaiting_payment: "bg-yellow-500/10 text-yellow-300 border-yellow-500/30",
  pending_review: "bg-sky-500/10 text-sky-300 border-sky-500/30",
  approved: "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
  preparing: "bg-[#4DA3FF]/10 text-[#4DA3FF] border-[#4DA3FF]/30",
  ready_to_ship: "bg-[#4DA3FF]/15 text-[#F0D2A4] border-[#4DA3FF]/40",
  handed_to_post: "bg-orange-500/10 text-orange-300 border-orange-500/30",
  shipped: "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
  delivered: "bg-emerald-600/15 text-emerald-300 border-emerald-600/40",
  cancelled: "bg-[#263B61]/20 text-[#FFC5CF] border-[#263B61]/50",
};

const paymentStyles: Record<string, string> = {
  pending: "bg-yellow-500/10 text-yellow-300 border-yellow-500/30",
  successful: "bg-emerald-600/15 text-emerald-300 border-emerald-600/40",
  failed: "bg-[#263B61]/20 text-[#FFC5CF] border-[#263B61]/50",
  cancelled: "bg-white/5 text-[#FFFFFF]/70 border-white/10",
  refunded: "bg-purple-500/10 text-purple-300 border-purple-500/30",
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

const inputCls =
  "w-full px-3 py-2.5 rounded-lg bg-[#090D18] border border-[#263B61] text-sm text-[#FFFFFF] placeholder:text-[#777] focus:border-[#4DA3FF] focus:outline-none";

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
    } catch (err: any) {
      const raw = err?.response?.data?.error ?? err?.response?.data?.detail ?? err?.message;
      setError(
        typeof raw === "string" ? raw : "بارگذاری فهرست سفارش‌ها انجام نشد."
      );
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
    <div className="space-y-6 pb-10">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-bold text-[#FFFFFF]">مدیریت سفارش‌ها</h1>
          <p className="text-xs text-[#FFFFFF]/55 mt-1">
            جست‌وجو، فیلتر و مدیریت وضعیت، ارسال و رهگیری سفارش‌ها
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-lg bg-[#101B35] border border-[#1B2944] text-xs text-[#4DA3FF]">
            {count.toLocaleString("fa-IR")} سفارش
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
        className="bg-[#101B35] border border-[#1B2944] rounded-xl p-4 grid md:grid-cols-3 lg:grid-cols-6 gap-3"
      >
        <label className="text-[11px] text-[#FFFFFF]/70 space-y-1.5 md:col-span-2">
          <span>جست‌وجو (شماره سفارش، مشتری، موبایل)</span>
          <div className="relative">
            <Search size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#9AA6BA]" />
            <input
              className={inputCls + " pr-9"}
              placeholder="FRV-... یا ۰۹۱۲..."
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
        </label>
        <label className="text-[11px] text-[#FFFFFF]/70 space-y-1.5">
          <span>وضعیت سفارش</span>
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
        <label className="text-[11px] text-[#FFFFFF]/70 space-y-1.5">
          <span>وضعیت پرداخت</span>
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
        <label className="text-[11px] text-[#FFFFFF]/70 space-y-1.5">
          <span>از تاریخ</span>
          <input
            type="date"
            dir="ltr"
            className={inputCls}
            value={filters.date_from}
            onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
          />
        </label>
        <label className="text-[11px] text-[#FFFFFF]/70 space-y-1.5">
          <span>تا تاریخ</span>
          <input
            type="date"
            dir="ltr"
            className={inputCls}
            value={filters.date_to}
            onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
          />
        </label>
        <div className="md:col-span-3 lg:col-span-6 flex items-center gap-2 flex-wrap">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#4DA3FF] text-[#090D18] text-xs font-bold hover:opacity-90 transition"
          >
            اعمال فیلترها
          </button>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 rounded-lg border border-[#263B61] text-xs text-[#FFFFFF]/75 hover:border-[#4DA3FF] transition"
          >
            پاک کردن فیلترها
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
          <p className="text-xs text-[#FFFFFF]/60">در حال دریافت سفارش‌ها...</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="bg-[#101B35] border border-[#1B2944] rounded-xl p-10 text-center">
          <p className="text-sm text-[#FFFFFF]">سفارشی یافت نشد</p>
          <p className="text-xs text-[#FFFFFF]/50 mt-2">
            فیلترها را تغییر دهید یا در صورت نبود سفارش، منتظر ثبت اولین سفارش باشید.
          </p>
        </div>
      ) : (
        <div className="bg-[#101B35] border border-[#1B2944] rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right min-w-[980px]">
              <thead>
                <tr className="bg-[#090D18]/60 text-[10px] text-[#FFFFFF]/55">
                  <th className="p-3 font-medium">شماره سفارش</th>
                  <th className="p-3 font-medium">مشتری</th>
                  <th className="p-3 font-medium">مبلغ</th>
                  <th className="p-3 font-medium">اقلام</th>
                  <th className="p-3 font-medium">وضعیت سفارش</th>
                  <th className="p-3 font-medium">وضعیت پرداخت</th>
                  <th className="p-3 font-medium">رهگیری</th>
                  <th className="p-3 font-medium">تاریخ ثبت</th>
                  <th className="p-3 font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-t border-[#1B2944] hover:bg-[#090D18]/35 transition">
                    <td className="p-3 whitespace-nowrap font-mono text-xs text-[#4DA3FF]" dir="ltr">
                      {o.order_number}
                    </td>
                    <td className="p-3">
                      <div className="text-xs text-[#FFFFFF]">
                        {o.user_name || o.guest_name || "مشتری مهمان"}
                      </div>
                      <div className="text-[10px] text-[#FFFFFF]/50" dir="ltr">
                        {o.user_mobile || o.guest_mobile || "—"}
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap text-xs text-[#FFFFFF]">
                      {formatPrice(o.total_amount)}
                    </td>
                    <td className="p-3 text-xs text-[#FFFFFF]/70">
                      {o.items_count.toLocaleString("fa-IR")}
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] ${statusStyles[o.status] || "bg-white/5 text-[#FFFFFF]/70 border-white/10"}`}>
                        {o.status_label || statusLabel(o.status)}
                      </span>
                    </td>
                    <td className="p-3">
                      <span className={`inline-flex px-2.5 py-1 rounded-full border text-[10px] ${paymentStyles[o.payment_status] || "bg-white/5 text-[#FFFFFF]/70 border-white/10"}`}>
                        {o.payment_status_label || paymentLabel(o.payment_status)}
                      </span>
                    </td>
                    <td className="p-3">
                      {o.shipment?.tracking_code ? (
                        <div className="flex items-center gap-1.5 text-[10px] text-cyan-300">
                          <Truck size={13} />
                          <span dir="ltr">{o.shipment.tracking_code}</span>
                        </div>
                      ) : (
                        <span className="text-[10px] text-[#FFFFFF]/35">—</span>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap text-[10px] text-[#FFFFFF]/60">
                      {formatDate(o.created_at)}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <Link
                        href={`/admin/orders/${o.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4DA3FF]/40 text-[#4DA3FF] text-[11px] hover:bg-[#4DA3FF]/10 transition"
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
          <div className="flex items-center justify-between gap-3 p-3 border-t border-[#1B2944] flex-wrap">
            <span className="text-[11px] text-[#FFFFFF]/55">
              صفحه {page.toLocaleString("fa-IR")} از {totalPages.toLocaleString("fa-IR")}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#263B61] text-xs text-[#FFFFFF]/75 disabled:opacity-40 hover:border-[#4DA3FF] transition"
              >
                <ChevronRight size={14} />
                قبلی
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#263B61] text-xs text-[#FFFFFF]/75 disabled:opacity-40 hover:border-[#4DA3FF] transition"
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
