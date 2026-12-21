"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  fetchAdminOrderDetail,
  updateAdminOrder,
  type AdminOrder,
  type AdminOrderUpdatePayload,
} from "@/lib/api/admin";
import { getResponseErrorMessage } from "@/lib/api-errors";
import {
  ArrowRight,
  Check,
  Save,
  Truck,
  User,
  Package,
  History,
  AlertCircle,
  ExternalLink,
  Copy,
  RefreshCw,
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

const CARRIER_OPTIONS: [string, string][] = [
  ["post", "پست ایران"],
  ["tipax", "تیپاکس"],
  ["chapar", "چاپار"],
  ["alopeyk", "الوپیک"],
  ["snapp", "اسنپ‌باکس"],
  ["other", "سایر"],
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

const toLocalInput = (value?: string | null) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const inputCls = "kp-admin-input";

const errorMessage = (err: unknown, fallback: string): string =>
  getResponseErrorMessage(err) || fallback;

export default function AdminOrderDetailPage() {
  const params = useParams();
  const orderId = String(params?.id || "");
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingShipment, setSavingShipment] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [copied, setCopied] = useState(false);

  const [statusForm, setStatusForm] = useState({
    status: "",
    status_note: "",
    cancellation_reason: "",
  });
  const [shipmentForm, setShipmentForm] = useState({
    carrier: "post",
    tracking_code: "",
    shipped_at: "",
    shipment_notes: "",
  });
  const [adminNote, setAdminNote] = useState("");

  const applyOrder = useCallback((o: AdminOrder) => {
    setOrder(o);
    setStatusForm({
      status: o.status,
      status_note: "",
      cancellation_reason: o.cancellation_reason || "",
    });
    setShipmentForm({
      carrier: o.shipment?.carrier || "post",
      tracking_code: o.shipment?.tracking_code || "",
      shipped_at: toLocalInput(o.shipment?.shipped_at),
      shipment_notes: o.shipment?.notes || "",
    });
    setAdminNote(o.admin_note || "");
  }, []);

  const load = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setLoadError("");
    try {
      const o = await fetchAdminOrderDetail(orderId);
      applyOrder(o);
    } catch (err: unknown) {
      setLoadError(errorMessage(err, "دریافت جزئیات سفارش انجام نشد."));
    } finally {
      setLoading(false);
    }
  }, [orderId, applyOrder]);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (message: string) => {
    setSuccess(message);
    setError("");
  };

  const saveStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setSavingStatus(true);
    setError("");
    setSuccess("");
    try {
      const payload: AdminOrderUpdatePayload = {
        status: statusForm.status,
        status_note: statusForm.status_note.trim(),
      };
      if (statusForm.status === "cancelled") {
        payload.cancellation_reason = statusForm.cancellation_reason.trim();
      }
      const updated = await updateAdminOrder(order.id, payload);
      applyOrder(updated);
      flash("وضعیت سفارش با موفقیت به‌روزرسانی و در تاریخچه ثبت شد.");
    } catch (err: unknown) {
      setError(errorMessage(err, "تغییر وضعیت سفارش انجام نشد."));
    } finally {
      setSavingStatus(false);
    }
  };

  const saveShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setSavingShipment(true);
    setError("");
    setSuccess("");
    try {
      const updated = await updateAdminOrder(order.id, {
        carrier: shipmentForm.carrier,
        tracking_code: shipmentForm.tracking_code.trim(),
        shipped_at: shipmentForm.shipped_at
          ? new Date(shipmentForm.shipped_at).toISOString()
          : null,
        shipment_notes: shipmentForm.shipment_notes.trim(),
      });
      applyOrder(updated);
      flash("اطلاعات ارسال و رهگیری با موفقیت ذخیره شد.");
    } catch (err: unknown) {
      setError(errorMessage(err, "ذخیره اطلاعات ارسال انجام نشد."));
    } finally {
      setSavingShipment(false);
    }
  };

  const saveAdminNote = async () => {
    if (!order) return;
    setSavingNote(true);
    setError("");
    setSuccess("");
    try {
      const updated = await updateAdminOrder(order.id, { admin_note: adminNote.trim() });
      setOrder(updated);
      setAdminNote(updated.admin_note || "");
      flash("توضیحات داخلی سفارش ذخیره شد.");
    } catch (err: unknown) {
      setError(errorMessage(err, "ذخیره توضیحات انجام نشد."));
    } finally {
      setSavingNote(false);
    }
  };

  const copyTracking = async () => {
    const code = order?.shipment?.tracking_code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="kp-admin-card flex flex-col items-center gap-3 !p-10">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-[#4DA3FF]/25 border-t-[#4DA3FF]" />
        <p className="kp-admin-hint">در حال دریافت جزئیات سفارش...</p>
      </div>
    );
  }

  if (loadError || !order) {
    return (
      <div className="kp-admin-page">
        <div>
          <Link href="/admin/orders" className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm">
            <ArrowRight size={14} />
            بازگشت به سفارش‌ها
          </Link>
        </div>
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">
          {loadError || "سفارش یافت نشد."}
        </div>
      </div>
    );
  }

  const itemsTotal = (order.items || []).reduce((sum, item) => sum + item.total_price, 0);

  return (
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div className="space-y-2">
          <Link href="/admin/orders" className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm -mr-2">
            <ArrowRight size={14} />
            بازگشت به فهرست سفارش‌ها
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="kp-admin-title">
              سفارش <span dir="ltr" className="font-mono text-[#4DA3FF]">{order.order_number}</span>
            </h1>
            <span className="kp-admin-badge is-info">
              {order.status_label || STATUS_OPTIONS.find(([k]) => k === order.status)?.[1] || order.status}
            </span>
            <span className={`kp-admin-badge ${
              order.payment_status === "successful" ? "is-success" : "is-gold"
            }`}>
              {order.payment_status_label || PAYMENT_LABELS[order.payment_status] || order.payment_status}
            </span>
          </div>
          <p className="kp-admin-hint">
            ثبت‌شده در {formatDate(order.created_at)}
            {order.paid_at ? ` • تایید پرداخت: ${formatDate(order.paid_at)}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="kp-admin-btn kp-admin-btn-secondary"
        >
          <RefreshCw size={15} />
          به‌روزرسانی
        </button>
      </div>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">
          <AlertCircle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="kp-admin-alert kp-admin-alert-success" role="status">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section className="kp-admin-card">
            <h2 className="kp-admin-section-title mb-4">
              <Package size={16} className="text-[#4DA3FF]" />
              اقلام سفارش
            </h2>
            <div className="kp-admin-table-wrap rounded-xl border border-[rgba(200,210,225,0.18)]">
              <table className="kp-admin-table !min-w-[620px]">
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
                  {(order.items || []).map((item) => (
                    <tr key={item.id}>
                      <td>{item.product_name_snapshot || item.product_name || "—"}</td>
                      <td>{item.color || "—"}</td>
                      <td>{item.size || "—"}</td>
                      <td>{item.quantity.toLocaleString("fa-IR")}</td>
                      <td>{formatPrice(item.unit_price)}</td>
                      <td className="font-bold text-[#4DA3FF]">{formatPrice(item.total_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mr-auto mt-4 max-w-xs space-y-2 text-[12.5px]">
              <div className="flex justify-between text-[#C8D2E1]">
                <span>جمع کالاها</span>
                <span>{formatPrice(order.subtotal ?? itemsTotal)}</span>
              </div>
              <div className="flex justify-between text-[#C8D2E1]">
                <span>هزینه ارسال</span>
                <span>{order.shipping_cost === 0 ? "رایگان" : formatPrice(order.shipping_cost || 0)}</span>
              </div>
              {!!order.discount_amount && (
                <div className="flex justify-between text-emerald-300">
                  <span>تخفیف</span>
                  <span>- {formatPrice(order.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-[rgba(200,210,225,0.18)] pt-2 font-bold text-[#FFFFFF]">
                <span>مبلغ نهایی</span>
                <span className="text-[#4DA3FF]">{formatPrice(order.total_amount)}</span>
              </div>
            </div>
          </section>

          <section className="kp-admin-card">
            <h2 className="kp-admin-section-title mb-4">
              <Check size={16} className="text-[#4DA3FF]" />
              تایم‌لاین وضعیت
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {(order.timeline || []).map((step) => (
                <div
                  key={step.key}
                  className={`rounded-lg border p-3 ${
                    step.completed
                      ? "border-[#4DA3FF]/35 bg-[#4DA3FF]/5"
                      : "border-[#3C4A60] bg-[#1D2430]/30 opacity-55"
                  } ${step.current ? "ring-1 ring-[#4DA3FF]/60" : ""}`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={`w-5 h-5 rounded-full grid place-items-center border ${
                      step.completed
                        ? "bg-[#4DA3FF] border-[#4DA3FF] text-[#0F1724]"
                        : "border-[#44536D] text-transparent"
                    }`}>
                      <Check size={11} />
                    </span>
                    <b className="text-[12px] text-[#FFFFFF]">{step.label}</b>
                  </div>
                  <small className="text-[11px] leading-6 text-[#C8D2E1]">
                    {step.at ? formatDate(step.at) : step.completed ? "انجام شده" : "در انتظار"}
                  </small>
                </div>
              ))}
            </div>
          </section>

          <section className="kp-admin-card">
            <h2 className="kp-admin-section-title mb-4">
              <History size={16} className="text-[#4DA3FF]" />
              تاریخچه تغییر وضعیت (غیرقابل ویرایش)
            </h2>
            {order.status_history && order.status_history.length > 0 ? (
              <ol className="space-y-4">
                {order.status_history.map((item) => (
                  <li key={item.id} className="flex gap-3">
                    <span className="w-2 h-2 rounded-full bg-[#4DA3FF] mt-1.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <b className="text-[12.5px] text-[#FFFFFF]">
                          {item.from_status && item.from_status !== item.to_status
                            ? `${STATUS_OPTIONS.find(([k]) => k === item.from_status)?.[1] || item.from_status} ← ${item.to_status_label || STATUS_OPTIONS.find(([k]) => k === item.to_status)?.[1] || item.to_status}`
                            : item.to_status_label || STATUS_OPTIONS.find(([k]) => k === item.to_status)?.[1] || item.to_status}
                        </b>
                        <small className="text-[11px] text-[#C8D2E1]">{formatDate(item.created_at)}</small>
                      </div>
                      {item.note && <p className="mt-1 text-[12px] leading-7 text-[#C8D2E1]">{item.note}</p>}
                      {(item.changed_by_name || item.changed_by_mobile) && (
                        <p className="mt-1 text-[11px] text-[#C8D2E1]" dir="auto">
                          تغییردهنده: {item.changed_by_name || item.changed_by_mobile}
                          {item.changed_by_name && item.changed_by_mobile ? ` (${item.changed_by_mobile})` : ""}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="kp-admin-hint">تاریخچه‌ای ثبت نشده است.</p>
            )}
          </section>
        </div>

        <div className="space-y-5">
          <section className="kp-admin-card">
            <h2 className="kp-admin-section-title mb-4">
              <User size={16} className="text-[#4DA3FF]" />
              مشتری و نشانی تحویل
            </h2>
            <dl className="space-y-2.5 text-[12px]">
              <div><dt className="text-[#FFFFFF]/65">مشتری</dt><dd className="text-[#FFFFFF] mt-0.5">{order.user_name || order.guest_name || "مشتری مهمان"}</dd></div>
              <div><dt className="text-[#FFFFFF]/65">موبایل</dt><dd className="text-[#FFFFFF] mt-0.5" dir="ltr">{order.user_mobile || order.guest_mobile || "—"}</dd></div>
              {order.user_email && <div><dt className="text-[#FFFFFF]/65">ایمیل</dt><dd className="text-[#FFFFFF] mt-0.5" dir="ltr">{order.user_email}</dd></div>}
              <div><dt className="text-[#FFFFFF]/65">گیرنده</dt><dd className="text-[#FFFFFF] mt-0.5">{order.guest_name || "—"}</dd></div>
              <div><dt className="text-[#FFFFFF]/65">استان / شهر</dt><dd className="text-[#FFFFFF] mt-0.5">{[order.guest_province, order.guest_city].filter(Boolean).join(" / ") || "—"}</dd></div>
              <div><dt className="text-[#FFFFFF]/65">نشانی</dt><dd className="text-[#FFFFFF] mt-0.5 leading-7">{order.guest_address || "—"}</dd></div>
              <div><dt className="text-[#FFFFFF]/65">کد پستی</dt><dd className="text-[#FFFFFF] mt-0.5" dir="ltr">{order.guest_postal_code || "—"}</dd></div>
              <div><dt className="text-[#FFFFFF]/65">وضعیت موجودی</dt><dd className="text-[#FFFFFF] mt-0.5">{order.inventory_state || "—"}</dd></div>
              {order.cancellation_reason && (
                <div><dt className="text-[#FFFFFF]/65">دلیل لغو</dt><dd className="text-[#FFC5CF] mt-0.5 leading-7">{order.cancellation_reason}</dd></div>
              )}
            </dl>
            {order.user && (
              <Link
                href="/admin/customers"
                className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm mt-4"
              >
                مشاهده پرونده مشتری در بخش مشتریان
              </Link>
            )}
          </section>

          <section className="kp-admin-card">
            <h2 className="kp-admin-section-title mb-4">
              <Truck size={16} className="text-[#4DA3FF]" />
              اطلاعات ارسال و رهگیری
            </h2>
            {order.shipment?.tracking_code && (
              <div className="mb-4 space-y-2 rounded-xl border border-[#4DA3FF]/25 bg-[#1D2430] p-3">
                <div className="flex items-center justify-between gap-2">
                  <small className="text-[11px] text-[#C8D2E1]">کد رهگیری ثبت‌شده</small>
                  <button
                    type="button"
                    onClick={copyTracking}
                    className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm !h-7 !px-2"
                  >
                    <Copy size={12} />
                    {copied ? "کپی شد" : "کپی"}
                  </button>
                </div>
                <b className="block font-mono text-[13px] text-[#FFFFFF]" dir="ltr">{order.shipment.tracking_code}</b>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[#C8D2E1]">{order.shipment.carrier_label}</span>
                  {order.shipment.tracking_url && (
                    <a
                      href={order.shipment.tracking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11.5px] text-cyan-300 hover:underline"
                    >
                      پیگیری آنلاین
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
            )}
            <form onSubmit={saveShipment} className="space-y-3">
              <label className="kp-admin-field">
                <span className="kp-admin-label">شرکت حمل‌ونقل</span>
                <select
                  className={inputCls}
                  value={shipmentForm.carrier}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, carrier: e.target.value })}
                >
                  {CARRIER_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">کد رهگیری پستی</span>
                <input
                  dir="ltr"
                  className={inputCls}
                  placeholder="مثلاً 1234567890"
                  value={shipmentForm.tracking_code}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, tracking_code: e.target.value })}
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">تاریخ ارسال</span>
                <input
                  type="datetime-local"
                  dir="ltr"
                  className={inputCls}
                  value={shipmentForm.shipped_at}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, shipped_at: e.target.value })}
                />
              </label>
              <label className="kp-admin-field">
                <span className="kp-admin-label">توضیحات ارسال (نمایش به مشتری)</span>
                <textarea
                  rows={2}
                  className={inputCls}
                  value={shipmentForm.shipment_notes}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, shipment_notes: e.target.value })}
                />
              </label>
              <button
                type="submit"
                disabled={savingShipment}
                className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-block"
              >
                <Save size={14} />
                {savingShipment ? "در حال ذخیره..." : "ذخیره اطلاعات ارسال"}
              </button>
            </form>
          </section>

          <section className="kp-admin-card">
            <h2 className="kp-admin-section-title mb-4">تغییر وضعیت سفارش</h2>
            <form onSubmit={saveStatus} className="space-y-3">
              <label className="kp-admin-field">
                <span className="kp-admin-label">وضعیت جدید</span>
                <select
                  className={inputCls}
                  value={statusForm.status}
                  onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                >
                  {STATUS_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              {statusForm.status === "cancelled" && (
                <label className="kp-admin-field">
                  <span className="kp-admin-label">دلیل لغو</span>
                  <textarea
                    rows={2}
                    className={inputCls}
                    value={statusForm.cancellation_reason}
                    onChange={(e) => setStatusForm({ ...statusForm, cancellation_reason: e.target.value })}
                  />
                </label>
              )}
              <label className="kp-admin-field">
                <span className="kp-admin-label">توضیح این تغییر (در تاریخچه ثبت می‌شود)</span>
                <input
                  className={inputCls}
                  placeholder="مثلاً بسته‌بندی و تحویل به پست"
                  value={statusForm.status_note}
                  onChange={(e) => setStatusForm({ ...statusForm, status_note: e.target.value })}
                />
              </label>
              {statusForm.status === "shipped" && !order.shipment?.tracking_code && (
                <p className="kp-admin-alert kp-admin-alert-info">
                  برای ثبت وضعیت «ارسال‌شده» ابتدا کد رهگیری را در بخش اطلاعات ارسال ذخیره کنید.
                </p>
              )}
              <button
                type="submit"
                disabled={savingStatus || statusForm.status === order.status}
                className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-block"
              >
                <Save size={14} />
                {savingStatus ? "در حال ثبت..." : statusForm.status === order.status ? "وضعیت بدون تغییر است" : "ثبت تغییر وضعیت"}
              </button>
            </form>
          </section>

          <section className="kp-admin-card">
            <h2 className="kp-admin-section-title mb-4">توضیحات داخلی مدیر</h2>
            <textarea
              rows={3}
              className={inputCls}
              placeholder="این توضیحات فقط برای مدیران نمایش داده می‌شود."
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
            />
            <button
              type="button"
              onClick={saveAdminNote}
              disabled={savingNote}
              className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-block mt-3"
            >
              <Save size={14} />
              {savingNote ? "در حال ذخیره..." : "ذخیره توضیحات"}
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
