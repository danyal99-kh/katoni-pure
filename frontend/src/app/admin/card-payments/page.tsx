"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  RefreshCw,
  Search,
  X,
  XCircle,
} from "lucide-react";
import {
  approveAdminCardPayment,
  fetchAdminCardPaymentDetail,
  fetchAdminCardPaymentReceiptBlob,
  fetchAdminCardPayments,
  rejectAdminCardPayment,
  type AdminCardPayment,
  type AdminCardPaymentFilters,
  type AdminCardPaymentTabCounts,
} from "@/lib/api/admin";
import { getErrorMessage } from "@/lib/api-errors";

const STATUS_TABS: Array<{ key: string; label: string; countKey: keyof AdminCardPaymentTabCounts }> = [
  { key: "all", label: "همه درخواست‌ها", countKey: "all" },
  { key: "pending_review", label: "در انتظار بررسی", countKey: "pending_review" },
  { key: "approved", label: "تاییدشده", countKey: "approved" },
  { key: "rejected", label: "ردشده", countKey: "rejected" },
  { key: "awaiting_payment", label: "در انتظار پرداخت", countKey: "awaiting_payment" },
  { key: "cancelled", label: "لغوشده", countKey: "cancelled" },
];

const statusStyles: Record<string, string> = {
  awaiting_payment: "is-info",
  pending_review: "is-gold",
  approved: "is-success",
  rejected: "is-danger",
  cancelled: "is-muted",
};

const statusLabels: Record<string, string> = {
  awaiting_payment: "در انتظار پرداخت",
  pending_review: "در انتظار بررسی مدیر",
  approved: "تاییدشده",
  rejected: "ردشده",
  cancelled: "لغوشده",
};

const formatPrice = (value: number | null | undefined) =>
  value == null ? "—" : `${Number(value || 0).toLocaleString("fa-IR")} تومان`;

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

const EMPTY_TAB_COUNTS: AdminCardPaymentTabCounts = {
  all: 0,
  pending_review: 0,
  approved: 0,
  rejected: 0,
  awaiting_payment: 0,
  cancelled: 0,
};

type AppliedFilters = {
  q: string;
  date_from: string;
  date_to: string;
  amount_mismatch: string;
};

const EMPTY_FILTERS: AppliedFilters = {
  q: "",
  date_from: "",
  date_to: "",
  amount_mismatch: "",
};

export default function AdminCardPaymentsPage() {
  const [items, setItems] = useState<AdminCardPayment[]>([]);
  const [count, setCount] = useState(0);
  const [tabCounts, setTabCounts] = useState<AdminCardPaymentTabCounts>(EMPTY_TAB_COUNTS);
  const [page, setPage] = useState(1);
  const [statusTab, setStatusTab] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<AppliedFilters>({ ...EMPTY_FILTERS });
  const [appliedFilters, setAppliedFilters] = useState<AppliedFilters>({ ...EMPTY_FILTERS });

  const [selected, setSelected] = useState<AdminCardPayment | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionSuccess, setActionSuccess] = useState("");
  const [approveNote, setApproveNote] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState("");
  const [zoomOpen, setZoomOpen] = useState(false);

  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params: AdminCardPaymentFilters = {
        page,
        page_size: pageSize,
      };
      if (statusTab !== "all") params.status = statusTab;
      if (appliedFilters.q.trim()) params.q = appliedFilters.q.trim();
      if (appliedFilters.date_from) params.date_from = appliedFilters.date_from;
      if (appliedFilters.date_to) params.date_to = appliedFilters.date_to;
      if (appliedFilters.amount_mismatch) {
        params.amount_mismatch = appliedFilters.amount_mismatch;
      }
      const res = await fetchAdminCardPayments(params);
      setItems(res.results || []);
      setCount(res.count || 0);
      setTabCounts({ ...EMPTY_TAB_COUNTS, ...(res.tab_counts || {}) });
    } catch (err: unknown) {
      setError(getErrorMessage(err, "بارگذاری درخواست‌های کارت‌به‌کارت انجام نشد."));
    } finally {
      setLoading(false);
    }
  }, [page, statusTab, appliedFilters]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!selected?.id || !selected.has_receipt) {
      setReceiptUrl("");
      setReceiptLoading(false);
      setReceiptError("");
      return;
    }
    let active = true;
    let objectUrl = "";
    setReceiptLoading(true);
    setReceiptError("");
    fetchAdminCardPaymentReceiptBlob(selected.id)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setReceiptUrl(objectUrl);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setReceiptError(getErrorMessage(err, "دریافت تصویر رسید انجام نشد."));
      })
      .finally(() => {
        if (active) setReceiptLoading(false);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [selected?.id, selected?.has_receipt]);

  const applyFilters = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedFilters({ ...filters });
  };

  const resetFilters = () => {
    setFilters({ ...EMPTY_FILTERS });
    setAppliedFilters({ ...EMPTY_FILTERS });
    setPage(1);
  };

  const switchTab = (key: string) => {
    setStatusTab(key);
    setPage(1);
  };

  const openDetail = async (row: AdminCardPayment) => {
    setSelected(row);
    setActionError("");
    setActionSuccess("");
    setApproveNote("");
    setRejectReason("");
    setZoomOpen(false);
    setDetailError("");
    setDetailLoading(true);
    try {
      const full = await fetchAdminCardPaymentDetail(row.id);
      setSelected(full);
    } catch (err: unknown) {
      setDetailError(getErrorMessage(err, "دریافت جزئیات درخواست پرداخت انجام نشد."));
    } finally {
      setDetailLoading(false);
    }
  };

  const closeDetail = () => {
    if (approving || rejecting) return;
    setSelected(null);
    setDetailError("");
    setActionError("");
    setActionSuccess("");
    setZoomOpen(false);
  };

  const refreshSelected = async (id: number) => {
    try {
      const full = await fetchAdminCardPaymentDetail(id);
      setSelected(full);
    } catch {
      // نتیجه اصلی عملیات در پیام موفقیت نمایش داده می‌شود.
    }
  };

  const handleApprove = async () => {
    if (!selected) return;
    setActionError("");
    setActionSuccess("");
    setApproving(true);
    try {
      const res = await approveAdminCardPayment(selected.id, approveNote.trim());
      setSelected(res.result);
      setActionSuccess(res.message || "پرداخت با موفقیت تایید شد.");
      setApproveNote("");
      await load();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "تایید پرداخت انجام نشد."));
      await refreshSelected(selected.id);
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    if (!selected) return;
    setActionError("");
    setActionSuccess("");
    if (!rejectReason.trim()) {
      setActionError("وارد کردن دلیل رد رسید الزامی است.");
      return;
    }
    setRejecting(true);
    try {
      const res = await rejectAdminCardPayment(selected.id, rejectReason.trim());
      setSelected(res.result);
      setActionSuccess(res.message || "رسید پرداخت رد شد.");
      setRejectReason("");
      await load();
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "رد رسید پرداخت انجام نشد."));
      await refreshSelected(selected.id);
    } finally {
      setRejecting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const canAct = selected?.status === "pending_review";

  return (
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">مدیریت پرداخت‌های کارت‌به‌کارت</h1>
          <p className="kp-admin-subtitle">
            بررسی رسیدهای واریز، تطبیق مبلغ با سفارش و تایید یا رد پرداخت با ثبت دلیل
          </p>
        </div>
        <div className="kp-admin-form-buttons">
          <span className="kp-admin-pill !text-[#4DA3FF]">
            {count.toLocaleString("fa-IR")} درخواست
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

      <div className="kp-admin-card !p-3">
        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => switchTab(tab.key)}
              className={`kp-admin-btn kp-admin-btn-sm ${
                statusTab === tab.key
                  ? "kp-admin-btn-primary"
                  : "kp-admin-btn-ghost"
              }`}
            >
              {tab.label}
              <span className="mr-1 rounded-full bg-black/15 px-1.5 py-0.5 text-[10px]">
                {(tabCounts[tab.countKey] || 0).toLocaleString("fa-IR")}
              </span>
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={applyFilters}
        className="kp-admin-card grid gap-4 md:grid-cols-2 lg:grid-cols-5"
      >
        <label className="kp-admin-field lg:col-span-2">
          <span className="kp-admin-label">
            جست‌وجو (شماره سفارش، موبایل، کد پیگیری، نام مشتری)
          </span>
          <div className="relative">
            <Search
              size={15}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B8C4D5]"
            />
            <input
              className={inputCls + " pr-9"}
              placeholder="FRV-... یا ۰۹۱۲... یا کد پیگیری"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </div>
        </label>
        <label className="kp-admin-field">
          <span className="kp-admin-label">از تاریخ ثبت</span>
          <input
            type="date"
            dir="ltr"
            className={inputCls}
            value={filters.date_from}
            onChange={(e) => setFilters({ ...filters, date_from: e.target.value })}
          />
        </label>
        <label className="kp-admin-field">
          <span className="kp-admin-label">تا تاریخ ثبت</span>
          <input
            type="date"
            dir="ltr"
            className={inputCls}
            value={filters.date_to}
            onChange={(e) => setFilters({ ...filters, date_to: e.target.value })}
          />
        </label>
        <label className="kp-admin-field">
          <span className="kp-admin-label">تطابق مبلغ</span>
          <select
            className={inputCls}
            value={filters.amount_mismatch}
            onChange={(e) =>
              setFilters({ ...filters, amount_mismatch: e.target.value })
            }
          >
            <option value="">همه</option>
            <option value="true">فقط نامطابق</option>
            <option value="false">فقط منطبق</option>
          </select>
        </label>
        <div className="kp-admin-form-buttons md:col-span-2 lg:col-span-5">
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
          <p className="kp-admin-hint">در حال دریافت درخواست‌های پرداخت...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="kp-admin-card !p-10 text-center">
          <CreditCard size={34} className="mx-auto text-[#4DA3FF]" />
          <p className="mt-3 text-[14px] font-semibold text-[#FFFFFF]">
            درخواست پرداخت کارت‌به‌کارتی یافت نشد
          </p>
          <p className="kp-admin-hint mt-2">
            فیلترها یا تب وضعیت را تغییر دهید. درخواست‌های جدید پس از ثبت رسید مشتریان اینجا
            نمایش داده می‌شوند.
          </p>
        </div>
      ) : (
        <div className="kp-admin-card kp-admin-table-card">
          <div className="kp-admin-table-wrap">
            <table className="kp-admin-table !min-w-[1150px]">
              <thead>
                <tr>
                  <th>سفارش / کد درخواست</th>
                  <th>مشتری</th>
                  <th>مبلغ سفارش</th>
                  <th>مبلغ واریزی</th>
                  <th>کد پیگیری</th>
                  <th>وضعیت</th>
                  <th>زمان ثبت رسید</th>
                  <th>بررسی‌کننده</th>
                  <th>عملیات</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div
                        className="font-mono text-[12px] font-semibold text-[#4DA3FF]"
                        dir="ltr"
                      >
                        {item.order.order_number}
                      </div>
                      <div className="kp-admin-cell-sub" dir="ltr">
                        {item.payment_code}
                      </div>
                    </td>
                    <td>
                      <div className="kp-admin-cell-main">
                        {item.customer_name || "مشتری"}
                      </div>
                      <div className="kp-admin-cell-sub" dir="ltr">
                        {item.customer_mobile || "—"}
                      </div>
                      <span
                        className={`kp-admin-badge mt-1 ${
                          item.customer_type === "user" ? "is-info" : "is-muted"
                        }`}
                      >
                        {item.customer_type === "user" ? "کاربر" : "مهمان"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap">
                      {formatPrice(item.expected_amount)}
                    </td>
                    <td className="whitespace-nowrap">
                      <div>{formatPrice(item.paid_amount)}</div>
                      {item.amount_mismatch && (
                        <span className="kp-admin-badge is-danger mt-1">
                          مبلغ نامطابق
                        </span>
                      )}
                    </td>
                    <td className="whitespace-nowrap font-mono text-[11.5px]" dir="ltr">
                      {item.tracking_code || "—"}
                    </td>
                    <td>
                      <span
                        className={`kp-admin-badge ${
                          statusStyles[item.status] || "is-muted"
                        }`}
                      >
                        {item.status_label ||
                          statusLabels[item.status] ||
                          item.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap text-[11.5px] text-[#C8D2E1]">
                      {formatDate(item.submitted_at || item.created_at)}
                    </td>
                    <td>
                      <div className="text-[11.5px] text-[#E5ECF6]">
                        {item.reviewed_by_name || "—"}
                      </div>
                      <div className="kp-admin-cell-sub">
                        {formatDate(item.reviewed_at)}
                      </div>
                    </td>
                    <td className="whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDetail(item)}
                        className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
                      >
                        <Eye size={14} />
                        بررسی و اقدام
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="kp-admin-pagination border-t border-[rgba(200,210,225,0.18)] px-4 py-3">
            <span>
              صفحه {page.toLocaleString("fa-IR")} از{" "}
              {totalPages.toLocaleString("fa-IR")}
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

      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-3 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="جزئیات درخواست پرداخت کارت‌به‌کارت"
          onClick={closeDetail}
        >
          <div
            className="kp-admin-card my-4 w-full max-w-6xl !p-4 md:!p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="kp-admin-hint">بررسی پرداخت کارت‌به‌کارت</p>
                <h2 className="kp-admin-title !text-[19px]">
                  سفارش{" "}
                  <span dir="ltr">{selected.order.order_number}</span>
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span
                    className={`kp-admin-badge ${
                      statusStyles[selected.status] || "is-muted"
                    }`}
                  >
                    {selected.status_label ||
                      statusLabels[selected.status] ||
                      selected.status}
                  </span>
                  {selected.amount_mismatch && (
                    <span className="kp-admin-badge is-danger">مبلغ نامطابق</span>
                  )}
                  <span className="kp-admin-hint" dir="ltr">
                    {selected.payment_code}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDetail}
                disabled={approving || rejecting}
                className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm"
                aria-label="بستن"
              >
                <X size={16} />
                بستن
              </button>
            </div>

            {detailLoading && (
              <div className="kp-admin-alert kp-admin-alert-info">
                در حال دریافت جزئیات کامل درخواست...
              </div>
            )}
            {detailError && (
              <div className="kp-admin-alert kp-admin-alert-error" role="alert">
                {detailError}
              </div>
            )}
            {actionError && (
              <div className="kp-admin-alert kp-admin-alert-error" role="alert">
                {actionError}
              </div>
            )}
            {actionSuccess && (
              <div className="kp-admin-alert kp-admin-alert-success" role="status">
                {actionSuccess}
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="space-y-4">
                <div className="rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/50 p-4">
                  <h3 className="kp-admin-section-title !mb-3 !text-[#4DA3FF]">
                    اطلاعات پرداخت
                  </h3>
                  <dl className="grid gap-3 text-[12px] sm:grid-cols-2">
                    <div>
                      <dt className="kp-admin-hint">مبلغ مورد انتظار سفارش</dt>
                      <dd className="mt-1 font-semibold text-white">
                        {formatPrice(selected.expected_amount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="kp-admin-hint">مبلغ اعلام‌شده واریزی</dt>
                      <dd
                        className={`mt-1 font-semibold ${
                          selected.amount_mismatch
                            ? "text-[#FFB3C0]"
                            : "text-white"
                        }`}
                      >
                        {formatPrice(selected.paid_amount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="kp-admin-hint">کد پیگیری / مرجع</dt>
                      <dd className="mt-1 font-mono text-white" dir="ltr">
                        {selected.tracking_code || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="kp-admin-hint">تاریخ و ساعت واریز</dt>
                      <dd className="mt-1 text-white">
                        {formatDate(selected.paid_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="kp-admin-hint">زمان ثبت رسید</dt>
                      <dd className="mt-1 text-white">
                        {formatDate(selected.submitted_at)}
                      </dd>
                    </div>
                    <div>
                      <dt className="kp-admin-hint">بررسی‌کننده</dt>
                      <dd className="mt-1 text-white">
                        {selected.reviewed_by_name || "—"}
                        {selected.reviewed_at
                          ? ` • ${formatDate(selected.reviewed_at)}`
                          : ""}
                      </dd>
                    </div>
                  </dl>
                  {selected.rejection_reason && (
                    <div className="kp-admin-alert kp-admin-alert-error mt-4 !mb-0">
                      دلیل رد: {selected.rejection_reason}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/50 p-4">
                  <h3 className="kp-admin-section-title !mb-3 !text-[#4DA3FF]">
                    سفارش و مشتری
                  </h3>
                  <dl className="grid gap-3 text-[12px] sm:grid-cols-2">
                    <div>
                      <dt className="kp-admin-hint">مشتری</dt>
                      <dd className="mt-1 text-white">
                        {selected.customer_name || selected.order.guest_name || "—"}
                        <span className="mr-1 text-[#9FB0C6]">
                          ({selected.customer_type === "user" ? "کاربر" : "مهمان"})
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt className="kp-admin-hint">موبایل</dt>
                      <dd className="mt-1 text-white" dir="ltr">
                        {selected.customer_mobile || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="kp-admin-hint">وضعیت سفارش</dt>
                      <dd className="mt-1 text-white">
                        {selected.order.status_label || selected.order.status} —{" "}
                        {selected.order.payment_status_label ||
                          selected.order.payment_status}
                      </dd>
                    </div>
                    <div>
                      <dt className="kp-admin-hint">مبلغ نهایی سفارش</dt>
                      <dd className="mt-1 text-white">
                        {formatPrice(selected.order.total_amount)}
                      </dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="kp-admin-hint">نشانی تحویل</dt>
                      <dd className="mt-1 leading-7 text-[#E5ECF6]">
                        {[
                          selected.order.guest_province,
                          selected.order.guest_city,
                          selected.order.guest_address,
                        ]
                          .filter(Boolean)
                          .join("، ") || "—"}
                        {selected.order.guest_postal_code
                          ? ` • کد پستی: ${selected.order.guest_postal_code}`
                          : ""}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-4 overflow-x-auto">
                    <table className="kp-admin-table !min-w-[420px]">
                      <thead>
                        <tr>
                          <th>محصول</th>
                          <th>رنگ / سایز</th>
                          <th>تعداد</th>
                          <th>مبلغ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selected.order.items || []).map((item) => (
                          <tr key={item.id}>
                            <td>{item.product_name_snapshot}</td>
                            <td>
                              {item.color || "—"} / {item.size || "—"}
                            </td>
                            <td>{item.quantity.toLocaleString("fa-IR")}</td>
                            <td>{formatPrice(item.total_price)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selected.status_history && selected.status_history.length > 0 && (
                  <div className="rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/50 p-4">
                    <h3 className="kp-admin-section-title !mb-3 !text-[#4DA3FF]">
                      تاریخچه وضعیت پرداخت
                    </h3>
                    <ul className="space-y-3">
                      {selected.status_history.map((row) => (
                        <li key={row.id} className="text-[12px]">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="kp-admin-badge is-info">
                              {row.to_status_label || row.to_status}
                            </span>
                            <span className="kp-admin-hint">
                              {formatDate(row.created_at)}
                            </span>
                            {row.changed_by_name && (
                              <span className="kp-admin-hint">
                                توسط {row.changed_by_name}
                              </span>
                            )}
                          </div>
                          {row.note && (
                            <p className="mt-1 leading-6 text-[#D5DEEC]">
                              {row.note}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>

              <section className="space-y-4">
                <div className="rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/50 p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="kp-admin-section-title !mb-0 !text-[#4DA3FF]">
                      تصویر رسید پرداخت
                    </h3>
                    {receiptUrl && (
                      <button
                        type="button"
                        className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
                        onClick={() => setZoomOpen(true)}
                      >
                        <Eye size={14} />
                        بزرگ‌نمایی
                      </button>
                    )}
                  </div>
                  {!selected.has_receipt ? (
                    <p className="kp-admin-hint">رسیدی برای این درخواست ثبت نشده است.</p>
                  ) : receiptLoading ? (
                    <p className="kp-admin-hint">در حال بارگذاری تصویر رسید...</p>
                  ) : receiptError ? (
                    <div className="kp-admin-alert kp-admin-alert-error !mb-0">
                      {receiptError}
                    </div>
                  ) : receiptUrl ? (
                    <button
                      type="button"
                      className="block w-full overflow-hidden rounded-xl border border-[rgba(200,210,225,0.22)] bg-black/20"
                      onClick={() => setZoomOpen(true)}
                      aria-label="بزرگ‌نمایی تصویر رسید"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- private receipt shown from authenticated blob URL */}
                      <img
                        src={receiptUrl}
                        alt="تصویر رسید پرداخت"
                        className="mx-auto max-h-[440px] w-auto max-w-full object-contain"
                      />
                    </button>
                  ) : (
                    <p className="kp-admin-hint">تصویر رسید در دسترس نیست.</p>
                  )}
                  <p className="kp-admin-hint mt-2">
                    تصویر رسید در فضای خصوصی ذخیره شده و فقط از طریق API احراز هویت‌شده قابل
                    مشاهده است.
                  </p>
                </div>

                {canAct ? (
                  <div className="space-y-4 rounded-xl border border-[rgba(77,163,255,0.35)] bg-[#1D2430]/70 p-4">
                    <div>
                      <h3 className="kp-admin-section-title !mb-2 !text-[#4DA3FF]">
                        تایید پرداخت
                      </h3>
                      <p className="kp-admin-hint mb-3">
                        با تایید، سفارش از طریق منطق رسمی «پرداخت موفق» پیش می‌رود، موجودی رزرو
                        به فروش تبدیل می‌شود، اعلان برای مشتری ارسال می‌گردد و رویداد در تاریخچه
                        سفارش و لاگ حسابرسی ثبت می‌شود. این عملیات فقط یک بار اعمال می‌شود.
                      </p>
                      <label className="kp-admin-field">
                        <span className="kp-admin-label">یادداشت تایید (اختیاری)</span>
                        <textarea
                          className={inputCls}
                          rows={2}
                          placeholder="مثلاً واریز در حساب تایید شد."
                          value={approveNote}
                          onChange={(e) => setApproveNote(e.target.value)}
                          disabled={approving || rejecting}
                        />
                      </label>
                      <div className="kp-admin-form-buttons mt-3">
                        <button
                          type="button"
                          className="kp-admin-btn kp-admin-btn-primary"
                          onClick={handleApprove}
                          disabled={approving || rejecting}
                        >
                          <CheckCircle2 size={15} />
                          {approving ? "در حال تایید..." : "تایید پرداخت و سفارش"}
                        </button>
                      </div>
                    </div>

                    <hr className="border-[rgba(200,210,225,0.18)]" />

                    <div>
                      <h3 className="kp-admin-section-title !mb-2 !text-[#FFB3C0]">
                        رد رسید پرداخت
                      </h3>
                      <p className="kp-admin-hint mb-3">
                        دلیل رد برای مشتری نمایش داده می‌شود و سفارش به وضعیت در انتظار پرداخت
                        بازمی‌گردد تا مشتری بتواند رسید جدید ارسال کند.
                      </p>
                      <label className="kp-admin-field">
                        <span className="kp-admin-label">
                          دلیل رد (الزامی برای مشتری)
                        </span>
                        <textarea
                          className={inputCls}
                          rows={2}
                          placeholder="مثلاً تصویر رسید ناخوانا است یا مبلغ واریز با سفارش تطابق ندارد."
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          disabled={approving || rejecting}
                        />
                      </label>
                      <div className="kp-admin-form-buttons mt-3">
                        <button
                          type="button"
                          className="kp-admin-btn kp-admin-btn-danger"
                          onClick={handleReject}
                          disabled={approving || rejecting}
                        >
                          <XCircle size={15} />
                          {rejecting ? "در حال رد رسید..." : "رد رسید پرداخت"}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[rgba(200,210,225,0.18)] bg-[#1D2430]/50 p-4">
                    <h3 className="kp-admin-section-title !mb-2 !text-[#4DA3FF]">
                      وضعیت بررسی
                    </h3>
                    <p className="kp-admin-hint leading-7">
                      {selected.status === "approved" &&
                        "این پرداخت قبلاً تایید شده است؛ امکان تایید دوباره وجود ندارد و عملیات تکراری اعمال نمی‌شود."}
                      {selected.status === "rejected" &&
                        "این رسید رد شده است؛ مشتری در صورت فعال بودن روش کارت‌به‌کارت می‌تواند درخواست و رسید جدید ثبت کند."}
                      {selected.status === "awaiting_payment" &&
                        "مشتری هنوز رسیدی برای این درخواست ثبت نکرده است."}
                      {selected.status === "cancelled" &&
                        "این درخواست پرداخت لغو شده است."}
                    </p>
                    <div className="mt-3 flex items-center gap-2 text-[12px] text-[#D5DEEC]">
                      <AlertCircle size={15} className="shrink-0 text-[#4DA3FF]" />
                      <span>اطلاعات قبلی درخواست و رسید برای پیگیری حفظ شده است.</span>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {zoomOpen && receiptUrl && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomOpen(false)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- private receipt shown from authenticated blob URL */}
          <img
            src={receiptUrl}
            alt="نمایش بزرگ تصویر رسید"
            className="max-h-[92vh] max-w-[94vw] rounded-xl object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          <button
            type="button"
            className="absolute left-4 top-4 rounded-full border border-white/25 bg-black/60 p-2 text-white"
            onClick={() => setZoomOpen(false)}
            aria-label="بستن بزرگ‌نمایی"
          >
            <X size={22} />
          </button>
        </div>
      )}
    </div>
  );
}
