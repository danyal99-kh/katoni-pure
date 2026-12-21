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
        <p className="mt-4 text-[#FFFFFF]/85 text-sm">بارگذاری داشبورد...</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#FFFFFF]">داشبورد مدیریت</h1>
          <p className="text-[#FFFFFF]/72 text-sm">
            بررسی کلی وضعیت فروشگاه KATONI PURE
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/" className="px-4 py-2 bg-[#2B3544] text-[#FFFFFF]/85 rounded-lg text-sm hover:bg-[#44536D]/50 transition">
            مشاهده سایت
          </Link>
          <Link href="/admin/orders" className="px-4 py-2 bg-[#2B3544] text-[#FFFFFF]/85 rounded-lg text-sm hover:bg-[#44536D]/50 transition">
            سفارش‌ها
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-6">
        {cards.map((card) => (
          <div
            key={card.title}
            className="bg-[#2B3544] border border-[#3C4A60] rounded-xl p-6 hover:border-[#4DA3FF]/50 transition"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 rounded-lg bg-[#1D2430]/50 text-[#4DA3FF]">
                <card.icon size={20} strokeWidth={2} />
              </div>
            </div>
            <p className="text-xs text-[#B8C4D5] uppercase tracking-wider font-semibold mb-1">
              {card.title}
            </p>
            <p className="text-3xl font-bold text-[#FFFFFF]">{card.value}</p>
            <p className="text-xs text-[#FFFFFF]/72 mt-1">{card.subtitle}</p>
            {card.trend && (
              <div className="mt-4 pt-3 border-t border-[#3C4A60] flex items-center gap-1">
                <span className="text-[10px] font-semibold text-[#4DA3FF]">
                  {card.trend.value}
                </span>
                <span className="text-[10px] text-[#B8C4D5]">{card.trend.label}</span>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#2B3544] border border-[#3C4A60] rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-sm font-bold text-[#FFFFFF]">سفارش‌های اخیر</h2>
            <Link href="/admin/orders" className="text-xs text-[#4DA3FF] hover:underline">
              مشاهده همه <span>→</span>
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="text-sm text-[#FFFFFF]/72">هنوز سفارشی ثبت نشده است.</p>
          ) : (
            <div className="space-y-4">
              {recentOrders.slice(0, 3).map((order, i) => (
                <Link
                  key={order.id}
                  href={`/admin/orders/${order.id}`}
                  className="flex items-center justify-between p-3 rounded-lg border border-[#3C4A60]/50 hover:border-[#4DA3FF]/40 transition"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#1D2430] flex items-center justify-center text-xs font-bold text-[#4DA3FF]">
                      {i + 1}
                    </div>
                    <div>
                      <p className="text-sm text-[#FFFFFF]">سفارش #{order.order_number}</p>
                      <p className="text-[10px] text-[#B8C4D5]" dir="ltr">
                        {order.user_mobile || order.guest_mobile || order.guest_name || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-[#FFFFFF]">
                      {formatPrice(order.total_amount)}
                    </p>
                    <span className="text-[10px] text-[#4DA3FF] font-medium">
                      {ORDER_STATUS_LABELS[order.status] || order.status}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#2B3544] border border-[#3C4A60] rounded-xl p-6">
          <h2 className="text-sm font-bold text-[#FFFFFF] mb-6">عملیات سریع</h2>
          <div className="grid grid-cols-2 gap-4">
            <Link href="/admin/products" className="flex flex-col items-center gap-2 p-4 rounded-lg border border-[#3C4A60] hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10 transition group">
              <Package size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[10px] font-semibold text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]">
                افزودن محصول
              </span>
            </Link>
            <Link href="/admin/orders" className="flex flex-col items-center gap-2 p-4 rounded-lg border border-[#3C4A60] hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10 transition group">
              <ShoppingCart size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[10px] font-semibold text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]">
                بررسی سفارشات
              </span>
            </Link>
            <Link href="/admin/customers" className="flex flex-col items-center gap-2 p-4 rounded-lg border border-[#3C4A60] hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10 transition group">
              <Users size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[10px] font-semibold text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]">
                مشتریان و خریدها
              </span>
            </Link>
            <Link href="/admin/discounts" className="flex flex-col items-center gap-2 p-4 rounded-lg border border-[#3C4A60] hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10 transition group">
              <Tag size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[10px] font-semibold text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]">
                کد تخفیف جدید
              </span>
            </Link>
            <Link href="/admin/banners" className="flex flex-col items-center gap-2 p-4 rounded-lg border border-[#3C4A60] hover:border-[#4DA3FF] hover:bg-[#4DA3FF]/10 transition group">
              <LucideImage size={24} strokeWidth={2} className="text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]" />
              <span className="text-[10px] font-semibold text-[#FFFFFF]/85 group-hover:text-[#4DA3FF]">
                آپلود بنر
              </span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
