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
} from "lucide-react";
import { adminLogout, getAdminUser, isAdminAuthenticated } from "@/lib/api/admin";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
};

const NAV: NavItem[] = [
  { href: "/admin/dashboard", label: "داشبورد", icon: LayoutDashboard },
  { href: "/admin/orders", label: "سفارش‌ها", icon: ShoppingCart },
  { href: "/admin/customers", label: "مشتریان", icon: Users },
  { href: "/admin/products", label: "محصولات", icon: Package },
  { href: "/admin/homepage", label: "صفحه اصلی", icon: LayoutGrid },
  { href: "/admin/categories", label: "دسته‌بندی‌ها", icon: Tag },
  { href: "/admin/brands", label: "برندها", icon: LucideImage },
  { href: "/admin/discounts", label: "تخفیف‌ها", icon: Tag },
  { href: "/admin/banners", label: "بنرها", icon: LucideImage },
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    if (pathname === "/admin/login") return;
    if (!isAdminAuthenticated()) {
      router.replace("/admin/login");
      return;
    }
    setUser(getAdminUser());
  }, [router, pathname]);
  const handleLogout = () => {
    adminLogout();
    router.replace("/admin/login");
  };

  if (pathname === "/admin/login") return <>{children}</>;

  return (
    <div className="min-h-screen bg-[#090D18] text-[#FFFFFF]">
      {/* Topbar */}
      <header className="sticky top-0 z-40 border-b border-[#101B35] bg-[#090D18]/95 backdrop-blur">
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenu(!mobileMenu)}
              className="md:hidden p-2 hover:bg-[#101B35] rounded-lg"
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
          <div className="flex items-center gap-4">
            <Link
              href="/"
              className="flex items-center gap-2 px-3 py-2 bg-[#4DA3FF] text-[#090D18] rounded-lg text-xs font-bold hover:opacity-90 transition"
            >
              <Home size={16} strokeWidth={2} />
              بازگشت به سایت
            </Link>
            <div className="hidden md:flex items-center gap-2 px-3 py-2 bg-[#101B35] rounded-lg text-xs">
              <Bell size={16} strokeWidth={2} />
              <span>اعلان‌های جدید</span>
            </div>
            <div className="hidden md:flex items-center gap-3 px-4 py-2 bg-[#101B35] rounded-lg">
              <div className="text-right">
                <p className="text-sm font-semibold">{user?.mobile}</p>
                <p className="text-[10px] text-[#A7B1C5]">مدیر سیستم</p>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 text-xs hover:text-[#4DA3FF] transition"
              >
                <LogOut size={16} strokeWidth={2} />
                خروج
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Main Content (Right side in RTL) */}
        <main className="flex-1 min-w-0 p-6 md:p-10">
          {/* Mobile Drawer Overlay */}
          {mobileMenu && (
            <div
              className="fixed inset-0 z-50 bg-black/60 md:hidden"
              onClick={() => setMobileMenu(false)}
            />
          )}
          {/* Mobile Drawer (Right side) */}
          {mobileMenu && (
            <aside
              className="fixed inset-y-0 right-0 z-50 w-full md:w-80 bg-[#090D18] border-l border-[#101B35] flex flex-col transform transition-transform duration-300"
            >
              <div className="p-4 border-b border-[#101B35] flex items-center justify-between">
                <Image
                  src="/assets/logo-katoni.png"
                  alt="KATONI PURE"
                  width={80}
                  height={80}
                  className="h-5 w-auto object-contain"
                />
                <button
                  onClick={() => setMobileMenu(false)}
                  className="p-2 hover:bg-[#101B35] rounded"
                >
                  <X size={20} strokeWidth={2} />
                </button>
              </div>
              <nav className="flex-1 py-4 space-y-1 px-3 overflow-y-auto">
                {NAV.map((item) => {
                  const current = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenu(false)}
                      className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                        current
                          ? "bg-[#4DA3FF] text-[#090D18] font-semibold"
                          : "text-[#FFFFFF]/80 hover:bg-[#101B35] hover:text-[#4DA3FF]"
                      }`}
                    >
                      <item.icon size={18} strokeWidth={2} />
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[#101B35] space-y-2">
                <Link
                  href="/"
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm bg-[#4DA3FF] text-[#090D18] font-semibold transition"
                >
                  <Home size={18} strokeWidth={2} />
                  بازگشت به سایت
                </Link>
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm bg-transparent hover:bg-[#263B61]/30 text-[#FFFFFF]/80 transition"
                >
                  <LogOut size={18} strokeWidth={2} />
                  خروج
                </button>
              </div>
            </aside>
          )}

          <div className="animate-fade-in">{children}</div>
        </main>

        {/* Sidebar (Left side in RTL desktop) */}
        <aside
          className={`hidden md:flex w-64 flex-col border-r border-[#101B35] bg-[#090D18]`}
        >
          <div className="p-4 border-b border-[#101B35]">
            <Image
              src="/assets/logo-katoni.png"
              alt="KATONI PURE"
              width={100}
              height={100}
              className="h-6 w-auto object-contain mx-auto mb-2"
            />
            <p className="text-[10px] text-[#A7B1C5] text-center font-medium">
              پنل مدیریت KATONI PURE
            </p>
          </div>
          <nav className="flex-1 py-4 space-y-1 px-3">
            {NAV.map((item) => {
              const current = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition ${
                    current
                      ? "bg-[#4DA3FF] text-[#090D18] font-semibold"
                      : "text-[#FFFFFF]/80 hover:bg-[#101B35] hover:text-[#4DA3FF]"
                  }`}
                >
                  <item.icon size={18} strokeWidth={2} />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="p-4 border-t border-[#101B35] space-y-2">
            <Link
              href="/"
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm bg-[#4DA3FF] text-[#090D18] font-semibold transition"
            >
              <Home size={18} strokeWidth={2} />
              بازگشت به سایت
            </Link>
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm bg-transparent hover:bg-[#263B61]/30 text-[#FFFFFF]/80 transition"
            >
              <LogOut size={18} strokeWidth={2} />
              خروج از حساب
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}