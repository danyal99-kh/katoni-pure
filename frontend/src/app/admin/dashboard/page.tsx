"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchDashboardStats, fetchAdminOrders, type AdminOrder, type DashboardStats } from "@/lib/api/admin";
import {
  ShoppingCart,
  Package,
  CreditCard,
  Users,
  Bell,
  Percent,
  Image as LucideImage,
  Tag,
} from "lucide-react";

type StatCard = {
  title: string;
  value: string | number;
  subtitle: string;
  icon: React.ElementType;
  color: string;
  trend?: { label: string; value: number; up: boolean };
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  awaiting_payment: "در انتظار پرداخت",
  pending_review: "در انتظار بررسی",
  approved: "تایید شده",
  preparing: "در حال آماده‌سازی",
  ready_to_ship: "آماده ارسال",
  handed_to_post: "تحویل به شرکت حمل‌ونقل",
  shipped: "ارسال‌شده",
  delivered: "تحویل‌شده",
  cancelled: "لغوشده یا ناموفق",
};

const formatPrice = (value: number) =>
  `${Number(value || 0).toLocaleString("fa-IR")} تومان`;

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentOrders, setRecentOrders] = useState<AdminOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchDashboardStats().catch(() => null),
      fetchAdminOrders({ page: 1 }).catch(() => null),
    ])
      .then(([statsRes, ordersRes]) => {
        setStats(statsRes);
        setRecentOrders(ordersRes?.results ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  const cards: StatCard[] = [
    {
      title: "کل سفارش‌ها",
      value: stats?.total_orders ?? 0,
      subtitle: "ثبت‌شده در سیستم",
      icon: ShoppingCart,
      color: "#4DA3FF",
      trend: { label: "۷ روز اخیر", value: stats?.orders_7d ?? 0, up: true },
    },
    {
      title: "در انتظار پرداخت",
      value: stats?.pending_orders ?? 0,
      subtitle: "نیازمند بررسی",
      icon: CreditCard,
      color: "#44536D",
      trend: { label: "۲۴ ساعت اخیر", value: stats?.orders_24h ?? 0, up: false },
    },
    {
      title: "مبلغ فروش‌ها",
      value: formatPrice(stats?.total_sales ?? 0),
      subtitle: "پرداخت‌های موفق",
      icon: Percent,
      color: "#2B3544",
    },
    {
      title: "محصولات",
      value: stats?.total_products ?? 0,
      subtitle: `${stats?.published_products ?? 0} منتشرشده`,
      icon: Package,
      color: "#4DA3FF",
    },
    {
      title: "کاربران",
      value: stats?.total_users ?? 0,
      subtitle: "ثبت‌نام کرده‌اند",
      icon: Users,
      color: "#44536D",
    },
    {
      title: "تخفیف‌های فعال",
      value: stats?.active_discounts ?? 0,
      subtitle: "کد تخفیف فعال",
      icon: Bell,
      color: "#2B3544",
    },
  ];

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-[400px]">
        <div className="animate-pulse rounded-full h-12 w-12 bg-[#4DA3FF]"></div>
        <p className="kp-admin-hint mt-4">بارگذاری داشبورد...</p>
      </div>
    );
  }

  return (
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">داشبورد مدیریت</h1>
          <p className="kp-admin-subtitle">
            بررسی کلی وضعیت فروشگاه KATONI PURE
          </p>
        </div>
        <div className="kp-admin-form-buttons">
          <Link href="/" className="kp-admin-btn kp-admin-btn-secondary">
            مشاهده سایت
          </Link>
          <Link href="/admin/orders" className="kp-admin-btn kp-admin-btn-outline">
            سفارش‌ها
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
        {cards.map((card) => (
          <div
            key={card.title}
            className="kp-admin-card transition hover:border-[#4DA3FF]/50"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 rounded-lg bg-[#1D2430]/50 text-[#4DA3FF]">
                <card.icon size={20} strokeWidth={2} />
              </div>
            </div>
            <p className="mb-1 text-[12px] font-semibold tracking-wide text-[#C8D2E1]">
              {card.title}
            </p>
            <p className="text-3xl font-bold text-[#FFFFFF]">{card.value}</p>
            <p className="kp-admin-hint mt-1">{card.subtitle}</p>
            {card.trend && (
              <div className="mt-4 flex items-center gap-1 border-t border-[rgba(200,210,225,0.18)] pt-3">
                <span className="text-[11px] font-semibold text-[#4DA3FF]">
                  {card.trend.value}
                </span>
                <span className="text-[11px] text-[#B8C4D5]">{card.trend.label}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="kp-admin-card">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="kp-admin-section-title !mb-0">سفارش‌های اخیر</h2>
            <Link href="/admin/orders" className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm">
              مشاهده همه <span>→</span>
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="kp-admin-hint">هنوز سفارشی ثبت نشده است.</p>
          ) : (
            <div className="space-y-4">
              {recentOrders.slice(0, 3).map((order, i) => (
                <Link
                  key={order.id}
                  href={`/admin/orders/${order.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[rgba(200,210,225,0.14)] p-3 no-underline transition hover:border-[#4DA3FF]/50 hover:bg-[#4DA3FF]/5"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#1D2430] flex items-center justify-center text-xs font-bold text-[#4DA3FF]">
                      {i + 1}
                    </div>
                    <div>
                      <p className="text-[13px] font-semibold text-[#FFFFFF]">سفارش #{order.order_number}</p>
                      <p className="text-[11.5px] text-[#B8C4D5]" dir="ltr">
                        {order.user_mobile || order.guest_mobile || order.guest_name || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-[13px] font-bold text-[#FFFFFF]">
                      {formatPrice(order.total_amount)}
                    </p>
                    <span className="text-[11px] font-medium text-[#4DA3FF]">
                      {ORDER_STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="kp-admin-card">
          <h2 className="kp-admin-section-title mb-5">عملیات سریع</h2>
          <div className="grid grid-cols-2 gap-4">
            <Link href="/admin/products" className="group flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-xl border border-[rgba(200,210,225,0.18)] p-4 text-decoration-none transition hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10">
              <Package size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[12px] font-semibold text-[#FFFFFF]/90 group-hover:text-[#4DA3FF]">
                افزودن محصول
              </span>
            </Link>
            <Link href="/admin/orders" className="group flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-xl border border-[rgba(200,210,225,0.18)] p-4 text-decoration-none transition hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10">
              <ShoppingCart size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[12px] font-semibold text-[#FFFFFF]/90 group-hover:text-[#4DA3FF]">
                بررسی سفارشات
              </span>
            </Link>
            <Link href="/admin/customers" className="group flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-xl border border-[rgba(200,210,225,0.18)] p-4 text-decoration-none transition hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10">
              <Users size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[12px] font-semibold text-[#FFFFFF]/90 group-hover:text-[#4DA3FF]">
                مشتریان و خریدها
              </span>
            </Link>
            <Link href="/admin/discounts" className="group flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-xl border border-[rgba(200,210,225,0.18)] p-4 text-decoration-none transition hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10">
              <Tag size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[12px] font-semibold text-[#FFFFFF]/90 group-hover:text-[#4DA3FF]">
                کد تخفیف جدید
              </span>
            </Link>
            <Link href="/admin/banners" className="group flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-xl border border-[rgba(200,210,225,0.18)] p-4 text-decoration-none transition hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10">
              <LucideImage size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[12px] font-semibold text-[#FFFFFF]/90 group-hover:text-[#4DA3FF]">
                آپلود بنر
              </span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
