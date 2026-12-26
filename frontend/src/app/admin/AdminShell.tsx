"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Tag,
  Image as LucideImage,
  User,
  Settings,
  LogOut,
  Menu,
  Bell,
  X,
  Home,
  Users,
  LayoutGrid,
  CreditCard,
} from "lucide-react";
import { adminLogout, getAdminUser, isAdminAuthenticated, type AdminUser } from "@/lib/api/admin";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
};

const NAV: NavItem[] = [
  { href: "/admin/dashboard", label: "داشبورد", icon: LayoutDashboard },
  { href: "/admin/orders", label: "سفارش‌ها", icon: ShoppingCart },
  { href: "/admin/card-payments", label: "پرداخت‌های کارت‌به‌کارت", icon: CreditCard },
  { href: "/admin/customers", label: "مشتریان", icon: Users },
  { href: "/admin/products", label: "محصولات", icon: Package },
  { href: "/admin/homepage", label: "صفحه اصلی", icon: LayoutGrid },
  { href: "/admin/categories", label: "دسته‌بندی‌ها", icon: Tag },
  { href: "/admin/brands", label: "برندها", icon: LucideImage },
  { href: "/admin/discounts", label: "تخفیف‌ها", icon: Tag },
  { href: "/admin/banners", label: "بنرها", icon: LucideImage },
  { href: "/admin/banners/basketball", label: "بنر دسته‌بندی بسکتبال", icon: LucideImage },
  { href: "/admin/users", label: "کاربران", icon: User },
  { href: "/admin/settings", label: "تنظیمات", icon: Settings },
];

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [user, setUser] = useState<AdminUser | null>(null);

  useEffect(() => {
    if (pathname === "/admin/login") return;
    if (!isAdminAuthenticated()) {
      router.replace("/admin/login");
      return;
    }
    setUser(getAdminUser());
  }, [router, pathname]);

  useEffect(() => {
    setMobileMenu(false);
  }, [pathname]);

  const handleLogout = () => {
    adminLogout();
    router.replace("/admin/login");
  };

  if (pathname === "/admin/login") return <>{children}</>;

  const renderNav = () =>
    NAV.map((item) => {
      const current = pathname === item.href;
      return (
        <Link
          key={item.href}
          href={item.href}
          onClick={() => setMobileMenu(false)}
          className={`kp-admin-nav-link ${current ? "is-active" : ""}`}
        >
          <item.icon size={18} strokeWidth={2} />
          {item.label}
        </Link>
      );
    });

  return (
    <div className="kp-admin-shell">
      <header className="kp-admin-topbar">
        <div className="kp-admin-topbar-inner">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="باز کردن منو"
              onClick={() => setMobileMenu(!mobileMenu)}
              className="kp-admin-icon-btn md:hidden"
            >
              <Menu size={20} strokeWidth={2} />
            </button>
            <Image
              src="/assets/logo-katoni.png"
              alt="KATONI PURE"
              width={120}
              height={120}
              className="h-8 w-auto object-contain"
              priority
            />
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-sm"
            >
              <Home size={15} strokeWidth={2} />
              <span className="hidden sm:inline">بازگشت به سایت</span>
            </Link>
            <div className="kp-admin-pill hidden lg:inline-flex">
              <Bell size={15} strokeWidth={2} />
              <span>اعلان‌های جدید</span>
            </div>
            <div className="kp-admin-pill hidden md:inline-flex">
              <div className="text-right leading-tight">
                <p className="text-[12px] font-semibold text-white">{user?.mobile}</p>
                <p className="text-[11px] text-[#C8D2E1]">مدیر سیستم</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm"
              >
                <LogOut size={15} strokeWidth={2} />
                خروج
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex min-h-[calc(100vh-64px)]">
        <main className="kp-admin-main">
          {mobileMenu && (
            <div
              className="kp-admin-overlay md:hidden"
              onClick={() => setMobileMenu(false)}
            />
          )}
          {mobileMenu && (
            <aside className="kp-admin-drawer md:hidden">
              <div className="flex items-center justify-between border-b border-[rgba(200,210,225,0.18)] p-4">
                <Image
                  src="/assets/logo-katoni.png"
                  alt="KATONI PURE"
                  width={80}
                  height={80}
                  className="h-6 w-auto object-contain"
                />
                <button
                  type="button"
                  aria-label="بستن منو"
                  onClick={() => setMobileMenu(false)}
                  className="kp-admin-icon-btn"
                >
                  <X size={20} strokeWidth={2} />
                </button>
              </div>
              <nav className="kp-admin-nav">{renderNav()}</nav>
              <div className="kp-admin-sidebar-foot">
                <Link
                  href="/"
                  className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-block"
                >
                  <Home size={16} strokeWidth={2} />
                  بازگشت به سایت
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-block"
                >
                  <LogOut size={16} strokeWidth={2} />
                  خروج
                </button>
              </div>
            </aside>
          )}

          <div className="animate-fade-in">{children}</div>
        </main>

        {/* Sidebar (Left side in RTL desktop) */}
        <aside className="kp-admin-sidebar hidden md:flex">
          <div className="kp-admin-sidebar-head">
            <Image
              src="/assets/logo-katoni.png"
              alt="KATONI PURE"
              width={100}
              height={100}
              className="mx-auto mb-2 h-6 w-auto object-contain"
            />
            <p className="text-center text-[11px] font-medium text-[#C8D2E1]">
              پنل مدیریت KATONI PURE
            </p>
          </div>
          <nav className="kp-admin-nav">{renderNav()}</nav>
          <div className="kp-admin-sidebar-foot">
            <Link
              href="/"
              className="kp-admin-btn kp-admin-btn-primary kp-admin-btn-block"
            >
              <Home size={16} strokeWidth={2} />
              بازگشت به سایت
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="kp-admin-btn kp-admin-btn-secondary kp-admin-btn-block"
            >
              <LogOut size={16} strokeWidth={2} />
              خروج از حساب
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
