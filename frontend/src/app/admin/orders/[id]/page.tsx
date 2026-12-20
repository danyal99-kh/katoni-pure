"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  fetchAdminOrderDetail,
  updateAdminOrder,
  type AdminOrder,
} from "@/lib/api/admin";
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

const inputCls =
  "w-full px-3 py-2.5 rounded-lg bg-[#090D18] border border-[#263B61] text-sm text-[#FFFFFF] placeholder:text-[#777] focus:border-[#4DA3FF] focus:outline-none";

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
    } catch (err: any) {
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
      const payload: any = {
        status: statusForm.status,
        status_note: statusForm.status_note.trim(),
      };
      if (statusForm.status === "cancelled") {
        payload.cancellation_reason = statusForm.cancellation_reason.trim();
      }
      const updated = await updateAdminOrder(order.id, payload);
      applyOrder(updated);
      flash("وضعیت سفارش با موفقیت به‌روزرسانی و در تاریخچه ثبت شد.");
    } catch (err: any) {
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
    } catch (err: any) {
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
    } catch (err: any) {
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
      <div className="bg-[#101B35] border border-[#1B2944] rounded-xl p-10 flex flex-col items-center gap-3">
        <span className="w-8 h-8 rounded-full border-2 border-[#4DA3FF]/25 border-t-[#4DA3FF] animate-spin" />
        <p className="text-xs text-[#FFFFFF]/60">در حال دریافت جزئیات سفارش...</p>
      </div>
    );
  }

  if (loadError || !order) {
    return (
      <div className="space-y-4">
        <Link href="/admin/orders" className="inline-flex items-center gap-2 text-xs text-[#4DA3FF]">
          <ArrowRight size={14} />
          بازگشت به سفارش‌ها
        </Link>
        <div className="p-4 rounded-xl bg-[#263B61]/20 border border-[#263B61]/40 text-sm text-[#FFD4DC]">
          {loadError || "سفارش یافت نشد."}
        </div>
      </div>
    );
  }

  const itemsTotal = (order.items || []).reduce((sum, item) => sum + item.total_price, 0);

  return (
    <div className="space-y-6 pb-14">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div className="space-y-2">
          <Link href="/admin/orders" className="inline-flex items-center gap-1.5 text-xs text-[#4DA3FF] hover:underline">
            <ArrowRight size={14} />
            بازگشت به فهرست سفارش‌ها
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-bold text-[#FFFFFF]">
              سفارش <span dir="ltr" className="font-mono text-[#4DA3FF]">{order.order_number}</span>
            </h1>
            <span className="px-2.5 py-1 rounded-full border border-[#4DA3FF]/35 bg-[#4DA3FF]/10 text-[10px] text-[#4DA3FF]">
              {order.status_label || STATUS_OPTIONS.find(([k]) => k === order.status)?.[1] || order.status}
            </span>
            <span className={`px-2.5 py-1 rounded-full border text-[10px] ${
              order.payment_status === "successful"
                ? "border-emerald-600/40 bg-emerald-600/15 text-emerald-300"
                : "border-yellow-500/30 bg-yellow-500/10 text-yellow-300"
            }`}>
              {order.payment_status_label || PAYMENT_LABELS[order.payment_status] || order.payment_status}
            </span>
          </div>
          <p className="text-[11px] text-[#FFFFFF]/55">
            ثبت‌شده در {formatDate(order.created_at)}
            {order.paid_at ? ` • تایید پرداخت: ${formatDate(order.paid_at)}` : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="px-3 py-2 rounded-lg bg-[#101B35] border border-[#1B2944] text-xs text-[#FFFFFF]/80 hover:border-[#4DA3FF] transition"
        >
          به‌روزرسانی
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-[#263B61]/20 border border-[#263B61]/40 text-sm text-[#FFD4DC] flex items-center gap-2">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="p-3 rounded-lg bg-emerald-900/20 border border-emerald-600/40 text-sm text-emerald-200">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#FFFFFF] mb-4 flex items-center gap-2">
              <Package size={16} className="text-[#4DA3FF]" />
              اقلام سفارش
            </h2>
            <div className="overflow-x-auto rounded-lg border border-[#1B2944]">
              <table className="w-full text-xs text-right min-w-[620px]">
                <thead className="bg-[#090D18]/60 text-[10px] text-[#FFFFFF]/55">
                  <tr>
                    <th className="p-3 font-medium">محصول</th>
                    <th className="p-3 font-medium">رنگ</th>
                    <th className="p-3 font-medium">سایز</th>
                    <th className="p-3 font-medium">تعداد</th>
                    <th className="p-3 font-medium">قیمت واحد</th>
                    <th className="p-3 font-medium">جمع</th>
                  </tr>
                </thead>
                <tbody>
                  {(order.items || []).map((item) => (
                    <tr key={item.id} className="border-t border-[#1B2944]">
                      <td className="p-3 text-[#FFFFFF]">{item.product_name_snapshot || item.product_name || "—"}</td>
                      <td className="p-3 text-[#FFFFFF]/70">{item.color || "—"}</td>
                      <td className="p-3 text-[#FFFFFF]/70">{item.size || "—"}</td>
                      <td className="p-3 text-[#FFFFFF]/70">{item.quantity.toLocaleString("fa-IR")}</td>
                      <td className="p-3 text-[#FFFFFF]/70">{formatPrice(item.unit_price)}</td>
                      <td className="p-3 text-[#4DA3FF] font-bold">{formatPrice(item.total_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 mr-auto max-w-xs space-y-2 text-xs">
              <div className="flex justify-between text-[#FFFFFF]/60">
                <span>جمع کالاها</span>
                <span>{formatPrice(order.subtotal ?? itemsTotal)}</span>
              </div>
              <div className="flex justify-between text-[#FFFFFF]/60">
                <span>هزینه ارسال</span>
                <span>{order.shipping_cost === 0 ? "رایگان" : formatPrice(order.shipping_cost || 0)}</span>
              </div>
              {!!order.discount_amount && (
                <div className="flex justify-between text-emerald-300">
                  <span>تخفیف</span>
                  <span>- {formatPrice(order.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-[#1B2944] text-[#FFFFFF] font-bold">
                <span>مبلغ نهایی</span>
                <span className="text-[#4DA3FF]">{formatPrice(order.total_amount)}</span>
              </div>
            </div>
          </section>

          <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#FFFFFF] mb-4 flex items-center gap-2">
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
                      : "border-[#1B2944] bg-[#090D18]/30 opacity-55"
                  } ${step.current ? "ring-1 ring-[#4DA3FF]/60" : ""}`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className={`w-5 h-5 rounded-full grid place-items-center border ${
                      step.completed
                        ? "bg-[#4DA3FF] border-[#4DA3FF] text-[#090D18]"
                        : "border-[#263B61] text-transparent"
                    }`}>
                      <Check size={11} />
                    </span>
                    <b className="text-[11px] text-[#FFFFFF]">{step.label}</b>
                  </div>
                  <small className="text-[9px] text-[#FFFFFF]/55">
                    {step.at ? formatDate(step.at) : step.completed ? "انجام شده" : "در انتظار"}
                  </small>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#FFFFFF] mb-4 flex items-center gap-2">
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
                        <b className="text-xs text-[#FFFFFF]">
                          {item.from_status && item.from_status !== item.to_status
                            ? `${STATUS_OPTIONS.find(([k]) => k === item.from_status)?.[1] || item.from_status} ← ${item.to_status_label || STATUS_OPTIONS.find(([k]) => k === item.to_status)?.[1] || item.to_status}`
                            : item.to_status_label || STATUS_OPTIONS.find(([k]) => k === item.to_status)?.[1] || item.to_status}
                        </b>
                        <small className="text-[10px] text-[#FFFFFF]/45">{formatDate(item.created_at)}</small>
                      </div>
                      {item.note && <p className="text-[11px] text-[#FFFFFF]/65 mt-1">{item.note}</p>}
                      {(item.changed_by_name || item.changed_by_mobile) && (
                        <p className="text-[10px] text-[#FFFFFF]/40 mt-1" dir="auto">
                          تغییردهنده: {item.changed_by_name || item.changed_by_mobile}
                          {item.changed_by_name && item.changed_by_mobile ? ` (${item.changed_by_mobile})` : ""}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-xs text-[#FFFFFF]/50">تاریخچه‌ای ثبت نشده است.</p>
            )}
          </section>
        </div>

        <div className="space-y-6">
          <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#FFFFFF] mb-4 flex items-center gap-2">
              <User size={16} className="text-[#4DA3FF]" />
              مشتری و نشانی تحویل
            </h2>
            <dl className="space-y-2.5 text-[11px]">
              <div><dt className="text-[#FFFFFF]/45">مشتری</dt><dd className="text-[#FFFFFF] mt-0.5">{order.user_name || order.guest_name || "مشتری مهمان"}</dd></div>
              <div><dt className="text-[#FFFFFF]/45">موبایل</dt><dd className="text-[#FFFFFF] mt-0.5" dir="ltr">{order.user_mobile || order.guest_mobile || "—"}</dd></div>
              {order.user_email && <div><dt className="text-[#FFFFFF]/45">ایمیل</dt><dd className="text-[#FFFFFF] mt-0.5" dir="ltr">{order.user_email}</dd></div>}
              <div><dt className="text-[#FFFFFF]/45">گیرنده</dt><dd className="text-[#FFFFFF] mt-0.5">{order.guest_name || "—"}</dd></div>
              <div><dt className="text-[#FFFFFF]/45">استان / شهر</dt><dd className="text-[#FFFFFF] mt-0.5">{[order.guest_province, order.guest_city].filter(Boolean).join(" / ") || "—"}</dd></div>
              <div><dt className="text-[#FFFFFF]/45">نشانی</dt><dd className="text-[#FFFFFF] mt-0.5 leading-7">{order.guest_address || "—"}</dd></div>
              <div><dt className="text-[#FFFFFF]/45">کد پستی</dt><dd className="text-[#FFFFFF] mt-0.5" dir="ltr">{order.guest_postal_code || "—"}</dd></div>
              <div><dt className="text-[#FFFFFF]/45">وضعیت موجودی</dt><dd className="text-[#FFFFFF] mt-0.5">{order.inventory_state || "—"}</dd></div>
              {order.cancellation_reason && (
                <div><dt className="text-[#FFFFFF]/45">دلیل لغو</dt><dd className="text-[#FFC5CF] mt-0.5 leading-7">{order.cancellation_reason}</dd></div>
              )}
            </dl>
            {order.user && (
              <Link
                href="/admin/customers"
                className="inline-flex mt-4 text-[11px] text-[#4DA3FF] hover:underline"
              >
                مشاهده پرونده مشتری در بخش مشتریان
              </Link>
            )}
          </section>

          <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#FFFFFF] mb-4 flex items-center gap-2">
              <Truck size={16} className="text-[#4DA3FF]" />
              اطلاعات ارسال و رهگیری
            </h2>
            {order.shipment?.tracking_code && (
              <div className="mb-4 p-3 rounded-lg bg-[#090D18] border border-[#4DA3FF]/25 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <small className="text-[10px] text-[#FFFFFF]/50">کد رهگیری ثبت‌شده</small>
                  <button
                    type="button"
                    onClick={copyTracking}
                    className="inline-flex items-center gap-1 text-[10px] text-[#4DA3FF] hover:underline"
                  >
                    <Copy size={12} />
                    {copied ? "کپی شد" : "کپی"}
                  </button>
                </div>
                <b className="block text-sm text-[#FFFFFF] font-mono" dir="ltr">{order.shipment.tracking_code}</b>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[10px] text-[#FFFFFF]/55">{order.shipment.carrier_label}</span>
                  {order.shipment.tracking_url && (
                    <a
                      href={order.shipment.tracking_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-cyan-300 hover:underline"
                    >
                      پیگیری آنلاین
                      <ExternalLink size={11} />
                    </a>
                  )}
                </div>
              </div>
            )}
            <form onSubmit={saveShipment} className="space-y-3">
              <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                <span>شرکت حمل‌ونقل</span>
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
              <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                <span>کد رهگیری پستی</span>
                <input
                  dir="ltr"
                  className={inputCls}
                  placeholder="مثلاً 1234567890"
                  value={shipmentForm.tracking_code}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, tracking_code: e.target.value })}
                />
              </label>
              <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                <span>تاریخ ارسال</span>
                <input
                  type="datetime-local"
                  dir="ltr"
                  className={inputCls}
                  value={shipmentForm.shipped_at}
                  onChange={(e) => setShipmentForm({ ...shipmentForm, shipped_at: e.target.value })}
                />
              </label>
              <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                <span>توضیحات ارسال (نمایش به مشتری)</span>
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
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#4DA3FF] text-[#090D18] text-xs font-bold disabled:opacity-50 hover:opacity-90 transition"
              >
                <Save size={14} />
                {savingShipment ? "در حال ذخیره..." : "ذخیره اطلاعات ارسال"}
              </button>
            </form>
          </section>

          <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#FFFFFF] mb-4">تغییر وضعیت سفارش</h2>
            <form onSubmit={saveStatus} className="space-y-3">
              <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                <span>وضعیت جدید</span>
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
                <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                  <span>دلیل لغو</span>
                  <textarea
                    rows={2}
                    className={inputCls}
                    value={statusForm.cancellation_reason}
                    onChange={(e) => setStatusForm({ ...statusForm, cancellation_reason: e.target.value })}
                  />
                </label>
              )}
              <label className="block text-[11px] text-[#FFFFFF]/70 space-y-1.5">
                <span>توضیح این تغییر (در تاریخچه ثبت می‌شود)</span>
                <input
                  className={inputCls}
                  placeholder="مثلاً بسته‌بندی و تحویل به پست"
                  value={statusForm.status_note}
                  onChange={(e) => setStatusForm({ ...statusForm, status_note: e.target.value })}
                />
              </label>
              {statusForm.status === "shipped" && !order.shipment?.tracking_code && (
                <p className="text-[10px] text-[#4DA3FF] leading-6 bg-[#4DA3FF]/10 border border-[#4DA3FF]/25 rounded-lg p-2.5">
                  برای ثبت وضعیت «ارسال‌شده» ابتدا کد رهگیری را در بخش اطلاعات ارسال ذخیره کنید.
                </p>
              )}
              <button
                type="submit"
                disabled={savingStatus || statusForm.status === order.status}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-[#4DA3FF] text-[#4DA3FF] text-xs font-bold disabled:opacity-40 hover:bg-[#4DA3FF]/10 transition"
              >
                <Save size={14} />
                {savingStatus ? "در حال ثبت..." : statusForm.status === order.status ? "وضعیت بدون تغییر است" : "ثبت تغییر وضعیت"}
              </button>
            </form>
          </section>

          <section className="bg-[#101B35] border border-[#1B2944] rounded-xl p-5">
            <h2 className="text-sm font-bold text-[#FFFFFF] mb-4">توضیحات داخلی مدیر</h2>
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
              className="mt-3 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#090D18] border border-[#263B61] text-xs text-[#FFFFFF]/80 disabled:opacity-50 hover:border-[#4DA3FF] transition"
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
