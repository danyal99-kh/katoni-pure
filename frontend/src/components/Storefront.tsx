"use client";

import { useEffect, useState, useCallback, useMemo, useRef, memo, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { resolveMediaUrl } from "@/lib/media";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Search,
  Star,
  Heart,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  X as Close,
  Menu,
  ShoppingBag as Bag,
  User,
  ArrowLeft,
  Check,
  ArrowLeftRight,
  Trash2,
  Minus,
  Plus,
  Filter,
  LogOut,
  MapPin,
  Package,
  Clock,
  Lock,
  Copy,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Wallet,
  Truck,
  History,
  Pencil,
  RefreshCw,
  ExternalLink,
  Phone,
  Mail,
  Bell,
  Upload,
} from "lucide-react";

/* ==================== TYPES ==================== */
type Page =
  | "home"
  | "shop"
  | "categories"
  | "product"
  | "cart"
  | "checkout"
  | "account"
  | "wishlist"
  | "compare"
  | "order-track"
  | "payment-result"
  | "about"
  | "contact"
  | "terms"
  | "privacy"
  | "shipping"
  | "returns"
  | "size-guide"
  | "faq"
  | "guides"
  | "guide";

type Product = {
  id: number;
  slug?: string;
  name: string;
  category: string;
  category_name?: string;
  category_slug?: string;
  brand_name?: string;
  brand_slug?: string;
  description?: string;
  short_description?: string;
  price: number;
  oldPrice?: number;
  image: string;
  badge?: string;
  gender?: string;
  is_featured?: boolean;
  is_bestseller?: boolean;
  is_new?: boolean;
  is_discounted?: boolean;
  discount_percent?: number;
  favorite_count?: number;
  inStock?: boolean;
  isPurchasable?: boolean;
  base_price?: number;
  primary_image?: string | null;
  variantId?: number;
  color?: string;
  size?: string;
  quantity?: number;
  stockAvailable?: number;
  variants?: import("@/lib/api/catalog").ProductVariant[];
};

/* ==================== API IMPORTS ==================== */
import {
  fetchProducts,
  fetchProductDetail,
  fetchCategories,
  fetchBrands,
  fetchActiveBanners,
  fetchBasketballBanner,
  fetchHomeSections,
  DEFAULT_BASKETBALL_IMAGE,
  normalizeBannerPlacement,
  normalizeBasketballBanner,
  toggleProductFavorite,
  type Banner,
  type BannerSlide,
  type BasketballBanner,
  type Brand,
  type Category,
  type ProductListItem,
  type ProductDetail,
  type ProductVariant,
  type HomeSection,
} from "@/lib/api/catalog";
import {
  firstErrorMessage,
  getErrorMessage,
  getErrorStatus,
  getResponseString,
  parseApiError,
} from "@/lib/api-errors";
import {
  login as loginUser,
  register as registerUser,
  logout,
  fetchMe,
  getAccessToken,
  updateMe,
  changePassword,
  fetchAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
  setDefaultAddress,
  type Address,
  type User as AuthUser,
} from "@/lib/api/auth";
import { getAdminUser, isAdminAuthenticated, adminLogout, type AdminUser } from "@/lib/api/admin";
import {
  createGuestOrder,
  fetchMyOrders,
  fetchOrderDetail,
  cancelMyOrder,
  trackOrder,
  type Order,
  type OrderItem,
  type Shipment,
  type TimelineItem,
} from "@/lib/api/orders";
import {
  initiatePayment,
  fetchPaymentStatus,
  startCardPayment,
  submitCardPayment,
  fetchCardPayments,
  fetchCardPaymentReceiptBlob,
  type CardPayment,
  type CardPaymentIdentity,
  type PaymentStatusResponse,
} from "@/lib/api/payments";
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  type CustomerNotification,
} from "@/lib/api/notifications";
import { validateDiscountCode } from "@/lib/api/discounts";
import {
  fetchStoreSettings,
  fetchCardPaymentSettings,
  type CardPaymentPublicInfo,
  type PublicStoreSettings,
} from "@/lib/api/settings";
import { InfoPage, type InfoPageKind } from "@/components/InfoPages";
import { GUIDE_TOPICS, getGuide } from "@/lib/guides";
import { getCategorySeoContent } from "@/lib/categorySeo";
import type {
  HomeInitialData,
  ShopInitialData,
  StorefrontProps,
} from "@/lib/storefront-types";

/* ==================== UTILS ==================== */
const formatPrice = (price: number) =>
  `${price.toLocaleString("fa-IR").replace(/٬/g, "،")} تومان`;

const toFaDigits = (value: string | number) =>
  String(value).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

const FALLBACK_PRODUCT_IMAGE = "/assets/placeholder-product.svg";

function ProductImage({
  src,
  alt,
  fallback = FALLBACK_PRODUCT_IMAGE,
  unoptimized,
  onError,
  ...props
}: Omit<React.ComponentProps<typeof Image>, "src" | "alt" | "onError"> & {
  src?: string | null;
  alt: string;
  fallback?: string;
  onError?: React.ComponentProps<typeof Image>["onError"];
}) {
  const resolved = resolveMediaUrl(src) || fallback;
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  useEffect(() => {
    setFailedSrc(null);
  }, [resolved]);
  const failed = failedSrc === resolved;
  const finalSrc = failed ? fallback : resolved;
  // SVGهای محلی (پلیس‌هولدر) از بهینه‌ساز Next خارج می‌شوند؛ بقیه تصاویر با
  // بهینه‌ساز Next به WebP/AVIF و اندازه مناسب نمایش داده می‌شوند.
  const shouldUnoptimize =
    unoptimized ?? /\.svg(\?.*)?$/i.test(finalSrc);
  return (
    <Image
      {...props}
      src={finalSrc}
      alt={alt}
      unoptimized={shouldUnoptimize}
      onError={(event) => {
        if (!failed && resolved !== fallback) setFailedSrc(resolved);
        onError?.(event);
      }}
    />
  );
}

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

const ORDER_STATUS_OPTIONS: [string, string][] = Object.entries(ORDER_STATUS_LABELS);

const formatDateTime = (value?: string | null) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  try {
    return d.toLocaleString("fa-IR", {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
};

const normalizeDigits = (value: string) =>
  value
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\s-]/g, "");

const CARD_PAYMENT_STATUS_LABELS: Record<string, string> = {
  awaiting_payment: "در انتظار پرداخت",
  pending_review: "در انتظار بررسی مدیر",
  approved: "تایید شده توسط مدیر",
  rejected: "رد شده",
  cancelled: "لغو شده",
};

const cardStatusTone = (status: string) => {
  if (status === "approved") return "status-pill status-success";
  if (status === "rejected" || status === "cancelled") return "status-pill status-danger";
  if (status === "pending_review" || status === "awaiting_payment") return "status-pill status-gold";
  return "status-pill status-neutral";
};

const statusTone = (status: string) => {
  if (status === "delivered") return "status-pill status-success";
  if (status === "cancelled") return "status-pill status-danger";
  if (status === "shipped" || status === "handed_to_post") return "status-pill status-info";
  if (status === "ready_to_ship" || status === "preparing" || status === "approved") return "status-pill status-gold";
  return "status-pill status-neutral";
};

const paymentTone = (status: string) => {
  if (status === "successful") return "status-pill status-success";
  if (status === "failed") return "status-pill status-danger";
  if (status === "refunded") return "status-pill status-info";
  if (status === "cancelled") return "status-pill status-neutral";
  return "status-pill status-gold";
};

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "در انتظار پرداخت",
  successful: "پرداخت موفق",
  failed: "پرداخت ناموفق",
  cancelled: "لغو شده",
  refunded: "بازپرداخت شده",
};

const cartItemKey = (p: Product) => `${p.id}:${p.variantId ?? "0"}`;

const GENDER_LABELS: Record<string, string> = {
  male: "مردانه",
  female: "زنانه",
  unisex: "یونیسکس",
};

const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

const variantColorHex = (variant?: { color_hex?: string } | null): string =>
  variant?.color_hex && HEX_COLOR_RE.test(variant.color_hex)
    ? variant.color_hex
    : "#CCCCCC";

const isLightHex = (hex: string): boolean => {
  if (!HEX_COLOR_RE.test(hex)) return false;
  const value = parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.72;
};

const toProductItem = (p: ProductListItem): Product => {
  const price = p.final_price ?? p.base_price ?? 0;
  const original = p.original_price ?? p.base_price ?? 0;
  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    category: p.category_name || "",
    category_name: p.category_name,
    category_slug: p.category_slug,
    brand_name: p.brand_name,
    brand_slug: p.brand_slug,
    gender: p.gender,
    short_description: p.short_description,
    description: (p as ProductDetail).description || "",
    is_featured: p.is_featured,
    is_bestseller: p.is_bestseller,
    is_new: p.is_new,
    is_discounted: p.is_discounted,
    discount_percent: p.discount_percent,
    favorite_count: p.favorite_count,
    inStock: p.in_stock !== false,
    isPurchasable: p.is_purchasable !== false && price > 0,
    price,
    oldPrice: p.is_discounted && original > price ? original : undefined,
    badge:
      p.is_discounted && p.discount_percent
        ? `${toFaDigits(p.discount_percent)}٪ تخفیف`
        : undefined,
    base_price: p.base_price,
    stockAvailable: p.available_stock,
    image: p.primary_image || "",
    primary_image: p.primary_image,
    variants: p.variants,
  };
};

const toProductDetailItem = (d: ProductDetail): Product => {
  const categoryName =
    d.category_name ||
    (typeof d.category === "object" && d.category ? d.category.name : "") ||
    "";
  const brandName =
    d.brand_name ||
    (typeof d.brand === "object" && d.brand ? d.brand.name : "") ||
    "";
  const price = d.final_price ?? d.base_price ?? 0;
  const original = d.original_price ?? d.base_price ?? 0;
  const activeVariants = (d.variants || []).filter((v) => v.is_active !== false);
  const availableVariants = activeVariants.filter(
    (v) => (v.available_stock ?? 0) > 0
  );
  const hasVariants = (d.variants || []).length > 0;
  const inStock = hasVariants
    ? availableVariants.length > 0
    : d.in_stock !== undefined
      ? d.in_stock
      : (d.available_stock ?? 0) > 0;
  const purchasable = hasVariants
    ? inStock && price > 0
    : d.is_purchasable !== undefined
      ? d.is_purchasable
      : inStock && price > 0;
  return {
    id: d.id,
    slug: d.slug,
    name: d.name,
    category: categoryName,
    category_name: categoryName,
    category_slug:
      typeof d.category === "object" && d.category ? d.category.slug : undefined,
    brand_name: brandName,
    brand_slug:
      typeof d.brand === "object" && d.brand ? d.brand.slug : d.brand_slug,
    gender: d.gender,
    short_description: d.short_description,
    description: d.description,
    is_featured: d.is_featured,
    is_bestseller: d.is_bestseller,
    is_new: d.is_new,
    is_discounted: d.is_discounted,
    discount_percent: d.discount_percent,
    favorite_count: d.favorite_count,
    inStock,
    isPurchasable: purchasable,
    price,
    oldPrice: d.is_discounted && original > price ? original : undefined,
    badge:
      d.is_discounted && d.discount_percent
        ? `${toFaDigits(d.discount_percent)}٪ تخفیف`
        : undefined,
    base_price: d.base_price,
    stockAvailable: d.available_stock,
    image: d.primary_image || "",
    primary_image: d.primary_image,
    variants: d.variants,
  };
};

/* ==================== ICON ==================== */
function Icon({
  name,
  size = 22,
}: {
  name:
    | "search"
    | "user"
    | "bag"
    | "heart"
    | "menu"
    | "arrow"
    | "star"
    | "close"
    | "chevron"
    | "trash"
    | "left"
    | "compare"
    | "check";
  size?: number;
}) {
  const lucideMap: Record<string, React.ElementType> = {
    search: Search,
    user: User,
    bag: Bag,
    heart: Heart,
    menu: Menu,
    arrow: ArrowRight,
    star: Star,
    close: Close,
    chevron: ChevronRight,
    trash: Trash2,
    left: ArrowLeft,
    compare: ArrowLeftRight,
    check: Check,
  };
  const Comp = lucideMap[name] || ArrowRight;
  return (
    <Comp size={size} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden />
  );
}

/* ==================== TOAST ==================== */
function useToast() {
  const [toast, setToast] = useState("");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((msg: string) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast(msg);
    timerRef.current = setTimeout(() => setToast(""), 2500);
  }, []);
  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);
  return { toast, show };
}

function Toast({ message }: { message: string }) {
  if (!message) return null;
  return (
    <div className="toast show">
      <span>✓</span>
      {message}
    </div>
  );
}

/* ==================== BRAND LOCKUP ==================== */
function BrandLockup({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`brand-lockup${compact ? " compact" : ""}`}>
      <span className="brand-name">KATONI PURE</span>
      <span className="brand-fa" lang="fa" dir="rtl">
        کتونی پیور
      </span>
      <span className="brand-tagline">MOVE BEYOND LIMITS</span>
    </span>
  );
}

/* ==================== BRAND HELPERS ==================== */
const BRAND_SLOGAN = "MOVE BEYOND LIMITS";
const HOME_BRAND_H1 = "کتونی پیور؛ فروشگاه تخصصی کفش ورزشی و کتونی بسکتبال";

const safeDecodeRoutePart = (value?: string): string => {
  const raw = String(value || "");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
};

const brandify = (value?: string | null): string => {
  const text = String(value || "");
  if (!text) return "";
  return text
    .replace(/FARVIN\s*SHOES/gi, "KATONI PURE")
    .replace(/FARVIN/gi, "KATONI PURE")
    .replace(/فروین\s*شوز/g, "KATONI PURE")
    .replace(/فروین/g, "KATONI PURE")
    .replace(/کاتونی\s*پیور/g, "کتونی پیور");
};

type DisplayBrand = {
  id?: number;
  name: string;
  slug: string;
  logo?: string;
};

function resolveBrandLogo(brand: { logo?: string }): string {
  return String(brand.logo || "").trim();
}

function BrandLogo({
  brand,
  width = 110,
  height = 38,
}: {
  brand: Pick<DisplayBrand, "name" | "slug" | "logo">;
  width?: number;
  height?: number;
}) {
  const src = resolveBrandLogo(brand);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  if (!src || failed) {
    return (
      <span className="brand-logo-fallback" aria-hidden="true">
        {String(brand.name || brand.slug || "K").trim().slice(0, 2).toUpperCase()}
      </span>
    );
  }
  const mono = src.startsWith("/assets/brands/");
  return (
    <Image
      src={src}
      alt={`لوگوی ${brand.name}`}
      width={width}
      height={height}
      unoptimized
      loading="lazy"
      decoding="async"
      className={mono ? "brand-logo-img is-mono" : "brand-logo-img"}
      onError={() => setFailed(true)}
    />
  );
}

function BrandMarquee({
  brands,
  getHref,
  ariaLabel,
}: {
  brands: DisplayBrand[];
  getHref: (brand: DisplayBrand) => string;
  ariaLabel: string;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const hoverRef = useRef(false);
  const touchRef = useRef(false);
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const startXRef = useRef(0);
  const startScrollRef = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [shouldLoop, setShouldLoop] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    if (media.addEventListener) media.addEventListener("change", update);
    else media.addListener(update);
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", update);
      else media.removeListener(update);
    };
  }, []);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const measure = () => {
      const nodes = Array.from(el.querySelectorAll<HTMLElement>(".home-brands-item"));
      const singleNodes = nodes.slice(0, brands.length);
      const gap = 12;
      const singleWidth = singleNodes.reduce(
        (sum, node) => sum + node.getBoundingClientRect().width + gap,
        0
      );
      setShouldLoop(brands.length > 1 && singleWidth > el.clientWidth + 4);
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [brands.length]);

  const items = useMemo(
    () => (shouldLoop ? [...brands, ...brands] : brands),
    [brands, shouldLoop]
  );

  useEffect(() => {
    if (!shouldLoop || reducedMotion) return;
    const el = trackRef.current;
    if (!el) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const delta = Math.min(now - last, 64);
      last = now;
      if (
        !hoverRef.current &&
        !touchRef.current &&
        !draggingRef.current &&
        el.scrollWidth > el.clientWidth + 1
      ) {
        el.scrollLeft += delta * 0.035;
        const half = el.scrollWidth / 2;
        if (half > 0 && el.scrollLeft >= half) el.scrollLeft -= half;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [shouldLoop, reducedMotion, items.length]);

  const endDrag = (e?: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    if (e) {
      try {
        trackRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    window.setTimeout(() => {
      movedRef.current = false;
    }, 0);
  };

  return (
    <div
      ref={trackRef}
      className={`home-brands-marquee${dragging ? " is-dragging" : ""}`}
      dir="ltr"
      aria-label={ariaLabel}
      onMouseEnter={() => {
        hoverRef.current = true;
      }}
      onMouseLeave={() => {
        hoverRef.current = false;
      }}
      onTouchStart={() => {
        touchRef.current = true;
      }}
      onTouchEnd={() => {
        touchRef.current = false;
      }}
      onTouchCancel={() => {
        touchRef.current = false;
      }}
      onPointerDown={(e) => {
        if (e.pointerType === "touch" || e.button !== 0) return;
        const el = trackRef.current;
        if (!el) return;
        draggingRef.current = true;
        movedRef.current = false;
        startXRef.current = e.clientX;
        startScrollRef.current = el.scrollLeft;
        setDragging(true);
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        const el = trackRef.current;
        if (!el) return;
        const dx = e.clientX - startXRef.current;
        if (Math.abs(dx) > 4) movedRef.current = true;
        el.scrollLeft = startScrollRef.current - dx;
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDragStart={(e) => e.preventDefault()}
    >
      <div className="home-brands-track">
        {items.map((brand, index) => {
          const isClone = shouldLoop && index >= brands.length;
          return (
            <Link
              key={`${brand.slug}-${index}`}
              href={getHref(brand)}
              className="katoni-brand-logo home-brands-item"
              aria-label={`مشاهده محصولات ${brand.name} از کتونی پیور`}
              aria-hidden={isClone || undefined}
              tabIndex={isClone ? -1 : undefined}
              draggable={false}
              prefetch={false}
              onClick={(event) => {
                if (isClone || movedRef.current) {
                  event.preventDefault();
                }
              }}
            >
              <BrandLogo brand={brand} width={110} height={38} />
            </Link>
          );
        })}
      </div>
    </div>
  );
}

type SpecialtyCategory = {
  key: string;
  title: string;
  en: string;
  description: string;
  image: string;
  query: string;
  match: string[];
};

const SPECIALTY_CATEGORIES: SpecialtyCategory[] = [
  {
    key: "basketball",
    title: "کفش بسکتبال",
    en: "BASKETBALL",
    description: "پشتیبانی، جهش و کنترل برای رقابت در زمین",
    image: "/assets/categories/basketball.jpg",
    query: "بسکتبال",
    match: ["بسکتبال", "basketball"],
  },
  {
    key: "sport",
    title: "کفش ورزشی",
    en: "SPORT",
    description: "انتخاب حرفه‌ای‌ها برای تمرین و مسابقه",
    image: "/assets/categories/sport.jpg",
    query: "ورزشی",
    match: ["ورزشی", "sport"],
  },
  {
    key: "running",
    title: "کفش رانینگ",
    en: "RUNNING",
    description: "سبک، سریع و آماده برای هر مسافت",
    image: "/assets/categories/running.jpg",
    query: "رانینگ",
    match: ["رانینگ", "running"],
  },
  {
    key: "training",
    title: "کفش تمرینی",
    en: "TRAINING",
    description: "پایداری کامل در تمرین‌های سنگین",
    image: "/assets/categories/training.jpg",
    query: "تمرینی",
    match: ["تمرینی", "training"],
  },
  {
    key: "lifestyle",
    title: "کفش اسپرت روزمره",
    en: "LIFESTYLE",
    description: "استایل ورزشی برای هر روز و هر قدم",
    image: "/assets/categories/lifestyle.jpg",
    query: "اسپرت",
    match: ["روزمره", "اسپرت", "lifestyle", "casual"],
  },
];

/* ==================== HEADER ==================== */
function Header({
  page,
  go,
  cartCount,
  wishlistCount,
  compareCount,
  announcement,
  onSearch,
  initialCategories,
}: {
  page: Page;
  go: (page: Page) => void;
  cartCount: number;
  wishlistCount: number;
  compareCount: number;
  announcement?: string;
  onSearch?: (q: string) => void;
  initialCategories?: Category[] | null;
}) {
  const router = useRouter();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const initialCategoryList = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ name: string; slug: string }> = [];
    (initialCategories || []).forEach((category) => {
      if (!category?.slug || !category?.name || seen.has(category.slug)) return;
      seen.add(category.slug);
      list.push({ name: category.name, slug: category.slug });
    });
    return list;
  }, [initialCategories]);
  const hasInitialCategories = Array.isArray(initialCategories);
  const [categories, setCategories] = useState<Array<{ name: string; slug: string }>>(initialCategoryList);
  const [catOpen, setCatOpen] = useState(false);

  useEffect(() => {
    if (hasInitialCategories) {
      setCategories(initialCategoryList);
      return;
    }
    let alive = true;
    fetchCategories()
      .then((items) => {
        if (!alive) return;
        const seen = new Set<string>();
        const list: Array<{ name: string; slug: string }> = [];
        (items || []).forEach((category) => {
          if (!category?.slug || !category?.name || seen.has(category.slug)) return;
          seen.add(category.slug);
          list.push({ name: category.name, slug: category.slug });
        });
        setCategories(list);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [hasInitialCategories, initialCategoryList]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSearch(false);
        setMenu(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submitSearch = () => {
    const q = query.trim();
    router.push(q ? `/shop?search=${encodeURIComponent(q)}` : "/shop");
    onSearch?.(q);
    setSearch(false);
    setMenu(false);
  };

  const categoryLinkFor = (terms: string[], fallbackQuery: string) => {
    const needles = terms.map((term) => term.toLowerCase());
    const match = categories.find((category) =>
      needles.some((needle) => `${category.name} ${category.slug}`.toLowerCase().includes(needle))
    );
    return match
      ? `/categories/${encodeURIComponent(match.slug)}`
      : `/shop?search=${encodeURIComponent(fallbackQuery)}`;
  };

  return (
    <>
      {announcement ? <div className="topbar">{announcement}</div> : null}
      <header className="header">
        <div className="nav-wrap">
          <div className="header-start">
            <button
              className="mobile-button"
              aria-label="باز کردن فهرست"
              aria-expanded={menu}
              onClick={() => setMenu(true)}
            >
              <Icon name="menu" />
            </button>
            <Link
              href="/"
              className="logo"
              aria-label="صفحه اصلی کتونی پیور (KATONI PURE) — MOVE BEYOND LIMITS"
            >
              <BrandLockup />
            </Link>
          </div>
          <nav className="desktop-nav" aria-label="ناوبری اصلی">
            <Link className={page === "home" ? "active" : ""} href="/">
              خانه
            </Link>
            <Link
              className={page === "shop" || page === "categories" ? "active" : ""}
              href="/shop"
            >
              فروشگاه
            </Link>
            <Link href={categoryLinkFor(["بسکتبال", "basketball"], "بسکتبال")}>
              بسکتبال
            </Link>
            <Link href={categoryLinkFor(["رانینگ", "رانین", "running"], "رانینگ")}>
              رانینگ
            </Link>
            {categories.length > 0 && (
              <div
                className={`nav-dropdown${catOpen ? " open" : ""}`}
                onMouseEnter={() => setCatOpen(true)}
                onMouseLeave={() => setCatOpen(false)}
              >
                <button
                  type="button"
                  className="nav-dropdown-trigger"
                  aria-expanded={catOpen}
                  aria-haspopup="true"
                  onClick={() => setCatOpen((value) => !value)}
                >
                  دسته‌بندی‌ها
                  <ChevronDown size={14} strokeWidth={1.8} aria-hidden />
                </button>
                {catOpen && (
                  <div className="nav-dropdown-menu" role="menu">
                    {categories.map((category) => (
                      <Link
                        key={category.slug}
                        role="menuitem"
                        href={`/categories/${encodeURIComponent(category.slug)}`}
                        onClick={() => setCatOpen(false)}
                      >
                        {category.name}
                      </Link>
                    ))}
                    <Link
                      role="menuitem"
                      className="nav-dropdown-all"
                      href="/categories"
                      onClick={() => setCatOpen(false)}
                    >
                      همه دسته‌بندی‌ها
                    </Link>
                    <Link
                      role="menuitem"
                      href="/shop"
                      onClick={() => setCatOpen(false)}
                    >
                      مشاهده همه محصولات
                    </Link>
                  </div>
                )}
              </div>
            )}
            <Link href="/shop?gender=male">مردانه</Link>
            <Link href="/shop?gender=female">زنانه</Link>
            <Link className="sale-link" href="/shop?discount=true">
              تخفیف‌ها
            </Link>
          </nav>
          <div className="nav-actions">
            <button
              aria-label={search ? "بستن جستجو" : "جستجو"}
              aria-expanded={search}
              onClick={() => setSearch((value) => !value)}
            >
              <Icon name="search" />
            </button>
            <button
              aria-label="علاقه‌مندی‌ها"
              onClick={() => go("wishlist")}
              style={{ position: "relative" }}
            >
              <Icon name="heart" />
              {wishlistCount > 0 && (
                <span className="cart-badge">{wishlistCount.toLocaleString("fa-IR")}</span>
              )}
            </button>
            <button
              aria-label="مقایسه محصولات"
              className="desktop-icon"
              onClick={() => go("compare")}
              style={{ position: "relative" }}
            >
              <Icon name="compare" />
              {compareCount > 0 && (
                <span className="cart-badge">{compareCount.toLocaleString("fa-IR")}</span>
              )}
            </button>
            <button
              aria-label="حساب کاربری"
              className="desktop-icon"
              onClick={() => go("account")}
            >
              <Icon name="user" />
            </button>
            <button className="cart-icon" aria-label="سبد خرید" onClick={() => go("cart")}>
              <Icon name="bag" />
              {cartCount > 0 && <span className="cart-badge">{cartCount.toLocaleString("fa-IR")}</span>}
            </button>
          </div>
        </div>
        {search && (
          <div className="search-panel" role="search">
            <div className="search-field">
              <Icon name="search" size={20} />
              <input
                autoFocus
                placeholder="جستجوی کفش، برند یا دسته‌بندی..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submitSearch();
                }}
                aria-label="عبارت جستجو"
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="پاک کردن جستجو"
                  onClick={() => setQuery("")}
                >
                  <Close size={16} />
                </button>
              )}
            </div>
            <button type="button" className="search-submit" onClick={submitSearch}>
              جستجو
            </button>
            <button type="button" className="search-close" onClick={() => setSearch(false)}>
              بستن
            </button>
          </div>
        )}
      </header>
      <div className={`mobile-drawer ${menu ? "open" : ""}`} aria-hidden={!menu}>
        <div className="drawer-head">
          <div className="logo">
            <BrandLockup compact />
          </div>
          <button className="drawer-close" aria-label="بستن فهرست" onClick={() => setMenu(false)}>
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-body">
          <Link className="drawer-link" href="/" onClick={() => setMenu(false)}>
            خانه <Icon name="chevron" size={18} />
          </Link>
          <Link className="drawer-link" href="/shop" onClick={() => setMenu(false)}>
            فروشگاه <Icon name="chevron" size={18} />
          </Link>
          <Link
            className="drawer-link"
            href={categoryLinkFor(["بسکتبال", "basketball"], "بسکتبال")}
            onClick={() => setMenu(false)}
          >
            کالکشن بسکتبال <Icon name="chevron" size={18} />
          </Link>
          <Link
            className="drawer-link"
            href={categoryLinkFor(["رانینگ", "رانین", "running"], "رانینگ")}
            onClick={() => setMenu(false)}
          >
            کفش رانینگ <Icon name="chevron" size={18} />
          </Link>
          <Link className="drawer-link" href="/shop?gender=male" onClick={() => setMenu(false)}>
            مردانه <Icon name="chevron" size={18} />
          </Link>
          <Link className="drawer-link" href="/shop?gender=female" onClick={() => setMenu(false)}>
            زنانه <Icon name="chevron" size={18} />
          </Link>
          <Link className="drawer-link" href="/shop?discount=true" onClick={() => setMenu(false)}>
            تخفیف‌ها <Icon name="chevron" size={18} />
          </Link>
          <Link className="drawer-link" href="/guides" onClick={() => setMenu(false)}>
            راهنمای خرید کفش <Icon name="chevron" size={18} />
          </Link>
          <Link className="drawer-link" href="/categories" onClick={() => setMenu(false)}>
            همه دسته‌بندی‌ها <Icon name="chevron" size={18} />
          </Link>
          {categories.length > 0 && (
            <div className="drawer-categories">
              <span>دسته‌بندی‌ها</span>
              <div>
                {categories.map((category) => (
                  <Link
                    key={category.slug}
                    href={`/categories/${encodeURIComponent(category.slug)}`}
                    onClick={() => setMenu(false)}
                  >
                    {category.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
          <div className="drawer-secondary">
            <button onClick={() => go("wishlist")}>علاقه‌مندی‌ها</button>
            <button onClick={() => go("account")}>حساب کاربری</button>
            <button onClick={() => go("order-track")}>پیگیری سفارش</button>
            <button onClick={() => go("compare")}>مقایسه محصولات</button>
          </div>
        </div>
      </div>
      {menu && <div className="overlay" onClick={() => setMenu(false)} />}
    </>
  );
}

/* ==================== SECTION HEADER ==================== */
function SectionHeader({
  eyebrow,
  title,
  titleId,
  description,
  action,
  actionHref,
  actionIcon = "arrow",
  onAction,
}: {
  eyebrow: string;
  title: string;
  titleId?: string;
  description?: string;
  action?: string;
  actionHref?: string;
  actionIcon?: "arrow" | "left";
  onAction?: () => void;
}) {
  return (
    <div className="section-header">
      <div>
        <p>{eyebrow}</p>
        <h2 id={titleId}>{title}</h2>
        {description && <span className="section-desc">{description}</span>}
      </div>
      {action &&
        (actionHref ? (
          <Link href={actionHref} className="section-action-link" prefetch={false}>
            {action}
            <Icon name={actionIcon} size={18} />
          </Link>
        ) : (
          <button onClick={onAction}>
            {action}
            <Icon name={actionIcon} size={18} />
          </button>
        ))}
    </div>
  );
}

/* ==================== PRODUCT CARD ==================== */
function ProductCard({
  product,
  onAdd,
  onToggleWish,
  liked = false,
}: {
  product: Product;
  onAdd: () => void;
  onToggleWish: () => void;
  liked?: boolean;
}) {
  const [likedState, setLiked] = useState(liked);
  useEffect(() => setLiked(liked), [liked]);
  const isLiked = likedState;
  const outOfStock =
    product.inStock === false ||
    product.isPurchasable === false ||
    !(product.price > 0);
  const lowStock =
    !outOfStock &&
    product.stockAvailable != null &&
    product.stockAvailable > 0 &&
    product.stockAvailable <= 3;
  const href = product.slug
    ? `/products/${encodeURIComponent(product.slug)}`
    : "/shop";
  const categoryLabel = product.category || product.category_name || "";

  return (
    <article className={`product-card${outOfStock ? " out-of-stock" : ""}`}>
      <Link
        href={href}
        className="product-card-link"
        prefetch
        aria-label={`مشاهده جزئیات ${product.name}`}
      >
        <span className="sr-only">مشاهده جزئیات {product.name}</span>
      </Link>
      <div className="product-image">
        <ProductImage
          src={product.image}
          alt={product.name}
          width={900}
          height={1125}
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          loading="lazy"
          decoding="async"
          className="object-cover w-full h-full"
        />
        <div className="product-badges">
          {product.badge && <span className="product-badge">{product.badge}</span>}
          {outOfStock && <span className="stock-badge out">ناموجود</span>}
          {lowStock && (
            <span className="stock-badge low">
              تنها {toFaDigits(product.stockAvailable!)} عدد
            </span>
          )}
        </div>
        <button
          type="button"
          className={`heart ${isLiked ? "liked" : ""}`}
          aria-label={isLiked ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
          aria-pressed={isLiked}
          onClick={(e) => {
            e.stopPropagation();
            setLiked(!isLiked);
            onToggleWish();
          }}
        >
          <Icon name="heart" size={19} />
        </button>
        <button
          type="button"
          className="quick-add"
          disabled={outOfStock}
          onClick={(e) => {
            e.stopPropagation();
            if (!outOfStock) onAdd();
          }}
        >
          {outOfStock ? "ناموجود" : "افزودن به سبد"}
        </button>
      </div>
      <div className="product-info">
        {categoryLabel && <p className="product-category">{categoryLabel}</p>}
        <h3>{product.name}</h3>
        <div className="price">
          {product.price > 0 ? (
            <>
              <strong>{formatPrice(product.price)}</strong>
              {product.oldPrice && <del>{formatPrice(product.oldPrice)}</del>}
            </>
          ) : (
            <strong className="price-unavailable">قیمت ثبت نشده</strong>
          )}
        </div>
        <span className="product-detail-link">
          مشاهده جزئیات <Icon name="arrow" size={14} />
        </span>
      </div>
    </article>
  );
}

/* ==================== BANNER HELPERS ==================== */
function bannerHref(slide: Pick<BannerSlide, "link_url"> | Banner): string {
  const link = String(slide.link_url || "").trim();
  if (!link) return "";
  if (link.startsWith("//") || link.startsWith("/\\")) return "";
  if (link.startsWith("/") || link.startsWith("https://") || link.startsWith("http://")) {
    return link;
  }
  return "";
}

function bannerIsExternal(href: string): boolean {
  return href.startsWith("http://") || href.startsWith("https://");
}

type RenderableBannerSlide = BannerSlide & { key: string };

function normalizeBannerInterval(value?: number): number {
  const interval = Number(value);
  return Number.isFinite(interval) && interval >= 1000 ? interval : 5000;
}

function prepareBannerSlides(banner?: Banner): RenderableBannerSlide[] {
  if (!banner) return [];
  const rawSlides: BannerSlide[] =
    Array.isArray(banner.slides) && banner.slides.length
      ? banner.slides
      : [
          {
            id: banner.id,
            title: banner.title,
            display_title: banner.display_title,
            description: banner.description,
            button_text: banner.button_text,
            image_desktop: banner.image_desktop,
            image_mobile: banner.image_mobile,
            link_url: banner.link_url,
            sort_order: banner.sort_order,
            priority: banner.priority,
          },
        ];
  return rawSlides
    .filter((slide) => Boolean(slide && (slide.image_desktop || slide.image_mobile)))
    .map((slide, index) => {
      const desktop = slide.image_desktop || slide.image_mobile || "";
      const mobile = slide.image_mobile || desktop;
      return {
        ...slide,
        image_desktop: desktop,
        image_mobile: mobile,
        link_url: slide.link_url || "",
        key: `${slide.id ?? "slide"}-${index}-${desktop || mobile}`,
      };
    });
}

function useBannerSlides(
  slides: RenderableBannerSlide[],
  intervalMs?: number
) {
  const safeInterval = normalizeBannerInterval(intervalMs);
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const usable = useMemo(
    () => slides.filter((slide) => !failed[slide.key]),
    [slides, failed]
  );
  const count = usable.length;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(media.matches);
    update();
    if (media.addEventListener) media.addEventListener("change", update);
    else media.addListener(update);
    return () => {
      if (media.removeEventListener) media.removeEventListener("change", update);
      else media.removeListener(update);
    };
  }, []);

  useEffect(() => {
    setIndex((current) => (count > 0 ? Math.min(current, count - 1) : 0));
  }, [count]);

  const goTo = useCallback(
    (target: number) => {
      if (!count) {
        setIndex(0);
        return;
      }
      setIndex(((target % count) + count) % count);
    },
    [count]
  );

  const next = useCallback(() => {
    setIndex((current) => (count > 0 ? (current + 1) % count : 0));
  }, [count]);

  const prev = useCallback(() => {
    setIndex((current) => (count > 0 ? (current - 1 + count) % count : 0));
  }, [count]);

  const markFailed = useCallback((key: string) => {
    setFailed((previous) =>
      previous[key] ? previous : { ...previous, [key]: true }
    );
  }, []);

  // فقط یک تایمر فعال در هر لحظه؛ با تغییر اسلاید یا pause پاک و دوباره تنظیم می‌شود.
  useEffect(() => {
    if (count <= 1 || paused || reducedMotion) return;
    const timer = window.setTimeout(() => {
      setIndex((current) => (current + 1) % count);
    }, safeInterval);
    return () => window.clearTimeout(timer);
  }, [count, index, paused, reducedMotion, safeInterval]);

  // پیش‌بارگذاری تصویر اسلاید بعدی برای جلوگیری از پرش/نمایش تصویر ناقص.
  useEffect(() => {
    if (count <= 1) return;
    const upcoming = usable[(index + 1) % count];
    if (!upcoming) return;
    const urls = [upcoming.image_desktop, upcoming.image_mobile].filter(
      (url, pos, list) => Boolean(url) && list.indexOf(url) === pos
    );
    const preloaders = urls.map((url) => {
      const img = document.createElement("img");
      img.decoding = "async";
      img.src = url;
      return img;
    });
    return () => {
      preloaders.forEach((img) => {
        img.onload = null;
        img.onerror = null;
      });
    };
  }, [usable, index, count]);

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = useCallback((event: React.TouchEvent) => {
    const touch = event.touches[0];
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY };
  }, []);
  const onTouchEnd = useCallback(
    (event: React.TouchEvent) => {
      const start = touchStart.current;
      touchStart.current = null;
      if (!start || count <= 1) return;
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
      if (dx < 0) next();
      else prev();
    },
    [count, next, prev]
  );

  return {
    usable,
    index,
    count,
    paused,
    setPaused,
    reducedMotion,
    goTo,
    next,
    prev,
    markFailed,
    onTouchStart,
    onTouchEnd,
  };
}

function BannerSlideImage({
  slide,
  alt,
  onError,
  priority = false,
}: {
  slide: BannerSlide;
  alt: string;
  onError?: () => void;
  priority?: boolean;
}) {
  const desktop = slide.image_desktop || slide.image_mobile || "";
  const mobile = slide.image_mobile || desktop;
  if (!desktop) return null;
  return (
    <picture className="banner-picture">
      {mobile && <source media="(max-width: 760px)" srcSet={mobile} />}
      <img
        src={desktop}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "low"}
        decoding="async"
        draggable={false}
        onError={onError}
      />
    </picture>
  );
}

function BannerControls({
  count,
  index,
  onPrev,
  onNext,
  onGoTo,
  variant = "hero",
  label = "بنر",
}: {
  count: number;
  index: number;
  onPrev: () => void;
  onNext: () => void;
  onGoTo: (index: number) => void;
  variant?: "hero" | "promo" | "editorial";
  label?: string;
}) {
  if (count <= 1) return null;
  return (
    <div
      className={`banner-controls banner-controls-${variant}`}
      aria-label={`کنترل‌های اسلایدر ${label}`}
    >
      <div className="banner-arrows">
        <button
          type="button"
          className="banner-arrow"
          aria-label="اسلاید بعدی"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onNext();
          }}
        >
          <ChevronLeft size={17} aria-hidden />
        </button>
        <button
          type="button"
          className="banner-arrow"
          aria-label="اسلاید قبلی"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onPrev();
          }}
        >
          <ChevronRight size={17} aria-hidden />
        </button>
      </div>
      <div className="banner-dots" role="tablist" aria-label="انتخاب اسلاید">
        {Array.from({ length: count }).map((_, dotIndex) => (
          <button
            key={dotIndex}
            type="button"
            role="tab"
            aria-selected={dotIndex === index}
            aria-label={`اسلاید ${dotIndex + 1}`}
            className={`banner-dot${dotIndex === index ? " is-active" : ""}`}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onGoTo(dotIndex);
            }}
          />
        ))}
      </div>
    </div>
  );
}

function HeroBannerSlider({
  banner,
  onNavigate,
  onShop,
}: {
  banner?: Banner;
  onNavigate: (event: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
  onShop: () => void;
}) {
  const slides = useMemo(() => prepareBannerSlides(banner), [banner]);
  const carousel = useBannerSlides(slides, banner?.interval_ms);

  if (!carousel.count) {
    return (
      <section className="home-hero home-hero-fallback">
        <div className="home-hero-content">
          <p className="home-eyebrow">KATONI PURE · MOVE BEYOND LIMITS</p>
          <h1 className="home-hero-brand-h1">{HOME_BRAND_H1}</h1>
          <p className="home-hero-copy">
            کالکشن تخصصی کفش‌های بسکتبال، رانینگ، تمرینی و اسپرت کتونی پیور (KATONI PURE)؛ قدرت در هر قدم.
          </p>
          <button className="primary-btn home-cta" onClick={onShop}>
            مشاهده فروشگاه <Icon name="arrow" size={18} />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      className="home-hero banner-carousel"
      aria-roledescription="carousel"
      aria-label="بنر اصلی"
      onMouseEnter={() => carousel.setPaused(true)}
      onMouseLeave={() => carousel.setPaused(false)}
      onTouchStart={carousel.onTouchStart}
      onTouchEnd={carousel.onTouchEnd}
    >
      <div className="banner-slides">
        {carousel.usable.map((slide, slideIndex) => {
          const title = brandify(
            (slide.display_title || "").trim() || (slide.title || "").trim()
          );
          const description = brandify((slide.description || "").trim());
          const href = bannerHref(slide);
          const buttonText = brandify((slide.button_text || "").trim()) || "مشاهده";
          return (
            <div
              key={slide.key}
              className={`banner-slide home-hero-slide${
                slideIndex === carousel.index ? " is-active" : ""
              }`}
              aria-hidden={slideIndex !== carousel.index}
            >
              <BannerSlideImage
                slide={slide}
                alt={title || "کتونی پیور (KATONI PURE) — MOVE BEYOND LIMITS"}
                onError={() => carousel.markFailed(slide.key)}
                priority={slideIndex === carousel.index}
              />
              <div className="home-hero-shade" aria-hidden="true" />
              <div className="home-hero-content">
                <p className="home-eyebrow">KATONI PURE · MOVE BEYOND LIMITS</p>
                {slideIndex === carousel.index ? (
                  <h1 className="home-hero-brand-h1">{HOME_BRAND_H1}</h1>
                ) : null}
                <h2 className="home-hero-h2">{title || "MOVE BEYOND LIMITS"}</h2>
                {description ? (
                  <p className="home-hero-copy">{description}</p>
                ) : null}
                {href ? (
                  <a
                    className="primary-btn home-cta"
                    href={href}
                    target={bannerIsExternal(href) ? "_blank" : undefined}
                    rel={
                      bannerIsExternal(href) ? "noopener noreferrer" : undefined
                    }
                    onClick={(event) => onNavigate(event, href)}
                  >
                    {buttonText} <Icon name="arrow" size={18} />
                  </a>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <BannerControls
        count={carousel.count}
        index={carousel.index}
        onPrev={carousel.prev}
        onNext={carousel.next}
        onGoTo={carousel.goTo}
        variant="hero"
        label="بنر اصلی"
      />
    </section>
  );
}

function renderBasketballBannerTitleParts(title: string): React.ReactNode[] {
  // متن داخل [] با رنگ تأکیدی (em) نمایش داده می‌شود؛ بقیه متن ساده است.
  const parts: React.ReactNode[] = [];
  const pattern = /\[([^\]]+)\]/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = pattern.exec(title)) !== null) {
    if (match.index > lastIndex) parts.push(title.slice(lastIndex, match.index));
    parts.push(<em key={`basketball-hl-${key++}`}>{match[1]}</em>);
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < title.length) parts.push(title.slice(lastIndex));
  return parts;
}

function BasketballCategoryBanner({
  banner,
  productCount,
}: {
  banner: BasketballBanner;
  productCount: number;
}) {
  const logoUrl = resolveMediaUrl((banner.logo || "").trim());
  const uploadedImage = resolveMediaUrl((banner.image || "").trim());
  const [imageSrc, setImageSrc] = useState(uploadedImage || DEFAULT_BASKETBALL_IMAGE);
  useEffect(() => {
    setImageSrc(uploadedImage || DEFAULT_BASKETBALL_IMAGE);
  }, [uploadedImage]);
  const logoIsSvg = /\.svg(\?.*)?$/i.test(logoUrl);
  const logoWidth = Math.max(banner.logo_height * 4, 160);
  const logoNode = logoUrl ? (
    <Image
      className="basketball-logo"
      src={logoUrl}
      alt=""
      width={logoWidth}
      height={banner.logo_height}
      sizes={`${logoWidth}px`}
      loading="lazy"
      decoding="async"
      unoptimized={logoIsSvg}
      style={{ height: `${banner.logo_height}px`, width: "auto" }}
    />
  ) : null;

  const style = {
    ...(banner.background_color ? { "--bb-bg": banner.background_color } : {}),
    "--bb-title-color": banner.title_color,
    "--bb-text-color": banner.text_color,
    "--bb-radius": `${banner.border_radius}px`,
    "--bb-min-height": `${banner.min_height}px`,
  } as React.CSSProperties;

  const renderCta = (
    href: string,
    text: string,
    className: string,
    withArrow = false
  ) => {
    if (!href) return null;
    const content = (
      <>
        {text}
        {withArrow ? <Icon name="arrow" size={18} /> : null}
      </>
    );
    if (bannerIsExternal(href)) {
      return (
        <a className={className} href={href} target="_blank" rel="noopener noreferrer">
          {content}
        </a>
      );
    }
    return (
      <Link className={className} href={href} prefetch={false}>
        {content}
      </Link>
    );
  };

  const tags = Array.isArray(banner.tags) ? banner.tags.filter(Boolean) : [];
  const ctaNode = banner.show_cta
    ? renderCta(banner.cta_link, banner.cta_text || "مشاهده", "primary-btn", true)
    : null;
  const secondaryCtaNode = banner.show_secondary_cta
    ? renderCta(
        banner.secondary_cta_link,
        banner.secondary_cta_text || "مشاهده",
        "home-outline-btn"
      )
    : null;

  return (
    <div
      className={`basketball-showcase${
        banner.media_position === "end" ? " is-media-end" : ""
      }${banner.content_align === "center" ? " is-centered" : ""}`}
      style={style}
    >
      <div className="basketball-visual">
        <Image
          src={imageSrc}
          alt="کالکشن کفش بسکتبال KATONI PURE"
          width={1200}
          height={800}
          sizes="(max-width: 900px) 100vw, 520px"
          loading="lazy"
          decoding="async"
          onError={() => {
            if (imageSrc !== DEFAULT_BASKETBALL_IMAGE) setImageSrc(DEFAULT_BASKETBALL_IMAGE);
          }}
        />
        {logoNode && banner.logo_position === "media" ? (
          <span className="basketball-logo-overlay">{logoNode}</span>
        ) : null}
      </div>
      <div className="basketball-copy">
        {logoNode && banner.logo_position === "top" ? logoNode : null}
        {banner.show_eyebrow && banner.eyebrow ? (
          <p className="home-eyebrow">{brandify(banner.eyebrow)}</p>
        ) : null}
        {banner.show_title && banner.title ? (
          <h2 id="home-basketball-title">
            {renderBasketballBannerTitleParts(brandify(banner.title))}
          </h2>
        ) : null}
        {banner.show_description && banner.description ? (
          <p>{brandify(banner.description)}</p>
        ) : null}
        {banner.show_tags && tags.length > 0 ? (
          <div className="basketball-tags">
            {tags.map((tag, index) => (
              <span key={`basketball-tag-${index}`}>{brandify(tag)}</span>
            ))}
          </div>
        ) : null}
        {ctaNode || secondaryCtaNode ? (
          <div className="basketball-actions">
            {ctaNode}
            {secondaryCtaNode}
          </div>
        ) : null}
        {logoNode && banner.logo_position === "bottom" ? logoNode : null}
        {banner.show_product_count && productCount > 0 ? (
          <span className="basketball-count">
            {toFaDigits(productCount)} محصول بسکتبال آماده خرید
          </span>
        ) : null}
      </div>
    </div>
  );
}

function PromoBannerCard({
  banner,
  onNavigate,
}: {
  banner: Banner;
  onNavigate: (event: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const slides = useMemo(() => prepareBannerSlides(banner), [banner]);
  const carousel = useBannerSlides(slides, banner.interval_ms);
  if (!carousel.count) return null;

  return (
    <article
      className="promo-card banner-carousel"
      aria-roledescription="carousel"
      aria-label={banner.title || "بنر تبلیغاتی"}
      onMouseEnter={() => carousel.setPaused(true)}
      onMouseLeave={() => carousel.setPaused(false)}
      onTouchStart={carousel.onTouchStart}
      onTouchEnd={carousel.onTouchEnd}
    >
      <div className="banner-slides">
        {carousel.usable.map((slide, slideIndex) => {
          const title = brandify(
            (slide.display_title || "").trim() ||
              (slide.title || "").trim() ||
              banner.title
          );
          const description = brandify((slide.description || "").trim());
          const href = bannerHref(slide);
          const label = brandify((slide.button_text || "").trim()) || "مشاهده";
          const external = href ? bannerIsExternal(href) : false;
          const content = (
            <>
              <BannerSlideImage
                slide={slide}
                alt={title}
                onError={() => carousel.markFailed(slide.key)}
              />
              <span className="promo-shade" aria-hidden="true" />
              <span className="promo-content">
                <span className="promo-eyebrow">KATONI PURE SELECTION</span>
                <strong className="promo-title">{title}</strong>
                {description ? (
                  <span className="promo-desc">{description}</span>
                ) : null}
                {href ? (
                  <span className="promo-cta">
                    {label} <Icon name="arrow" size={16} />
                  </span>
                ) : null}
              </span>
            </>
          );
          return (
            <div
              key={slide.key}
              className={`banner-slide promo-slide${
                slideIndex === carousel.index ? " is-active" : ""
              }`}
              aria-hidden={slideIndex !== carousel.index}
            >
              {href ? (
                <a
                  className="promo-slide-link"
                  href={href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  onClick={(event) => onNavigate(event, href)}
                >
                  {content}
                </a>
              ) : (
                content
              )}
            </div>
          );
        })}
      </div>
      <BannerControls
        count={carousel.count}
        index={carousel.index}
        onPrev={carousel.prev}
        onNext={carousel.next}
        onGoTo={carousel.goTo}
        variant="promo"
        label={banner.title || "بنر تبلیغاتی"}
      />
    </article>
  );
}

function EditorialBannerCarousel({
  banner,
  onNavigate,
}: {
  banner: Banner;
  onNavigate: (event: React.MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const slides = useMemo(() => prepareBannerSlides(banner), [banner]);
  const carousel = useBannerSlides(slides, banner.interval_ms);
  if (!carousel.count) return null;
  const firstSlide = carousel.usable[Math.min(carousel.index, carousel.count - 1)];
  const ariaTitle =
    (firstSlide?.display_title || "").trim() ||
    (firstSlide?.title || "").trim() ||
    "منتخب سردبیر";

  return (
    <section
      className="home-editorial banner-carousel"
      aria-roledescription="carousel"
      aria-label={ariaTitle}
      onMouseEnter={() => carousel.setPaused(true)}
      onMouseLeave={() => carousel.setPaused(false)}
      onTouchStart={carousel.onTouchStart}
      onTouchEnd={carousel.onTouchEnd}
    >
      <div className="editorial-media">
        <div className="banner-slides">
          {carousel.usable.map((slide, slideIndex) => {
            const title = brandify(
              (slide.display_title || "").trim() ||
                (slide.title || "").trim()
            );
            return (
              <div
                key={slide.key}
                className={`banner-slide editorial-media-slide${
                  slideIndex === carousel.index ? " is-active" : ""
                }`}
                aria-hidden={slideIndex !== carousel.index}
              >
                <BannerSlideImage
                  slide={slide}
                  alt={title || "KATONI PURE EDITORIAL"}
                  onError={() => carousel.markFailed(slide.key)}
                />
              </div>
            );
          })}
        </div>
        <BannerControls
          count={carousel.count}
          index={carousel.index}
          onPrev={carousel.prev}
          onNext={carousel.next}
          onGoTo={carousel.goTo}
          variant="editorial"
          label={ariaTitle}
        />
      </div>
      <div className="editorial-copy">
        <div className="editorial-copy-stack">
          {carousel.usable.map((slide, slideIndex) => {
            const title = brandify(
              (slide.display_title || "").trim() ||
                (slide.title || "").trim() ||
                "KATONI PURE"
            );
            const description = brandify((slide.description || "").trim());
            const href = bannerHref(slide);
            const buttonText = brandify((slide.button_text || "").trim()) || "مشاهده";
            return (
              <div
                key={slide.key}
                className={`editorial-copy-slide${
                  slideIndex === carousel.index ? " is-active" : ""
                }`}
                aria-hidden={slideIndex !== carousel.index}
              >
                <p className="home-eyebrow">KATONI PURE EDITORIAL</p>
                <h2>{title}</h2>
                {description ? <span>{description}</span> : null}
                {href ? (
                  <a
                    className="editorial-link"
                    href={href}
                    target={bannerIsExternal(href) ? "_blank" : undefined}
                    rel={
                      bannerIsExternal(href) ? "noopener noreferrer" : undefined
                    }
                    onClick={(event) => onNavigate(event, href)}
                  >
                    {buttonText} <Icon name="arrow" size={18} />
                  </a>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const SECTION_EYEBROWS: Record<string, string> = {
  editor_pick: "انتخاب سردبیر",
  newest: "تازه‌ها",
  bestsellers: "پرفروش‌ها",
  discounted: "تخفیف‌های فعال",
  cheapest: "بهترین قیمت",
  popular: "محبوب‌ترین‌ها",
  special: "ویترین ویژه",
};

/* ==================== CATEGORY HELPERS ==================== */
type CategoryNode = Category & { children: CategoryNode[] };

function isActiveCategory(category?: Category | null): boolean {
  return Boolean(
    category &&
      category.is_active !== false &&
      String(category.name || "").trim()
  );
}

function categoryKey(category: Category): string {
  if (category.id != null) return `id:${category.id}`;
  return `slug:${String(category.slug || "").trim()}`;
}

function categoryHref(category: Pick<Category, "id" | "slug">): string {
  const slug = String(category.slug || "").trim();
  if (slug) return `/categories/${encodeURIComponent(slug)}`;
  if (category.id != null) {
    return `/shop?category_id=${encodeURIComponent(String(category.id))}`;
  }
  return "/categories";
}

function buildCategoryTree(items: Category[]): CategoryNode[] {
  const map = new Map<string, CategoryNode>();
  const collect = (list: Category[]) => {
    (list || []).forEach((category) => {
      if (!category || !isActiveCategory(category)) return;
      const key = categoryKey(category);
      if (!key || key === "slug:") return;
      if (!map.has(key)) {
        map.set(key, {
          ...category,
          name: String(category.name || "").trim(),
          children: [],
        });
      }
      if (Array.isArray(category.children) && category.children.length) {
        collect(category.children);
      }
    });
  };
  collect(items || []);

  const roots: CategoryNode[] = [];
  map.forEach((node, key) => {
    const parentKey = node.parent != null ? `id:${node.parent}` : "";
    if (parentKey && parentKey !== key && map.has(parentKey)) {
      const parent = map.get(parentKey)!;
      if (!parent.children.some((child) => categoryKey(child) === key)) {
        parent.children.push(node);
      }
    } else {
      roots.push(node);
    }
  });

  const sortNodes = (nodes: CategoryNode[]) => {
    nodes.sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        a.name.localeCompare(b.name, "fa")
    );
    nodes.forEach((node) => sortNodes(node.children));
  };
  sortNodes(roots);
  return roots;
}

function CategoryMedia({ image, name }: { image?: string; name: string }) {
  const resolvedImage = resolveMediaUrl(image);
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [resolvedImage]);
  const letter = String(name || "").trim().slice(0, 1) || "F";
  if (!resolvedImage || failed) {
    return (
      <div className="category-fallback" aria-hidden="true">
        {letter}
      </div>
    );
  }
  return (
    <Image
      src={resolvedImage}
      alt={name}
      width={84}
      height={66}
      sizes="84px"
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}

/* ==================== HOME ==================== */
function mapHomeSections(items: HomeSection[] | undefined) {
  return (items || [])
    .map((section) => ({
      key: section.key,
      title: brandify(section.title),
      subtitle: brandify(section.subtitle),
      show_view_all: section.show_view_all,
      total_count: section.total_count,
      products: (section.products || []).map(toProductItem),
    }))
    .filter((section) => section.products.length > 0);
}

function Home({
  go,
  addToCart,
  toggleWish,
  wishlistIds,
  settings,
  initialData,
}: {
  go: (p: Page) => void;
  addToCart: (p: Product) => void;
  toggleWish: (p: Product) => void;
  wishlistIds: number[];
  settings: PublicStoreSettings | null;
  initialData?: HomeInitialData | null;
}) {
  const router = useRouter();
  const initial = initialData || null;
  const [banners, setBanners] = useState<Banner[]>(initial?.banners || []);
  const [sections, setSections] = useState<Array<{
    key: string;
    title: string;
    subtitle: string;
    show_view_all: boolean;
    total_count: number;
    products: Product[];
  }>>(() => mapHomeSections(initial?.sections));
  const [rawCategories, setRawCategories] = useState<Category[]>(initial?.categories || []);
  const [brands, setBrands] = useState<Array<{
    id: number;
    name: string;
    slug: string;
    logo?: string;
  }>>(() =>
    (initial?.brands || [])
      .filter((brand) => Boolean(brand?.slug && brand?.name))
      .map((brand) => ({
        id: brand.id,
        name: brand.name,
        slug: brand.slug,
        logo: brand.logo || undefined,
      }))
  );
  const [basketballProducts, setBasketballProducts] = useState<Product[]>(() =>
    (initial?.basketballProducts || []).map(toProductItem)
  );
  const [discountedFallback, setDiscountedFallback] = useState<Product[]>(() =>
    (initial?.discountedProducts || []).map(toProductItem)
  );
  const [basketballBanner, setBasketballBanner] = useState<BasketballBanner>(() =>
    normalizeBasketballBanner(initial?.basketballBanner ?? null)
  );
  const [loading, setLoading] = useState(!initial);

  useEffect(() => {
    if (initial) return;
    let alive = true;
    async function load() {
      try {
        const [
          bannersRes,
          homeSectionsRes,
          categoriesRes,
          brandsRes,
          basketballRes,
          discountedRes,
          basketballBannerRes,
        ] = await Promise.all([
          fetchActiveBanners().catch(() => [] as Banner[]),
          fetchHomeSections().catch(() => [] as HomeSection[]),
          fetchCategories().catch(() => [] as Category[]),
          fetchBrands().catch(() => [] as Brand[]),
          fetchProducts({ search: "بسکتبال", page_size: 8 }).catch(() => null),
          fetchProducts({ discount: "true", ordering: "newest", page_size: 8 }).catch(() => null),
          fetchBasketballBanner().catch(() => normalizeBasketballBanner(null)),
        ]);
        if (!alive) return;
        setBanners(bannersRes);
        setSections(mapHomeSections(homeSectionsRes || []));
        setBasketballProducts(
          ((basketballRes?.results || []) as ProductListItem[]).map(toProductItem)
        );
        setDiscountedFallback(
          ((discountedRes?.results || []) as ProductListItem[]).map(toProductItem)
        );
        setBasketballBanner(normalizeBasketballBanner(basketballBannerRes));
        setBrands(
          (brandsRes || [])
            .filter((brand) => Boolean(brand?.slug && brand?.name))
            .map((brand) => ({
              id: brand.id,
              name: brand.name,
              slug: brand.slug,
              logo: brand.logo || undefined,
            }))
        );
        setRawCategories(categoriesRes || []);
      } catch (e) {
        console.error("Home load error", e);
      } finally {
        if (alive) setLoading(false);
      }
    }
    load();
    return () => {
      alive = false;
    };
  }, [initial]);

  const bannerByPlacement = useMemo(() => {
    const map: Record<string, Banner> = {};
    banners.forEach((banner) => {
      const placement = String(normalizeBannerPlacement(banner.placement));
      if (!map[placement]) map[placement] = banner;
    });
    return map;
  }, [banners]);

  const displayBrands = useMemo<DisplayBrand[]>(
    () =>
      brands.map((brand) => ({
        ...brand,
        logo: resolveBrandLogo(brand),
      })),
    [brands]
  );

  if (loading) {
    return (
      <main className="home-page">
        <section className="home-hero home-hero-loading" aria-label="در حال بارگذاری صفحه اصلی">
          <div className="home-hero-content">
            <p className="home-eyebrow">KATONI PURE · MOVE BEYOND LIMITS</p>
            <h1 className="home-hero-brand-h1">{HOME_BRAND_H1}</h1>
            <p className="home-hero-copy">در حال آماده‌سازی ویترین ورزشی کتونی پیور...</p>
          </div>
        </section>
        <div className="home-loading-grid" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
      </main>
    );
  }

  const heroBanner = bannerByPlacement.HERO;
  const promoBanners = [bannerByPlacement.PROMO_LEFT, bannerByPlacement.PROMO_RIGHT].filter(
    (banner): banner is Banner =>
      Boolean(banner && prepareBannerSlides(banner).length > 0)
  );
  const editorialBanner = bannerByPlacement.EDITORIAL;
  const editorialHasImage = Boolean(
    editorialBanner && prepareBannerSlides(editorialBanner).length > 0
  );

  const handleBannerLink = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (href.startsWith("/")) {
      event.preventDefault();
      router.push(href);
    }
  };

  const trustItems: Array<{
    key: string;
    icon: React.ReactNode;
    label: string;
    value: string;
    ltr?: boolean;
  }> = [
    {
      key: "quality",
      icon: <ShieldCheck size={20} strokeWidth={1.6} aria-hidden />,
      label: "کیفیت برتر",
      value: "انتخابی برای هر قدم",
    },
  ];
  if (settings) {
    if (settings.shipping_cost > 0) {
      trustItems.push({
        key: "shipping-cost",
        icon: <Wallet size={20} strokeWidth={1.6} aria-hidden />,
        label: "هزینه ارسال",
        value: formatPrice(settings.shipping_cost),
      });
    }
    if (settings.phone) {
      trustItems.push({
        key: "phone",
        icon: <Phone size={20} strokeWidth={1.6} aria-hidden />,
        label: "تماس با فروشگاه",
        value: settings.phone,
        ltr: true,
      });
    }
    if (settings.email) {
      trustItems.push({
        key: "email",
        icon: <Mail size={20} strokeWidth={1.6} aria-hidden />,
        label: "ایمیل",
        value: settings.email,
        ltr: true,
      });
    }
    if (settings.address) {
      trustItems.push({
        key: "address",
        icon: <MapPin size={20} strokeWidth={1.6} aria-hidden />,
        label: "نشانی",
        value: settings.address,
      });
    }
  }

  const sectionByKey = new Map(sections.map((section) => [section.key, section]));
  const SECTION_COPY: Record<string, { title: string; description: string }> = {
    bestsellers: {
      title: "پرفروش‌ترین کفش‌ها",
      description: "انتخاب ورزشکارها؛ محبوب‌ترین کفش‌های بسکتبال و ورزشی کتونی پیور (KATONI PURE)",
    },
    newest: {
      title: "جدیدترین محصولات",
      description: "تازه‌ترین کالکشن‌های بسکتبال، رانینگ و تمرینی که وارد شدند",
    },
    discounted: {
      title: "محصولات تخفیف‌دار",
      description: "فرصت محدود برای خرید کفش‌های حرفه‌ای با قیمت بهتر",
    },
  };

  const bestsellersSection =
    sectionByKey.get("bestsellers") ||
    sectionByKey.get("popular") ||
    sectionByKey.get("editor_pick") ||
    null;
  const newestSection = sectionByKey.get("newest") || null;
  const discountedSection =
    sectionByKey.get("discounted") ||
    (discountedFallback.length
      ? {
          key: "discounted",
          title: "محصولات تخفیف‌دار",
          subtitle: "پیشنهادهای ویژه KATONI PURE",
          show_view_all: true,
          total_count: discountedFallback.length,
          products: discountedFallback,
        }
      : null);

  const renderHomeSection = (section: (typeof sections)[number]) => {
    const copy = SECTION_COPY[section.key];
    return (
      <section className="home-section products-section" key={section.key}>
        <SectionHeader
          eyebrow={SECTION_EYEBROWS[section.key] || "KATONI PURE SELECTION"}
          title={copy?.title || section.title}
          description={copy?.description || section.subtitle}
          action={section.show_view_all ? "مشاهده همه" : undefined}
          onAction={() =>
            router.push(
              section.key === "discounted"
                ? "/shop?discount=true"
                : `/shop?section=${encodeURIComponent(section.key)}`
            )
          }
        />
        <div className="products-grid">
          {section.products.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              onAdd={() => addToCart(p)}
              onToggleWish={() => toggleWish(p)}
              liked={wishlistIds.includes(p.id)}
            />
          ))}
        </div>
      </section>
    );
  };

  const specialtyItems = SPECIALTY_CATEGORIES.map((item) => {
    const term = item.match.map((m) => m.toLowerCase());
    const backendCategory = rawCategories.find((category) => {
      if (!category || category.is_active === false) return false;
      const haystack = `${category.name || ""} ${category.slug || ""}`.toLowerCase();
      return term.some((needle) => haystack.includes(needle));
    });
    return {
      ...item,
      href: backendCategory
        ? categoryHref(backendCategory)
        : `/shop?search=${encodeURIComponent(item.query)}`,
    };
  });

  const resolveBrandHref = (name: string, slug: string) => {
    const match = brands.find(
      (brand) =>
        brand.slug.toLowerCase() === slug ||
        brand.name.toLowerCase() === name.toLowerCase() ||
        brand.slug.toLowerCase().includes(slug)
    );
    return match
      ? `/shop?brand=${encodeURIComponent(match.slug)}`
      : `/shop?search=${encodeURIComponent(name)}`;
  };

  const basketballText = /بسکتبال|basketball/i;
  const basketballList: Product[] = [];
  const seenBasketball = new Set<number>();
  const addBasketball = (product: Product) => {
    if (seenBasketball.has(product.id)) return;
    if (
      basketballProducts.some((item) => item.id === product.id) ||
      basketballText.test(
        `${product.name} ${product.category} ${product.category_name || ""} ${product.short_description || ""}`
      )
    ) {
      seenBasketball.add(product.id);
      basketballList.push(product);
    }
  };
  basketballProducts.forEach(addBasketball);
  sections.forEach((section) => section.products.forEach(addBasketball));
  const basketballShowcaseProducts = basketballList.slice(0, 8);

  const usedSectionKeys = new Set<string>();
  if (bestsellersSection) usedSectionKeys.add(bestsellersSection.key);
  if (newestSection) usedSectionKeys.add(newestSection.key);
  if (discountedSection) usedSectionKeys.add(discountedSection.key);
  const remainingSections = sections.filter((section) => !usedSectionKeys.has(section.key));

  const hasAnyShowcase =
    Boolean(bestsellersSection) ||
    Boolean(newestSection) ||
    Boolean(discountedSection) ||
    remainingSections.length > 0 ||
    basketballShowcaseProducts.length > 0 ||
    basketballBanner.is_active;

  return (
    <main className="home-page">
      <HeroBannerSlider
        banner={heroBanner}
        onNavigate={handleBannerLink}
        onShop={() => go("shop")}
      />

      {/* 3. Brand strip */}
      {displayBrands.length > 0 && (
        <section className="katoni-brands" aria-label="برندهای معتبر ورزشی">
          <div className="katoni-brands-head">
            <span>OFFICIAL PERFORMANCE BRANDS</span>
            <Link href="/shop" prefetch={false}>مشاهده همه محصولات</Link>
          </div>
          <div className="katoni-brands-marquee" dir="ltr">
            <div className="katoni-brands-track">
              {[...displayBrands, ...displayBrands].map((brand, index) => {
                const isClone = index >= displayBrands.length;
                return (
                  <Link
                    key={`${brand.slug}-${index}`}
                    href={resolveBrandHref(brand.name, brand.slug)}
                    className="katoni-brand-logo"
                    aria-label={`خرید محصولات ${brand.name} از کتونی پیور`}
                    aria-hidden={isClone || undefined}
                    tabIndex={isClone ? -1 : undefined}
                    prefetch={false}
                    onClick={(event) => {
                      if (isClone) event.preventDefault();
                    }}
                  >
                    <BrandLogo brand={brand} width={110} height={38} />
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {trustItems.length > 0 && (
        <section className="trust-strip" aria-label="اطلاعات خرید و ارسال">
          <div className="trust-grid">
            {trustItems.map((item) => (
              <div className="trust-item" key={item.key}>
                <span className="trust-icon">{item.icon}</span>
                <div>
                  <strong>{item.label}</strong>
                  <span dir={item.ltr ? "ltr" : undefined}>{brandify(item.value)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Specialized shoe categories */}
      <section className="home-section categories-section" aria-labelledby="home-categories-title">
        <SectionHeader
          eyebrow="SHOP BY CATEGORY"
          title="دسته‌بندی تخصصی کفش‌ها"
          titleId="home-categories-title"
          description="از زمین بسکتبال تا جاده و باشگاه؛ کفش مناسب خودت را انتخاب کن."
          action="همه دسته‌بندی‌ها"
          actionHref="/categories"
          actionIcon="left"
        />
        <div className="specialty-grid">
          {specialtyItems.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className="specialty-card"
              prefetch={false}
              aria-label={`مشاهده ${item.title}`}
            >
              <Image src={item.image} alt={item.title} width={600} height={800} loading="lazy" decoding="async" />
              <span className="specialty-copy">
                <small>{item.en}</small>
                <strong>{item.title}</strong>
                <span>{item.description}</span>
                <i>
                  مشاهده محصولات <Icon name="left" size={14} />
                </i>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 5. Basketball Collection */}
      {(basketballBanner.is_active || basketballShowcaseProducts.length > 0) && (
        <section
          className="home-section basketball-section"
          aria-labelledby={
            basketballBanner.is_active && basketballBanner.show_title && basketballBanner.title
              ? "home-basketball-title"
              : undefined
          }
        >
          {basketballBanner.is_active && (
            <BasketballCategoryBanner
              banner={basketballBanner}
              productCount={basketballShowcaseProducts.length}
            />
          )}
          {basketballShowcaseProducts.length > 0 && (
            <div className="products-grid">
              {basketballShowcaseProducts.map((p) => (
                <ProductCard
                  key={`basketball-${p.id}`}
                  product={p}
                  onAdd={() => addToCart(p)}
                  onToggleWish={() => toggleWish(p)}
                  liked={wishlistIds.includes(p.id)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {/* 6. Bestsellers */}
      {bestsellersSection && renderHomeSection(bestsellersSection)}

      {/* 7. Newest */}
      {newestSection && renderHomeSection(newestSection)}

      {/* 8. Promo banners / special collections */}
      {promoBanners.length > 0 && (
        <section
          className="home-section kp-collections-section"
          aria-labelledby="home-collections-title"
        >
          <SectionHeader
            eyebrow="SPECIAL COLLECTIONS"
            title="کالکشن‌های ویژه"
            titleId="home-collections-title"
            description="برای هر زمین و هر هدف، یک انتخاب حرفه‌ای."
          />
          <div className={`home-promo-grid${promoBanners.length === 1 ? " single" : ""}`}>
            {promoBanners.map((banner) => (
              <PromoBannerCard
                key={banner.id}
                banner={banner}
                onNavigate={handleBannerLink}
              />
            ))}
          </div>
        </section>
      )}

      {editorialBanner && editorialHasImage && (
        <EditorialBannerCarousel
          banner={editorialBanner}
          onNavigate={handleBannerLink}
        />
      )}

      {/* 9. Discounted products */}
      {discountedSection && renderHomeSection(discountedSection)}

      {remainingSections.map(renderHomeSection)}

      {!hasAnyShowcase && (
        <section className="home-section home-empty-section">
          <div className="home-empty-box">
            <strong>هنوز محصولی برای نمایش در ویترین فعال نیست.</strong>
            <span>می‌توانید از فروشگاه محصولات موجود را مرور کنید.</span>
            <button type="button" className="home-outline-btn" onClick={() => go("shop")}>
              مشاهده فروشگاه
            </button>
          </div>
        </section>
      )}

      {/* 10. Shop by brand */}
      {displayBrands.length > 0 && (
        <section className="home-section home-brands" aria-labelledby="home-brands-title">
          <SectionHeader
            eyebrow="SHOP BY BRAND"
            title="انتخاب بر اساس برند"
            titleId="home-brands-title"
            description="برند مورد علاقه‌ات را انتخاب کن و کالکشن آن را ببین."
            action="همه محصولات"
            actionHref="/shop"
            actionIcon="left"
          />
          <BrandMarquee
            brands={displayBrands}
            ariaLabel="نوار برندهای کتونی پیور (KATONI PURE)"
            getHref={(brand) => resolveBrandHref(brand.name, brand.slug)}
          />
        </section>
      )}

    </main>
  );
}

/* ==================== CATEGORIES INDEX ==================== */
function CategoryIndexNode({
  category,
  depth = 0,
}: {
  category: Category;
  depth?: number;
}) {
  const children = Array.isArray(category.children) ? category.children : [];
  const description = String(category.description || "").trim();
  const name = String(category.name || "").trim();
  const depthClass = `depth-${Math.min(depth, 3)}`;
  return (
    <div className={`category-index-node ${depthClass}`}>
      <Link
        href={categoryHref(category)}
        className="category-index-link"
        prefetch={false}
        aria-label={`مشاهده محصولات ${name}`}
      >
        <span className="category-index-thumb">
          <CategoryMedia image={category.image} name={name} />
        </span>
        <span className="category-index-copy">
          <strong>{name}</strong>
          {description ? <small>{description}</small> : null}
        </span>
        <Icon name="left" size={17} />
      </Link>
      {children.length > 0 && (
        <div className="category-index-children">
          {children.map((child) => (
            <CategoryIndexNode
              key={categoryKey(child)}
              category={child}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CategoriesIndex({
  go,
  initialCategories,
}: {
  go: (p: Page) => void;
  initialCategories?: Category[] | null;
}) {
  const initial = initialCategories ?? null;
  const [categories, setCategories] = useState<CategoryNode[]>(() =>
    initial ? buildCategoryTree(initial) : []
  );
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (initial && reload === 0) return;
    let alive = true;
    setLoading(true);
    setError("");
    fetchCategories()
      .then((items) => {
        if (!alive) return;
        setCategories(buildCategoryTree(items || []));
      })
      .catch(() => {
        if (!alive) return;
        setCategories([]);
        setError("بارگذاری دسته‌بندی‌ها انجام نشد. لطفاً دوباره تلاش کنید.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reload, initial]);

  return (
    <main className="inner-page categories-index-page">
      <div className="page-heading categories-index-heading">
        <p>
          <Link href="/">خانه</Link>
          <span aria-hidden="true"> / </span>
          دسته‌بندی محصولات
        </p>
        <h1>دسته‌بندی محصولات</h1>
        <span>دسته‌بندی‌های فعال فروشگاه و زیرمجموعه‌های هر کدام را مرور کنید.</span>
      </div>
      {loading ? (
        <div className="shop-state">بارگذاری دسته‌بندی‌ها...</div>
      ) : error ? (
        <div className="empty-cart">
          <Icon name="search" size={48} />
          <h2>خطا در دریافت دسته‌بندی‌ها</h2>
          <p>{error}</p>
          <button className="primary-btn" onClick={() => setReload((value) => value + 1)}>
            تلاش دوباره
          </button>
        </div>
      ) : categories.length === 0 ? (
        <div className="empty-cart">
          <Icon name="bag" size={48} />
          <h2>دسته‌بندی فعالی وجود ندارد</h2>
          <p>در حال حاضر دسته‌بندی فعالی برای نمایش تعریف نشده است.</p>
          <button className="primary-btn" onClick={() => go("shop")}>
            مشاهده فروشگاه
          </button>
        </div>
      ) : (
        <div className="categories-index-grid">
          {categories.map((category) => (
            <section
              className="category-index-group"
              key={categoryKey(category)}
              aria-label={category.name}
            >
              <CategoryIndexNode category={category} />
            </section>
          ))}
        </div>
      )}
    </main>
  );
}

/* ==================== SHOP ==================== */
function Shop({
  addToCart,
  toggleWish,
  categorySlug,
  wishlistIds,
  initialData,
}: {
  addToCart: (p: Product) => void;
  toggleWish: (p: Product) => void;
  categorySlug?: string;
  wishlistIds: number[];
  initialData?: ShopInitialData | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const basePath = pathname?.startsWith("/categories/") ? pathname : "/shop";
  const serverQs = searchParams?.toString() || "";
  const initial = initialData || null;
  const serverKey = `${categorySlug || ""}|${serverQs}`;
  // فیلترها و صفحه‌بندی به‌صورت client-side و بدون رفت‌وبرگشت RSC به سرور انجام
  // می‌شوند؛ URL با History API همگام می‌ماند تا Back/Forward و اشتراک لینک درست کار کند.
  const [qs, setQs] = useState(serverQs);

  useEffect(() => {
    // اگر داده سرور هنوز مربوط به query قبلی است، صبر می‌کنیم تا initialData
    // جدید برسد؛ وگرنه همگام‌سازی زودهنگام qs یک درخواست تکراری به API می‌زند.
    if (initial && initial.queryKey !== serverKey) return;
    setQs((current) => (current === serverQs ? current : serverQs));
  }, [serverQs, initial, serverKey]);

  useEffect(() => {
    const syncFromLocation = () => {
      const next = window.location.search.replace(/^\?/, "");
      setQs((current) => (current === next ? current : next));
    };
    window.addEventListener("popstate", syncFromLocation);
    return () => window.removeEventListener("popstate", syncFromLocation);
  }, []);

  const params = useMemo(() => new URLSearchParams(qs), [qs]);

  const search = params.get("search") || "";
  const selectedCategory = categorySlug || params.get("category") || "";
  const selectedCategoryId = categorySlug ? "" : params.get("category_id") || "";
  const selectedBrand = params.get("brand") || "";
  const selectedGender = params.get("gender") || "";
  const selectedSize = params.get("size") || "";
  const rawSection = params.get("section") || "";
  const legacyDiscountSection = rawSection === "discounted";
  const selectedSection = legacyDiscountSection ? "" : rawSection;
  const selectedDiscount =
    params.get("discount") === "true" || legacyDiscountSection;
  const priceMin = params.get("price_min") || "";
  const priceMax = params.get("price_max") || "";
  const inStock = params.get("in_stock") === "true";
  const explicitOrdering = params.get("ordering") || "";
  const ordering = explicitOrdering || "newest";
  const page = Math.max(parseInt(params.get("page") || "1", 10) || 1, 1);
  const pageSize = 12;

  const stateKey = `${categorySlug || ""}|${qs}`;
  // هر شیء initial فقط یک‌بار مصرف می‌شود؛ بنابراین درخواست تکراری بعد از
  // رندر سرور حذف می‌شود ولی تغییر فیلترها همچنان داده تازه می‌گیرد.
  const consumedInitialRef = useRef<ShopInitialData | null>(null);
  const skipNextQueryFetchRef = useRef<string | null>(null);
  const serverKeyRef = useRef(serverKey);
  const serverQsRef = useRef(serverQs);
  serverKeyRef.current = serverKey;
  serverQsRef.current = serverQs;
  const [products, setProducts] = useState<Product[]>(() =>
    (initial?.products || []).map(toProductItem)
  );
  const [categories, setCategories] = useState<Category[]>(initial?.categories || []);
  const [brands, setBrands] = useState<Brand[]>(initial?.brands || []);
  const [total, setTotal] = useState(initial?.total || 0);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState("");
  const [mobileFilters, setMobileFilters] = useState(false);
  const [priceMinInput, setPriceMinInput] = useState(priceMin);
  const [priceMaxInput, setPriceMaxInput] = useState(priceMax);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setPriceMinInput(priceMin);
    setPriceMaxInput(priceMax);
  }, [priceMin, priceMax]);

  useEffect(() => {
    // داده اولیه سرور (حتی اگر آرایه خالی باشد) معتبر است و نباید دوباره از کلاینت گرفته شود.
    if (initial) {
      setCategories(initial.categories || []);
      setBrands(initial.brands || []);
      return;
    }
    let alive = true;
    Promise.all([
      fetchCategories().catch(() => [] as Category[]),
      fetchBrands().catch(() => [] as Brand[]),
    ]).then(([cats, brs]) => {
      if (!alive) return;
      setCategories(cats || []);
      setBrands(brs || []);
    });
    return () => {
      alive = false;
    };
  }, [initial]);

  useEffect(() => {
    if (initial && consumedInitialRef.current !== initial) {
      consumedInitialRef.current = initial;
      if (initial.queryKey === serverKeyRef.current) {
        setQs(serverQsRef.current);
        setProducts((initial.products || []).map(toProductItem));
        setTotal(initial.total || 0);
        setCategories(initial.categories || []);
        setBrands(initial.brands || []);
        setError("");
        setLoading(false);
        // اگر qs فعلی با query سرور تفاوت داشت، stateKey پس از همگام‌سازی
        // تغییر می‌کند؛ افکت بعدی نباید برای همین داده سرور درخواست تکراری بزند.
        if (stateKey !== serverKeyRef.current) {
          skipNextQueryFetchRef.current = initial.queryKey;
        }
        return;
      }
    }
    if (skipNextQueryFetchRef.current === stateKey) {
      skipNextQueryFetchRef.current = null;
      return;
    }
    skipNextQueryFetchRef.current = null;
    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    fetchProducts(
      {
        search: search || undefined,
        category: selectedCategory || undefined,
        category_id: selectedCategoryId || undefined,
        brand: selectedBrand || undefined,
        gender: selectedGender || undefined,
        size: selectedSize || undefined,
        price_min: priceMin || undefined,
        price_max: priceMax || undefined,
        in_stock: inStock ? "true" : undefined,
        discount: selectedDiscount ? "true" : undefined,
        section: selectedSection || undefined,
        ordering: explicitOrdering || undefined,
        page,
        page_size: pageSize,
      },
      { signal: controller.signal }
    )
      .then((res) => {
        if (cancelled) return;
        setProducts((res.results || []).map(toProductItem));
        setTotal(res.count || 0);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        const msg = getResponseString(e, "error");
        setError(msg || "بارگذاری محصولات انجام نشد. لطفاً دوباره تلاش کنید.");
        setProducts([]);
        setTotal(0);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    reload,
    search,
    selectedCategory,
    selectedCategoryId,
    selectedBrand,
    selectedGender,
    selectedSize,
    priceMin,
    priceMax,
    inStock,
    selectedDiscount,
    selectedSection,
    explicitOrdering,
    page,
    initial,
    stateKey,
  ]);

  const replaceQuery = (query: URLSearchParams) => {
    const queryString = query.toString();
    if (queryString === qs) return;
    const nextUrl = queryString ? `${basePath}?${queryString}` : basePath;
    if (typeof window !== "undefined") {
      window.history.pushState(null, "", nextUrl);
      setQs(queryString);
    } else {
      router.push(nextUrl, { scroll: false });
    }
  };

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(qs);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === "") next.delete(key);
      else next.set(key, value);
    });
    if (!("page" in updates)) next.delete("page");
    replaceQuery(next);
  };

  const clearFilters = () => {
    if (categorySlug) {
      router.push("/shop");
      return;
    }
    replaceQuery(new URLSearchParams());
  };

  const toggleSize = (size: string) => {
    updateParams({ size: selectedSize === size ? null : size });
  };

  const applyPrice = () => {
    updateParams({
      price_min: priceMinInput.trim() || null,
      price_max: priceMaxInput.trim() || null,
    });
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const activeCategoryName = categories.find(
    (c) =>
      (selectedCategory && c.slug === selectedCategory) ||
      (selectedCategoryId && String(c.id) === selectedCategoryId)
  )?.name;
  const sectionTitles: Record<string, string> = {
    editor_pick: "پیشنهاد ویژه مدیر",
    newest: "جدیدترین محصولات",
    bestsellers: "پرفروش‌ترین محصولات",
    discounted: "محصولات تخفیف‌دار",
    cheapest: "ارزان‌ترین محصولات",
    popular: "محبوب‌ترین محصولات",
    special: "محصولات ویژه",
  };
  const activeFilterTitle =
    activeCategoryName ||
    (selectedGender === "female"
      ? "زنانه"
      : selectedGender === "male"
        ? "مردانه"
        : selectedGender === "unisex"
          ? "یونیسکس"
          : selectedDiscount
            ? "محصولات تخفیف‌دار"
            : selectedSection
              ? sectionTitles[selectedSection] || ""
              : "");
  const hasActiveFilters = !!(
    search || selectedCategory || selectedCategoryId || selectedBrand || selectedGender ||
    selectedSize || priceMin || priceMax || inStock || selectedSection ||
    selectedDiscount
  );

  const filtersContent = (
    <>
      <div className="filter-title">
        <strong>فیلترها</strong>
        <button onClick={clearFilters}>پاک کردن همه</button>
      </div>
      {search && (
        <div className="filter-block">
          <b>جستجو</b>
          <button className="filter-chip" onClick={() => updateParams({ search: null })}>
            «{search}» ×
          </button>
        </div>
      )}
      <div className="filter-block">
        <b>دسته‌بندی</b>
        <label>
          <input
            type="radio"
            checked={selectedCategory === ""}
            onChange={() => router.push("/shop")}
          />
          <span>همه</span>
        </label>
        {categories.map((cat) => (
          <label key={cat.id ?? cat.slug}>
            <input
              type="radio"
              checked={
                selectedCategory === cat.slug ||
                (!!selectedCategoryId && String(cat.id) === selectedCategoryId)
              }
              onChange={() => {
                if (categorySlug) router.push(`/shop?category=${encodeURIComponent(cat.slug)}`);
                else updateParams({ category: cat.slug, category_id: null });
              }}
            />
            <span>{cat.name}</span>
          </label>
        ))}
      </div>
      {brands.length > 0 && (
        <div className="filter-block">
          <b>برند</b>
          <label>
            <input type="radio" checked={selectedBrand === ""} onChange={() => updateParams({ brand: null })} />
            <span>همه</span>
          </label>
          {brands.map((brand) => (
            <label key={brand.slug}>
              <input
                type="radio"
                checked={selectedBrand === brand.slug}
                onChange={() => updateParams({ brand: brand.slug })}
              />
              <span>{brand.name}</span>
            </label>
          ))}
        </div>
      )}
      <div className="filter-block">
        <b>جنسیت</b>
        {[
          ["", "همه"],
          ["male", "مردانه"],
          ["female", "زنانه"],
          ["unisex", "یونیسکس"],
        ].map(([value, label]) => (
          <label key={value || "all"}>
            <input
              type="radio"
              checked={selectedGender === value}
              onChange={() => updateParams({ gender: value || null })}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      <div className="filter-block">
        <b>تخفیف</b>
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={selectedDiscount}
            onChange={(e) =>
              updateParams({
                discount: e.target.checked ? "true" : null,
                ...(legacyDiscountSection ? { section: null } : {}),
              })
            }
          />
          <span>فقط محصولات دارای تخفیف فعال</span>
        </label>
      </div>
      <div className="filter-block">
        <b>بازه قیمت (تومان)</b>
        <div className="price-range-inputs">
          <input
            dir="ltr"
            type="number"
            min={0}
            placeholder="از"
            value={priceMinInput}
            onChange={(e) => setPriceMinInput(e.target.value)}
          />
          <span>—</span>
          <input
            dir="ltr"
            type="number"
            min={0}
            placeholder="تا"
            value={priceMaxInput}
            onChange={(e) => setPriceMaxInput(e.target.value)}
          />
        </div>
        <button className="filter-apply" onClick={applyPrice}>اعمال قیمت</button>
      </div>
      <div className="filter-block">
        <b>سایز</b>
        <div className="size-filter">
          {[36, 37, 38, 39, 40, 41, 42, 43, 44].map((s) => (
            <button
              key={s}
              className={selectedSize === String(s) ? "selected" : ""}
              onClick={() => toggleSize(String(s))}
            >
              {s.toLocaleString("fa-IR")}
            </button>
          ))}
        </div>
      </div>
      <div className="filter-block">
        <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input
            type="checkbox"
            checked={inStock}
            onChange={(e) => updateParams({ in_stock: e.target.checked ? "true" : null })}
          />
          <span>فقط کالاهای موجود</span>
        </label>
      </div>
    </>
  );

  const activeCategory = categorySlug
    ? categories.find((category) => category.slug === categorySlug)
    : undefined;
  const categoryContent = activeCategory ? getCategorySeoContent(activeCategory) : null;
  const headingTitle = categoryContent
    ? categoryContent.h1
    : activeFilterTitle || "فروشگاه کفش ورزشی KATONI PURE";
  const headingDescription = categoryContent
    ? categoryContent.introParagraph
    : "کالکشن تخصصی کفش‌های بسکتبال، ورزشی، رانینگ و تمرینی از برندهای معتبر جهان";

  return (
    <main className="inner-page">
      <div className="page-heading">
        <p>
          <Link href="/">خانه</Link>
          {" / "}
          <Link href="/shop">فروشگاه</Link>
          {activeCategory ? (
            <>
              {" / "}
              <Link href="/categories">دسته‌بندی‌ها</Link>
              {" / "}
              <span>{activeCategory.name}</span>
            </>
          ) : null}
        </p>
        <h1>{headingTitle}</h1>
        <span>{headingDescription}</span>
      </div>
      <div className="shop-layout">
        <aside className={`filters ${mobileFilters ? "open-mobile" : ""}`}>
          <button className="filters-close-mobile" onClick={() => setMobileFilters(false)}>
            <Close size={18} /> بستن فیلترها
          </button>
          {filtersContent}
        </aside>
        <div className="catalog">
          <div className="catalog-tools">
            <span>{(total || 0).toLocaleString("fa-IR")} محصول</span>
            <button className="mobile-filter-toggle" onClick={() => setMobileFilters(true)}>
              <Filter size={16} /> فیلترها
            </button>
            <label>
              مرتب‌سازی:
              <select
                value={ordering}
                onChange={(e) => {
                  const value = e.target.value;
                  const usesSectionOrdering = !!(selectedSection || selectedDiscount || legacyDiscountSection);
                  updateParams({
                    ordering:
                      value === "newest" && !usesSectionOrdering ? null : value,
                  });
                }}
              >
                <option value="newest">جدیدترین</option>
                <option value="popular">محبوب‌ترین</option>
                <option value="price">کمترین قیمت</option>
                <option value="-price">بیشترین قیمت</option>
                <option value="name">نام (الفبا)</option>
              </select>
            </label>
          </div>
          {loading ? (
            <div className="shop-state">بارگذاری محصولات...</div>
          ) : error ? (
            <div className="empty-cart">
              <Icon name="bag" size={54} />
              <h2>خطا در دریافت محصولات</h2>
              <p>{error}</p>
              <button className="primary-btn" onClick={() => setReload((r) => r + 1)}>تلاش دوباره</button>
            </div>
          ) : products.length === 0 ? (
            <div className="empty-cart">
              <Icon name="search" size={54} />
              <h2>محصولی یافت نشد</h2>
              <p>{hasActiveFilters ? "فیلترها را تغییر دهید یا همه را پاک کنید." : "هنوز محصولی در فروشگاه منتشر نشده است."}</p>
              {hasActiveFilters && (
                <button className="primary-btn" onClick={clearFilters}>پاک کردن فیلترها</button>
              )}
            </div>
          ) : (
            <div className="products-grid catalog-grid">
              {products.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onAdd={() => addToCart(p)}
                  onToggleWish={() => toggleWish(p)}
                  liked={wishlistIds.includes(p.id)}
                />
              ))}
            </div>
          )}
          {totalPages > 1 && !loading && !error && (
            <div className="pagination">
              <button disabled={page <= 1} onClick={() => updateParams({ page: String(page - 1) })}>
                قبلی
              </button>
              <span>صفحه {page.toLocaleString("fa-IR")} از {totalPages.toLocaleString("fa-IR")}</span>
              <button disabled={page >= totalPages} onClick={() => updateParams({ page: String(page + 1) })}>
                بعدی
              </button>
            </div>
          )}
        </div>
      </div>
      {categoryContent && (
        <section className="category-seo-content" aria-labelledby="category-seo-title">
          <div className="category-seo-card">
            <h2 id="category-seo-title">{categoryContent.introTitle}</h2>
            {total > 0 && (
              <p className="category-seo-count">
                {total.toLocaleString("fa-IR")} محصول در دسته‌بندی {activeCategory?.name} برای بررسی و خرید موجود است.
              </p>
            )}
            {categoryContent.sections.map((section, index) => (
              <div className="category-seo-section" key={`${section.title}-${index}`}>
                <h3>{section.title}</h3>
                {section.paragraphs?.map((paragraph, pIndex) => (
                  <p key={pIndex}>{paragraph}</p>
                ))}
                {section.items && section.items.length > 0 && (
                  <ul>
                    {section.items.map((item, itemIndex) => (
                      <li key={itemIndex}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
            <div className="category-seo-guides">
              <strong>راهنماهای مرتبط:</strong>
              {categoryContent.relatedGuides.map((guide) => (
                <Link key={guide.href} href={guide.href} prefetch={false}>
                  {guide.label}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}

/* ==================== PRODUCT PAGE ==================== */
function ProductPage({
  slug,
  go,
  addToCart,
  toggleWish,
  toggleCompare,
  wishlistIds,
  compareIds,
  settings,
  initialProduct,
}: {
  slug: string;
  go: (p: Page) => void;
  addToCart: (p: Product) => void;
  toggleWish: (p: Product) => void;
  toggleCompare: (p: Product) => void;
  wishlistIds: number[];
  compareIds: number[];
  settings: PublicStoreSettings | null;
  initialProduct?: ProductDetail | null;
}) {
  const [current, setCurrent] = useState<Product | null>(() =>
    initialProduct ? toProductDetailItem(initialProduct) : null
  );
  const [loading, setLoading] = useState(!initialProduct);
  const [error, setError] = useState("");
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [mainImage, setMainImage] = useState("");
  const [reload, setReload] = useState(0);
  const initialProductConsumed = useRef(Boolean(initialProduct));

  useEffect(() => {
    if (initialProductConsumed.current && reload === 0) {
      initialProductConsumed.current = false;
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError("");
    setCurrent(null);
    setSelectedVariantId(null);
    fetchProductDetail(slug)
      .then((res) => {
        if (!cancelled) setCurrent(toProductDetailItem(res));
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          const status = getErrorStatus(e);
          setError(status === 404 ? "این محصول یافت نشد یا در حال حاضر منتشر نشده است." : "بارگذاری اطلاعات محصول انجام نشد.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, reload]);

  const availableVariants = useMemo(
    () =>
      (current?.variants ?? []).filter(
        (v) => v.is_active !== false && (v.available_stock ?? 0) > 0
      ),
    [current]
  );

  useEffect(() => {
    if (!availableVariants.length) return;
    if (
      selectedVariantId != null &&
      availableVariants.some((v) => v.id === selectedVariantId)
    ) {
      return;
    }
    setSelectedVariantId(availableVariants[0].id);
  }, [availableVariants, selectedVariantId]);

  const selectedVariant =
    availableVariants.find((v) => v.id === selectedVariantId) ||
    availableVariants[0] ||
    null;

  const colors = useMemo(() => {
    const unique = new Map<string, string>();
    availableVariants.forEach((v) => {
      if (!v.color || unique.has(v.color)) return;
      unique.set(v.color, variantColorHex(v));
    });
    return Array.from(unique.entries()).map(([name, hex]) => ({ name, hex }));
  }, [availableVariants]);

  const sameColorVariants = useMemo(() => {
    const filtered = availableVariants.filter(
      (v) => v.color === selectedVariant?.color
    );
    return filtered.length ? filtered : availableVariants;
  }, [availableVariants, selectedVariant?.color]);

  const sizes = useMemo(
    () => Array.from(new Set(sameColorVariants.map((v) => v.size).filter(Boolean))),
    [sameColorVariants]
  );

  const allImages = useMemo(() => {
    if (!current) return [] as string[];
    const urls: string[] = [];
    const add = (url?: string | null) => {
      if (url && !urls.includes(url)) urls.push(url);
    };
    add(current.primary_image);
    availableVariants.forEach((v) =>
      (v.images || []).forEach((img) => add(img.image_url || img.image))
    );
    add(current.image);
    return urls;
  }, [availableVariants, current]);

  const variantImages = useMemo(() => {
    const urls: string[] = [];
    (selectedVariant?.images || []).forEach((img) => {
      const url = img.image_url || img.image;
      if (url && !urls.includes(url)) urls.push(url);
    });
    return urls;
  }, [selectedVariant]);

  useEffect(() => {
    if (!current) return;
    const preferred = variantImages[0] || current.primary_image || current.image || allImages[0] || "";
    setMainImage(preferred || FALLBACK_PRODUCT_IMAGE);
  }, [current, selectedVariantId, variantImages, allImages]);

  if (loading) {
    return (
      <main className="inner-page product-page">
        <div className="shop-state">در حال بارگذاری محصول...</div>
      </main>
    );
  }

  if (error || !current) {
    return (
      <main className="inner-page product-page">
        <div className="empty-cart">
          <Icon name="bag" size={54} />
          <h2>خطا در نمایش محصول</h2>
          <p>{error || "محصول یافت نشد."}</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
            <button className="primary-btn" onClick={() => setReload((r) => r + 1)}>تلاش دوباره</button>
            <button className="primary-btn" onClick={() => go("shop")}>بازگشت به فروشگاه</button>
          </div>
        </div>
      </main>
    );
  }

  const displayImage = mainImage || allImages[0] || FALLBACK_PRODUCT_IMAGE;
  const displayPrice = selectedVariant?.final_price ?? current.price;
  const availableStock = selectedVariant?.available_stock ?? 0;
  const wishlisted = wishlistIds.includes(current.id);
  const compared = compareIds.includes(current.id);

  const chooseColor = (colorName: string) => {
    const match =
      availableVariants.find(
        (v) => v.color === colorName && v.size === selectedVariant?.size
      ) ||
      availableVariants.find((v) => v.color === colorName);
    if (match) setSelectedVariantId(match.id);
  };

  const chooseSize = (size: string) => {
    const match =
      availableVariants.find(
        (v) => v.size === size && v.color === selectedVariant?.color
      ) || availableVariants.find((v) => v.size === size);
    if (match) setSelectedVariantId(match.id);
  };

  const isPurchasable =
    !!selectedVariant && availableStock > 0 && displayPrice > 0;
  const productOutOfStock = !selectedVariant || availableVariants.length === 0;

  const handleAddToCart = () => {
    if (!selectedVariant || !isPurchasable) return;
    addToCart({
      ...current,
      price: displayPrice,
      image: displayImage,
      variantId: selectedVariant.id,
      color: selectedVariant.color,
      size: selectedVariant.size,
      stockAvailable: selectedVariant.available_stock,
    });
  };

  return (
    <main className="inner-page product-page">
      <nav className="breadcrumb" aria-label="مسیر صفحه">
        <Link href="/" className="crumb-btn">خانه</Link> /{" "}
        <Link href="/shop" className="crumb-btn">فروشگاه</Link>
        {current.category_slug && current.category ? (
          <>
            {" / "}
            <Link
              href={`/categories/${encodeURIComponent(current.category_slug)}`}
              className="crumb-btn"
            >
              {current.category}
            </Link>
          </>
        ) : null}
        {" / "}
        <span aria-current="page">{current.name}</span>
      </nav>
      <div className="product-detail">
        <div className="gallery">
          <div className="thumbs">
            {allImages.map((img, i) => (
              <button
                className={displayImage === img ? "selected" : ""}
                onClick={() => setMainImage(img)}
                key={`${img}-${i}`}
              >
                <ProductImage
                  src={img}
                  alt={`${current.name}${current.brand_name ? ` از ${current.brand_name}` : ""} — تصویر ${toFaDigits(i + 1)}`}
                  width={160}
                  height={160}
                  sizes="80px"
                  loading="lazy"
                  decoding="async"
                  className="object-cover w-full h-full"
                />
              </button>
            ))}
          </div>
          <div className="main-photo">
            <ProductImage
              src={displayImage}
              alt={`${current.name}${current.brand_name ? ` از برند ${current.brand_name}` : ""}${current.category ? ` — ${current.category}` : ""}`}
              width={900}
              height={1000}
              sizes="(max-width: 900px) 100vw, 560px"
              priority
              fetchPriority="high"
              decoding="async"
              className="object-cover w-full h-full"
            />
            <button
              aria-label="افزودن به علاقه‌مندی"
              onClick={() => toggleWish(current)}
              style={wishlisted ? { color: "#4DA3FF" } : undefined}
            >
              <Icon name="heart" />
            </button>
          </div>
        </div>
        <div className="detail-info">
          <p className="eyebrow">
            {[current.category, current.brand_name].filter(Boolean).join(" • ")}
          </p>
          <h1>{current.name}</h1>
          {(current.is_new || current.is_bestseller || current.is_featured) && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {current.is_new && (
                <span style={{ padding: "3px 10px", borderRadius: 999, background: "#4DA3FF", color: "#0F1724", fontSize: 10, fontWeight: 700 }}>جدید</span>
              )}
              {current.is_bestseller && (
                <span style={{ padding: "3px 10px", borderRadius: 999, background: "#1D2430", color: "#fff", fontSize: 10, fontWeight: 700 }}>پرفروش</span>
              )}
              {current.is_featured && (
                <span style={{ padding: "3px 10px", borderRadius: 999, border: "1px solid #4DA3FF", color: "#4DA3FF", fontSize: 10, fontWeight: 700 }}>منتخب مدیر</span>
              )}
            </div>
          )}
          <div className="detail-price">
            {formatPrice(displayPrice)}
            {selectedVariant?.original_price != null && selectedVariant.original_price > displayPrice && (
              <del style={{ marginRight: 10, fontSize: 14, color: "var(--color-text-secondary)", fontWeight: 400 }}>
                {formatPrice(selectedVariant.original_price)}
              </del>
            )}
          </div>
          {current.short_description && (
            <p style={{ margin: "0 0 12px", fontSize: 13, lineHeight: 2, color: "var(--color-text-primary)", fontWeight: 600 }}>
              {current.short_description}
            </p>
          )}
          <p className="detail-copy" style={{ whiteSpace: "pre-line" }}>
            {current.description || "توضیحات کامل این محصول هنوز ثبت نشده است."}
          </p>
          <div
            style={{
              borderBottom: "1px solid var(--line)",
              padding: "16px 0",
              fontSize: 12,
              lineHeight: 2.1,
              color: "var(--color-text-secondary)",
            }}
          >
            <div style={{ fontWeight: 700, color: "var(--color-text-primary)", marginBottom: 6 }}>
              مشخصات محصول
            </div>
            <div><b>دسته‌بندی:</b> {current.category || "—"}</div>
            <div><b>برند:</b> {current.brand_name || "—"}</div>
            <div><b>جنسیت:</b> {GENDER_LABELS[current.gender || ""] || current.gender || "—"}</div>
            {current.base_price != null && (
              <div><b>قیمت پایه:</b> {formatPrice(current.base_price ?? current.price)}</div>
            )}
            {selectedVariant && (
              <>
                <div><b>رنگ:</b> {selectedVariant.color || "—"}</div>
                <div><b>سایز:</b> {toFaDigits(selectedVariant.size)}</div>
                {selectedVariant.sku && (
                  <div><b>کد کالا (SKU):</b> <span dir="ltr">{selectedVariant.sku}</span></div>
                )}
                <div>
                  <b>موجودی قابل خرید:</b>{" "}
                  {availableStock > 0 ? `${toFaDigits(availableStock)} عدد` : "ناموجود"}
                </div>
              </>
            )}
          </div>
          {colors.length > 0 && (
            <div className="select-row">
              <b>
                رنگ:{" "}
                <span>
                  {selectedVariant?.color || colors[0]?.name}
                </span>
              </b>
              <div className="colors" role="radiogroup" aria-label="انتخاب رنگ">
                {colors.map(({ name, hex }) => {
                  const selected = selectedVariant?.color === name;
                  const light = isLightHex(hex);
                  return (
                    <button
                      key={name}
                      type="button"
                      title={name}
                      aria-label={name}
                      aria-checked={selected}
                      role="radio"
                      className={`${selected ? "selected" : ""} ${light ? "is-light" : ""}`}
                      style={{ backgroundColor: hex }}
                      onClick={() => chooseColor(name)}
                    />
                  );
                })}
              </div>
            </div>
          )}
          {sizes.length > 0 && (
            <>
              <div className="select-row">
                <b>انتخاب سایز</b>
                <Link href="/size-guide" className="size-guide-link">
                  راهنمای انتخاب سایز
                </Link>
              </div>
              <div className="detail-sizes">
                {sizes.map((size) => {
                  const variantForSize = sameColorVariants.find((v) => v.size === size);
                  const unavailable =
                    !variantForSize || (variantForSize.available_stock ?? 0) <= 0;
                  return (
                    <button
                      key={size}
                      type="button"
                      className={selectedVariant?.size === size ? "selected" : ""}
                      onClick={() => chooseSize(size)}
                      disabled={unavailable}
                      title={unavailable ? "ناموجود" : undefined}
                      style={unavailable ? { opacity: 0.4, cursor: "not-allowed" } : undefined}
                    >
                      {toFaDigits(size)}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          {productOutOfStock && (
            <div className="product-unavailable" role="status">
              این محصول در حال حاضر ناموجود است؛ به‌زودی دوباره موجود می‌شود.
            </div>
          )}
          <button
            type="button"
            className="add-cart"
            disabled={!isPurchasable}
            onClick={handleAddToCart}
            style={!isPurchasable ? { opacity: 0.55, cursor: "not-allowed" } : undefined}
          >
            <Icon name="bag" />{" "}
            {!isPurchasable ? "ناموجود" : "افزودن به سبد خرید"}
            <span>{formatPrice(displayPrice)}</span>
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => toggleCompare(current)}
            style={{
              width: "100%",
              marginTop: 10,
              padding: "12px 16px",
              borderRadius: 14,
              border: "1px solid var(--line)",
              background: compared ? "var(--color-brand-charcoal)" : "transparent",
              color: compared ? "#fff" : "var(--color-text-primary)",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            <Icon name="compare" size={18} /> {compared ? "حذف از مقایسه" : "افزودن به مقایسه"}
          </button>
          <div className="detail-benefits">
            <span>
              {settings && settings.shipping_cost === 0
                ? "✓ ارسال رایگان"
                : "✓ ارسال امن و مطمئن"}
            </span>
            <span>✓ پشتیبانی پاسخگو</span>
            <span>✓ امکان تعویض</span>
          </div>
          <div className="product-policy-link">
            <Link href="/size-guide">راهنمای انتخاب سایز</Link>
            <Link href="/returns">شرایط تعویض و مرجوعی</Link>
            <Link href="/shipping">شرایط ارسال سفارش</Link>
          </div>
        </div>
      </div>
      <section className="product-seo-content" aria-labelledby="product-guides-title">
        <h2 id="product-guides-title">راهنمای انتخاب و نگهداری کفش ورزشی</h2>
        <p>
          برای انتخاب مطمئن‌تر {current.name}، اندازه پای خود را با راهنمای سایز مقایسه کنید و
          نکات مربوط به نوع رشته و نگهداری کفش را بخوانید.
        </p>
        <div className="category-seo-guides">
          {current.category_slug && current.category ? (
            <Link href={`/categories/${encodeURIComponent(current.category_slug)}`} prefetch={false}>
              مشاهده همه محصولات {current.category}
            </Link>
          ) : null}
          <Link href="/guides/basketball-shoe-guide" prefetch={false}>
            راهنمای انتخاب کفش بسکتبال
          </Link>
          <Link href="/guides/training-shoe-guide" prefetch={false}>
            راهنمای انتخاب کفش تمرین
          </Link>
          <Link href="/guides/shoe-care-guide" prefetch={false}>
            راهنمای نگهداری از کفش ورزشی
          </Link>
          <Link href="/guides/basketball-vs-volleyball-shoes" prefetch={false}>
            تفاوت کفش بسکتبال و والیبال
          </Link>
          <Link href="/size-guide" prefetch={false}>
            راهنمای انتخاب سایز
          </Link>
        </div>
      </section>
    </main>
  );
}

/* ==================== CART ==================== */
function Cart({
  items,
  remove,
  updateQty,
  go,
  couponCode,
  onCouponChange,
  settings,
}: {
  items: Product[];
  remove: (key: string) => void;
  updateQty: (key: string, delta: number) => void;
  go: (p: Page) => void;
  couponCode?: string;
  onCouponChange?: (code: string) => void;
  settings: PublicStoreSettings | null;
}) {
  const subtotal = items.reduce((sum, p) => sum + p.price * (p.quantity || 1), 0);
  const [coupon, setCoupon] = useState(couponCode || "");
  const [appliedCode, setAppliedCode] = useState(couponCode || "");
  const [discountAmount, setDiscountAmount] = useState(0);
  const [couponMessage, setCouponMessage] = useState("");
  const [couponError, setCouponError] = useState("");
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const shippingCost =
    settings == null
      ? null
      : settings.free_shipping_threshold > 0 && subtotal >= settings.free_shipping_threshold
      ? 0
      : settings.shipping_cost;
  const total = Math.max(subtotal - discountAmount, 0) + (shippingCost || 0);

  useEffect(() => {
    let cancelled = false;
    if (!appliedCode || subtotal <= 0) {
      setDiscountAmount(0);
      return;
    }
    validateDiscountCode(appliedCode, subtotal)
      .then((res) => {
        if (!cancelled) {
          setDiscountAmount(res.discount_amount || 0);
          setCouponMessage(`کد تخفیف اعمال شد؛ تخفیف: ${formatPrice(res.discount_amount || 0)}`);
          setCouponError("");
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setDiscountAmount(0);
          setCouponMessage("");
          setCouponError(getResponseString(e, "error") || "کد تخفیف نامعتبر است.");
          setAppliedCode("");
          onCouponChange?.("");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [appliedCode, subtotal, onCouponChange]);

  const applyCoupon = async () => {
    const code = coupon.trim();
    if (!code) {
      setCouponError("کد تخفیف را وارد کنید.");
      setCouponMessage("");
      return;
    }
    setCheckingCoupon(true);
    setCouponError("");
    setCouponMessage("");
    try {
      const res = await validateDiscountCode(code, subtotal);
      setAppliedCode(code);
      setDiscountAmount(res.discount_amount || 0);
      setCouponMessage(`کد تخفیف اعمال شد؛ تخفیف: ${formatPrice(res.discount_amount || 0)}`);
      onCouponChange?.(code);
    } catch (e: unknown) {
      setCouponError(getResponseString(e, "error") || "کد تخفیف نامعتبر است.");
      setDiscountAmount(0);
      setAppliedCode("");
      onCouponChange?.("");
    } finally {
      setCheckingCoupon(false);
    }
  };

  const removeCoupon = () => {
    setCoupon("");
    setAppliedCode("");
    setDiscountAmount(0);
    setCouponMessage("");
    setCouponError("");
    onCouponChange?.("");
  };

  return (
    <main className="inner-page cart-page">
      <div className="page-heading compact">
        <p>خانه / سبد خرید</p>
        <h1>سبد خرید شما</h1>
      </div>
      {items.length === 0 ? (
        <div className="empty-cart">
          <Icon name="bag" size={54} />
          <h2>سبد خرید شما خالی است</h2>
          <p>محصولات مورد علاقه‌تان را پیدا کنید و به سبد اضافه کنید.</p>
          <button className="primary-btn" onClick={() => go("shop")}>
            رفتن به فروشگاه
          </button>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-items">
            {items.map((p) => {
              const key = cartItemKey(p);
              const qty = p.quantity || 1;
              return (
                <article key={key}>
                  <ProductImage
                    src={p.image}
                    alt={p.name}
                    width={250}
                    height={250}
                    sizes="100px"
                    className="object-cover w-full h-full"
                  />
                  <div>
                    <small>{p.category}</small>
                    <h3>{p.name}</h3>
                    <p>
                      {p.size ? `سایز: ${toFaDigits(p.size)}` : "سایز: —"}{" "}
                      <span>رنگ: {p.color || "—"}</span>
                    </p>
                    <div className="cart-qty-row">
                      <div className="cart-qty">
                        <button
                          type="button"
                          aria-label="کاهش تعداد"
                          onClick={() => updateQty(key, -1)}
                        >
                          <Minus size={14} />
                        </button>
                        <span>{toFaDigits(qty)}</span>
                        <button
                          type="button"
                          aria-label="افزایش تعداد"
                          onClick={() => updateQty(key, 1)}
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                      <strong>{formatPrice(p.price * qty)}</strong>
                    </div>
                  </div>
                  <button onClick={() => remove(key)} aria-label="حذف">
                    <Icon name="trash" size={19} />
                  </button>
                </article>
              );
            })}
          </div>
          <aside className="order-summary">
            <h2>خلاصه سفارش</h2>
            <p>
              <span>مجموع کالاها</span>
              <b>{formatPrice(subtotal)}</b>
            </p>
            <p>
              <span>هزینه ارسال</span>
              <b className={shippingCost === 0 ? "green" : ""}>
                {shippingCost == null
                  ? "در حال محاسبه..."
                  : shippingCost === 0
                  ? "رایگان"
                  : formatPrice(shippingCost)}
              </b>
            </p>
            <div className="coupon">
              <input
                placeholder="کد تخفیف"
                value={coupon}
                onChange={(e) => setCoupon(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applyCoupon()}
              />
              <button type="button" onClick={applyCoupon} disabled={checkingCoupon}>
                {checkingCoupon ? "..." : "اعمال"}
              </button>
            </div>
            {couponError && <p style={{ color: "#FCA5A5", fontSize: 12 }}>{couponError}</p>}
            {couponMessage && <p style={{ color: "#86EFAC", fontSize: 12 }}>{couponMessage}</p>}
            {discountAmount > 0 && (
              <p>
                <span>
                  تخفیف{" "}
                  <button type="button" onClick={removeCoupon} style={{ border: 0, background: "none", color: "#FCA5A5", cursor: "pointer", fontSize: 10 }}>
                    حذف کد
                  </button>
                </span>
                <b style={{ color: "#86EFAC" }}>- {formatPrice(discountAmount)}</b>
              </p>
            )}
            <hr />
            <p className="total">
              <span>مبلغ تقریبی قابل پرداخت</span>
              <b>{formatPrice(total)}</b>
            </p>
            <small style={{ display: "block", color: "#B3BFD1", fontSize: 10, marginBottom: 10 }}>
              مبلغ نهایی و هزینه ارسال در سرور به‌صورت دقیق محاسبه می‌شود.
            </small>
            <button className="add-cart" onClick={() => go("checkout")}>
              ادامه فرایند خرید <Icon name="arrow" />
            </button>
          </aside>
        </div>
      )}
      <div className="purchase-policy-links">
        <span>قوانین و راهنماهای خرید:</span>
        <Link href="/terms">قوانین و مقررات</Link>
        <Link href="/privacy">حریم خصوصی</Link>
        <Link href="/returns">شرایط تعویض و مرجوعی</Link>
        <Link href="/shipping">شرایط ارسال سفارش</Link>
        <Link href="/size-guide">راهنمای انتخاب سایز</Link>
      </div>
    </main>
  );
}

/* ==================== ORDER UI HELPERS ==================== */
function useCopyText() {
  const [copied, setCopied] = useState(false);
  const copy = async (text: string) => {
    if (!text) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const el = document.createElement("textarea");
        el.value = text;
        el.setAttribute("readonly", "");
        el.style.position = "absolute";
        el.style.left = "-9999px";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return { copied, copy };
}

function OrderTimeline({ timeline }: { timeline?: TimelineItem[] }) {
  if (!timeline || timeline.length === 0) return null;
  return (
    <ol className="order-timeline">
      {timeline.map((step) => (
        <li
          key={step.key}
          className={`timeline-step ${step.completed ? "done" : ""} ${step.current ? "current" : ""}`}
        >
          <span className="timeline-dot">{step.completed ? <Check size={12} /> : null}</span>
          <div>
            <b>{step.label}</b>
            <small>{step.at ? formatDateTime(step.at) : step.completed ? "انجام شده" : "در انتظار"}</small>
          </div>
        </li>
      ))}
    </ol>
  );
}

function TrackingBox({ shipment }: { shipment?: Shipment | null }) {
  const { copied, copy } = useCopyText();
  if (!shipment || (!shipment.tracking_code && !shipment.carrier)) return null;
  return (
    <div className="tracking-box">
      <div className="tracking-head">
        <Truck size={18} />
        <b>اطلاعات ارسال و رهگیری</b>
      </div>
      <div className="tracking-grid">
        <div>
          <small>شرکت حمل‌ونقل</small>
          <b>{shipment.carrier_label || shipment.carrier || "—"}</b>
        </div>
        <div>
          <small>کد رهگیری پستی</small>
          <div className="tracking-code-row">
            <b dir="ltr">{shipment.tracking_code || "هنوز ثبت نشده"}</b>
            {shipment.tracking_code && (
              <button type="button" className="btn-tiny" onClick={() => copy(shipment.tracking_code)}>
                <Copy size={13} />
                {copied ? "کپی شد" : "کپی"}
              </button>
            )}
          </div>
        </div>
        <div>
          <small>تاریخ ارسال</small>
          <b>{formatDateTime(shipment.shipped_at)}</b>
        </div>
      </div>
      {shipment.tracking_code && shipment.tracking_url && (
        <a
          className="tracking-link"
          href={shipment.tracking_url}
          target="_blank"
          rel="noopener noreferrer"
        >
          پیگیری در سایت شرکت حمل‌ونقل
          <ExternalLink size={13} />
        </a>
      )}
      {shipment.notes && <p className="tracking-note">{shipment.notes}</p>}
    </div>
  );
}

function OrderItemsTable({ items }: { items?: OrderItem[] }) {
  if (!items || items.length === 0) return <p className="muted-line">قلمی برای این سفارش ثبت نشده است.</p>;
  return (
    <div className="order-items-wrap">
      <table className="data-table order-items-table">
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
          {items.map((item) => (
            <tr key={item.id}>
              <td>{item.product_name_snapshot || item.product_name || "—"}</td>
              <td>{item.color || "—"}</td>
              <td>{toFaDigits(item.size || "—")}</td>
              <td>{toFaDigits(item.quantity)}</td>
              <td>{formatPrice(item.unit_price)}</td>
              <td><b>{formatPrice(item.total_price)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const RECEIPT_MIME_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

function validateReceiptFile(file: File | null): string {
  if (!file) return "بارگذاری تصویر رسید الزامی است.";
  if (!RECEIPT_MIME_TYPES.includes((file.type || "").toLowerCase())) {
    return "فقط تصویر JPG، PNG یا WebP مجاز است.";
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return "حجم تصویر رسید نباید بیشتر از ۵ مگابایت باشد.";
  }
  return "";
}

const receiptTypeText = (raw: string) => {
  const value = (raw || "").split(";")[0].trim().toLowerCase();
  return value.replace("image/jpeg", "image/jpg").replace("image/", "").toUpperCase();
};

async function copyToClipboard(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
    const area = document.createElement("textarea");
    area.value = value;
    area.setAttribute("readonly", "true");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function CardPaymentInfoBox({
  info,
  compact = false,
  orderAmount,
}: {
  info: CardPaymentPublicInfo;
  compact?: boolean;
  orderAmount?: number;
}) {
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");

  const copyCard = async () => {
    const ok = await copyToClipboard(info.card_number);
    setCopied(ok ? "ok" : "fail");
    window.setTimeout(() => setCopied(""), 1800);
  };

  if (!info.enabled || !info.card_number) return null;
  return (
    <div className={`card-payment-box ${compact ? "compact" : ""}`}>
      <div className="card-payment-row">
        <span>شماره کارت مقصد</span>
        <b className="card-number-line" dir="ltr">
          {toFaDigits(info.card_number)}
        </b>
        <button type="button" className="btn-tiny card-payment-copy" onClick={copyCard}>
          {copied === "ok" ? <Check size={13} /> : <Copy size={13} />}
          {copied === "ok" ? "کپی شد" : copied === "fail" ? "کپی نشد" : "کپی شماره کارت"}
        </button>
      </div>
      <div className="card-payment-row">
        <span>به نام / بانک</span>
        <b>
          {info.account_name} — {info.bank_name}
        </b>
      </div>
      {orderAmount != null && (
        <div className="card-payment-row">
          <span>مبلغ قابل پرداخت سفارش</span>
          <b>{formatPrice(orderAmount)}</b>
        </div>
      )}
      {info.instructions && <p className="card-instructions">{info.instructions}</p>}
    </div>
  );
}

function CardPaymentPanel({
  order,
  guestMobile,
  guestToken,
  onOrderRefresh,
}: {
  order: Order;
  guestMobile?: string;
  guestToken?: string;
  onOrderRefresh?: () => void | Promise<void>;
}) {
  const identity: CardPaymentIdentity = useMemo(
    () => ({
      orderId: order.id,
      orderNumber: order.order_number,
      mobile: guestMobile || order.guest_mobile || undefined,
      guestToken: guestToken || undefined,
    }),
    [order.id, order.order_number, order.guest_mobile, guestMobile, guestToken]
  );
  const [cardInfo, setCardInfo] = useState<CardPaymentPublicInfo | null>(null);
  const [payments, setPayments] = useState<CardPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [paidAmount, setPaidAmount] = useState("");
  const [trackingCode, setTrackingCode] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [receiptUrl, setReceiptUrl] = useState("");
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchCardPayments(identity);
      setPayments(res.results || []);
    } catch (e: unknown) {
      setError(getErrorMessage(e, "دریافت وضعیت پرداخت کارت‌به‌کارت انجام نشد."));
    } finally {
      setLoading(false);
    }
  }, [identity]);

  useEffect(() => {
    fetchCardPaymentSettings()
      .then((info) => setCardInfo(info))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments, order.payment_status, order.status, order.updated_at]);

  useEffect(() => {
    if (!receiptFile) {
      setReceiptPreview("");
      return;
    }
    const url = URL.createObjectURL(receiptFile);
    setReceiptPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [receiptFile]);

  const latest = payments[0] || null;

  useEffect(() => {
    let active = true;
    let objectUrl = "";
    setReceiptUrl("");
    if (!latest?.has_receipt) return;
    setReceiptLoading(true);
    fetchCardPaymentReceiptBlob(latest.id, identity)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setReceiptUrl(objectUrl);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setReceiptLoading(false);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [latest?.id, latest?.has_receipt, identity]);

  const orderPaid = order.payment_status === "successful" || order.status === "cancelled";
  const cardEnabled = Boolean(cardInfo?.enabled && cardInfo.card_number);
  const canUseExisting =
    latest?.status === "awaiting_payment" && order.payment_status !== "successful" && order.status !== "cancelled";
  const canStartNew =
    !orderPaid &&
    cardEnabled &&
    (!latest || latest.status === "rejected" || latest.status === "cancelled");
  const canSubmit = canUseExisting || canStartNew;

  const openForm = () => {
    setActionError("");
    setSuccessMsg("");
    setPaidAmount(String(latest?.status === "awaiting_payment" ? latest.expected_amount : order.total_amount || ""));
    setTrackingCode("");
    setPaidAt("");
    setReceiptFile(null);
    setUploadProgress(0);
    setShowForm(true);
  };

  const onReceiptChange = (file: File | null) => {
    setActionError("");
    const validation = validateReceiptFile(file);
    if (validation) {
      setActionError(validation);
      if (!file) setReceiptFile(null);
      return;
    }
    setReceiptFile(file);
    setUploadProgress(0);
  };

  const submitReupload = async () => {
    setActionError("");
    setSuccessMsg("");
    const amountDigits = normalizeDigits(paidAmount.trim());
    if (!amountDigits || !/^\d+$/.test(amountDigits) || Number(amountDigits) <= 0) {
      setActionError("مبلغ واریز شده را به تومان و به صورت عدد صحیح مثبت وارد کنید.");
      return;
    }
    const receiptError = validateReceiptFile(receiptFile);
    if (receiptError || !receiptFile) {
      setActionError(receiptError || "بارگذاری تصویر رسید الزامی است.");
      return;
    }
    setSubmitting(true);
    setUploadProgress(0);
    let startedNew = false;
    try {
      let target = canUseExisting ? latest : null;
      if (!target) {
        const started = await startCardPayment(order.id, identity);
        target = started.payment;
        startedNew = true;
      }
      const res = await submitCardPayment(
        target.id,
        {
          paidAmount: amountDigits,
          trackingCode: trackingCode.trim(),
          paidAt: paidAt ? new Date(paidAt).toISOString() : undefined,
          receipt: receiptFile,
        },
        identity,
        setUploadProgress
      );
      setSuccessMsg(res.message || "رسید پرداخت با موفقیت ثبت شد.");
      setShowForm(false);
      setReceiptFile(null);
      await loadPayments();
      await onOrderRefresh?.();
    } catch (e: unknown) {
      setActionError(getErrorMessage(e, "ثبت رسید پرداخت انجام نشد."));
      setUploadProgress(0);
      if (startedNew) await loadPayments();
    } finally {
      setSubmitting(false);
    }
  };

  if (!latest && !cardEnabled) return null;
  if (!latest && order.payment_status === "successful") return null;
  if (loading && !latest && !cardInfo) return null;

  return (
    <div className="order-detail-section card-payment-panel">
      <div className="card-payment-status-head">
        <div>
          <h3>پرداخت کارت‌به‌کارت</h3>
          <small>
            شماره سفارش: <span dir="ltr">{order.order_number}</span>
          </small>
          {latest && (
            <small>
              کد پیگیری درخواست: <span dir="ltr">{latest.payment_code}</span>
            </small>
          )}
        </div>
        {latest ? (
          <span className={cardStatusTone(latest.status)}>
            {latest.status_label || CARD_PAYMENT_STATUS_LABELS[latest.status] || latest.status}
          </span>
        ) : (
          <span className="status-pill status-gold">در انتظار ثبت رسید</span>
        )}
      </div>

      {loading && !payments.length && <p className="muted-line">در حال دریافت وضعیت پرداخت...</p>}
      {error && (
        <div className="account-message error">
          <AlertCircle size={15} />
          <span>{error}</span>
        </div>
      )}

      {latest && (
        <>
          <div className="card-payment-info-grid">
            <div>
              <span>مبلغ مورد انتظار سفارش</span>
              <b>{formatPrice(latest.expected_amount)}</b>
            </div>
            <div>
              <span>مبلغ اعلام‌شده واریزی</span>
              <b>{latest.paid_amount != null ? formatPrice(latest.paid_amount) : "—"}</b>
            </div>
            <div>
              <span>کد پیگیری / مرجع</span>
              <b dir="ltr">{latest.tracking_code || "—"}</b>
            </div>
            <div>
              <span>زمان ثبت رسید</span>
              <b>{latest.submitted_at ? formatDateTime(latest.submitted_at) : "—"}</b>
            </div>
          </div>
          {latest.amount_mismatch && (
            <div className="account-message warning">
              <AlertCircle size={15} />
              <span>
                مبلغ واریزی اعلام‌شده با مبلغ سفارش تطابق ندارد؛ درخواست برای بررسی دستی مدیر علامت‌گذاری شده است.
              </span>
            </div>
          )}
          {latest.status === "pending_review" && (
            <p className="card-payment-note">
              رسید شما ثبت شده و در انتظار بررسی مدیر است. پس از تایید یا رد، نتیجه از طریق اعلان‌های حساب کاربری و همین بخش نمایش داده می‌شود.
            </p>
          )}
          {latest.status === "approved" && (
            <div className="account-message success">
              <CheckCircle2 size={15} />
              <span>پرداخت شما توسط مدیر تایید شده و سفارش وارد مراحل پردازش شده است.</span>
            </div>
          )}
          {latest.status === "rejected" && latest.rejection_reason && (
            <div className="account-message error">
              <AlertCircle size={15} />
              <span>دلیل رد رسید: {latest.rejection_reason}</span>
            </div>
          )}
          {(latest.status === "cancelled") && (
            <div className="account-message error">
              <AlertCircle size={15} />
              <span>این درخواست پرداخت لغو شده است؛ در صورت نیاز می‌توانید درخواست جدید ثبت کنید.</span>
            </div>
          )}

          {latest.has_receipt && (
            <div className="card-receipt-preview">
              <div className="card-receipt-preview-head">
                <span>تصویر رسید ثبت‌شده</span>
                {receiptUrl && (
                  <button type="button" className="btn-tiny" onClick={() => setZoomOpen(true)}>
                    <Eye size={13} />
                    بزرگ‌نمایی
                  </button>
                )}
              </div>
              {receiptLoading ? (
                <p className="muted-line">در حال بارگذاری تصویر رسید...</p>
              ) : receiptUrl ? (
                <button type="button" className="card-receipt-thumb" onClick={() => setZoomOpen(true)}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- private receipt shown from authenticated blob URL */}
                  <img src={receiptUrl} alt="تصویر رسید پرداخت" />
                </button>
              ) : (
                <p className="muted-line">نمایش تصویر رسید در دسترس نیست.</p>
              )}
            </div>
          )}
        </>
      )}

      {successMsg && (
        <div className="account-message success">
          <CheckCircle2 size={15} />
          <span>{successMsg}</span>
        </div>
      )}
      {actionError && (
        <div className="account-message error">
          <AlertCircle size={15} />
          <span>{actionError}</span>
        </div>
      )}

      {latest?.status === "rejected" && !cardEnabled && !canUseExisting && (
        <p className="card-payment-note">
          امکان ثبت رسید جدید در حال حاضر توسط مدیر غیرفعال شده است؛ لطفاً با پشتیبانی تماس بگیرید.
        </p>
      )}

      {canSubmit && !showForm && (
        <div className="order-detail-actions card-payment-actions">
          <button type="button" className="btn-gold" onClick={openForm}>
            <Upload size={14} />
            {latest?.status === "rejected" ? "ارسال رسید جدید" : "بارگذاری رسید پرداخت"}
          </button>
        </div>
      )}

      {showForm && canSubmit && (
        <div className="card-payment-form">
          {cardInfo?.enabled && cardInfo.card_number && (
            <CardPaymentInfoBox info={cardInfo} compact orderAmount={order.total_amount} />
          )}
          <div className="card-payment-fields">
            <label>
              مبلغ واریز شده (تومان)
              <input
                dir="ltr"
                inputMode="numeric"
                placeholder={String(order.total_amount)}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
              />
              <small>مبلغ مورد انتظار سفارش: {formatPrice(order.total_amount)}</small>
            </label>
            <label>
              کد پیگیری / شماره مرجع (اختیاری)
              <input
                dir="ltr"
                placeholder="مثلاً ۱۲۳۴۵۶"
                value={trackingCode}
                onChange={(e) => setTrackingCode(e.target.value)}
              />
            </label>
            <label>
              تاریخ و ساعت واریز (اختیاری)
              <input
                dir="ltr"
                type="datetime-local"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
              />
            </label>
            <label className="wide">
              تصویر رسید پرداخت (JPG، PNG یا WebP تا ۵ مگابایت)
              <input
                className="card-file-input"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onClick={(e) => {
                  (e.currentTarget as HTMLInputElement).value = "";
                }}
                onChange={(e) => onReceiptChange(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          {receiptFile && (
            <div className="card-receipt-upload-preview">
              {receiptPreview && (
                // eslint-disable-next-line @next/next/no-img-element -- local object URL preview
                <img src={receiptPreview} alt="پیش‌نمایش رسید" />
              )}
              <div>
                <b>{receiptFile.name}</b>
                <small>
                  {receiptTypeText(receiptFile.type)} • {toFaDigits(Math.ceil(receiptFile.size / 1024))} کیلوبایت
                </small>
                <div className="card-receipt-preview-actions">
                  <label className="btn-tiny">
                    تغییر تصویر
                    <input
                      type="file"
                      hidden
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => onReceiptChange(e.target.files?.[0] || null)}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn-tiny danger"
                    onClick={() => {
                      setReceiptFile(null);
                      setUploadProgress(0);
                    }}
                  >
                    <Trash2 size={13} />
                    حذف تصویر
                  </button>
                </div>
              </div>
            </div>
          )}
          {uploadProgress > 0 && submitting && (
            <div className="card-upload-progress">
              <div className="card-upload-bar">
                <span style={{ width: `${uploadProgress}%` }} />
              </div>
              <small>در حال بارگذاری رسید: {toFaDigits(uploadProgress)}٪</small>
            </div>
          )}
          <div className="form-actions">
            <button type="button" className="btn-gold" onClick={submitReupload} disabled={submitting}>
              {submitting
                ? uploadProgress > 0 && uploadProgress < 100
                  ? `در حال بارگذاری ${toFaDigits(uploadProgress)}٪...`
                  : "در حال ثبت رسید..."
                : "ثبت رسید پرداخت"}
            </button>
            <button type="button" className="btn-ghost" onClick={() => setShowForm(false)} disabled={submitting}>
              انصراف
            </button>
          </div>
          <p className="card-payment-note">
            سفارش شما فقط پس از بررسی و تایید مدیر پرداخت‌شده می‌شود. مبلغ مورد انتظار از مبلغ واقعی سفارش در سرور خوانده می‌شود.
          </p>
        </div>
      )}

      {zoomOpen && receiptUrl && (
        <div className="card-receipt-lightbox" role="dialog" aria-modal="true" onClick={() => setZoomOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element -- private receipt shown from authenticated blob URL */}
          <img src={receiptUrl} alt="تصویر بزرگ رسید پرداخت" onClick={(e) => e.stopPropagation()} />
          <button type="button" className="card-lightbox-close" onClick={() => setZoomOpen(false)} aria-label="بستن">
            <Close size={20} />
          </button>
        </div>
      )}
    </div>
  );
}

function OrderDetailView({
  order,
  onBack,
  onCancel,
  cancelling,
  actionError,
  showTracking = true,
  guestMobile,
  guestToken,
  onOrderRefresh,
}: {
  order: Order;
  onBack?: () => void;
  onCancel?: () => void;
  cancelling?: boolean;
  actionError?: string;
  showTracking?: boolean;
  guestMobile?: string;
  guestToken?: string;
  onOrderRefresh?: () => void | Promise<void>;
}) {
  const canCancel = !!onCancel && order.status !== "cancelled" && order.payment_status !== "successful";
  const itemsTotal = (order.items || []).reduce((sum, item) => sum + item.total_price, 0);
  return (
    <div className="order-detail">
      <div className="order-detail-head">
        <div>
          {onBack && (
            <button type="button" className="btn-link" onClick={onBack}>
              <ArrowRight size={15} />
              بازگشت به سفارش‌ها
            </button>
          )}
          <h2>
            سفارش <span dir="ltr">{order.order_number}</span>
          </h2>
          <small>ثبت‌شده در {formatDateTime(order.created_at)}</small>
        </div>
        <div className="order-card-badges">
          <span className={statusTone(order.status)}>
            {order.status_label || ORDER_STATUS_LABELS[order.status] || order.status}
          </span>
          <span className={paymentTone(order.payment_status)}>
            {order.payment_status_label || PAYMENT_STATUS_LABELS[order.payment_status] || order.payment_status}
          </span>
        </div>
      </div>

      {actionError && (
        <div className="account-message error">
          <AlertCircle size={16} />
          <span>{actionError}</span>
        </div>
      )}

      <div className="order-detail-section">
        <h3>وضعیت و روند سفارش</h3>
        <OrderTimeline timeline={order.timeline} />
      </div>

      {order.shipment && showTracking && (
        <div className="order-detail-section">
          <TrackingBox shipment={order.shipment} />
        </div>
      )}

      <CardPaymentPanel
        order={order}
        guestMobile={guestMobile}
        guestToken={guestToken}
        onOrderRefresh={onOrderRefresh}
      />

      {order.status === "cancelled" && order.cancellation_reason && (
        <div className="account-message error">
          <AlertCircle size={16} />
          <span>دلیل لغو: {order.cancellation_reason}</span>
        </div>
      )}

      <div className="order-detail-section">
        <h3>اقلام سفارش</h3>
        <OrderItemsTable items={order.items} />
        <div className="order-totals">
          <p><span>جمع کالاها</span><b>{formatPrice(order.subtotal || itemsTotal)}</b></p>
          <p><span>هزینه ارسال</span><b>{order.shipping_cost === 0 ? "رایگان" : formatPrice(order.shipping_cost || 0)}</b></p>
          {order.discount_amount > 0 && (
            <p><span>تخفیف {order.discount_code ? `(${order.discount_code})` : ""}</span><b>- {formatPrice(order.discount_amount)}</b></p>
          )}
          <p className="order-total-row"><span>مبلغ نهایی</span><b>{formatPrice(order.total_amount)}</b></p>
        </div>
      </div>

      <div className="order-detail-grid">
        <div className="order-detail-section">
          <h3>اطلاعات تحویل</h3>
          <dl className="detail-list">
            <div><dt>گیرنده</dt><dd>{order.guest_name || "—"}</dd></div>
            <div><dt>موبایل</dt><dd dir="ltr">{order.guest_mobile || "—"}</dd></div>
            <div><dt>استان / شهر</dt><dd>{[order.guest_province, order.guest_city].filter(Boolean).join(" / ") || "—"}</dd></div>
            <div><dt>نشانی</dt><dd>{order.guest_address || "—"}</dd></div>
            <div><dt>کد پستی</dt><dd dir="ltr">{order.guest_postal_code || "—"}</dd></div>
          </dl>
        </div>
        <div className="order-detail-section">
          <h3>تاریخچه وضعیت</h3>
          {order.status_history && order.status_history.length > 0 ? (
            <ul className="status-history">
              {order.status_history.map((item) => (
                <li key={item.id}>
                  <span className="history-dot" />
                  <div>
                    <b>{item.to_status_label || ORDER_STATUS_LABELS[item.to_status] || item.to_status}</b>
                    <small>{formatDateTime(item.created_at)}</small>
                    {item.note && <p>{item.note}</p>}
                    {item.changed_by_name && <p className="history-actor">توسط: {item.changed_by_name}</p>}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-line">تاریخچه‌ای ثبت نشده است.</p>
          )}
        </div>
      </div>

      {canCancel && (
        <div className="order-detail-actions">
          <button type="button" className="btn-danger" onClick={onCancel} disabled={cancelling}>
            {cancelling ? "در حال لغو..." : "لغو سفارش پرداخت‌نشده"}
          </button>
        </div>
      )}
    </div>
  );
}

/* ==================== CHECKOUT ==================== */
function Checkout({
  items,
  go,
  couponCode,
  settings,
  onPaymentRedirect,
}: {
  items: Product[];
  go: (p: Page) => void;
  couponCode?: string;
  settings: PublicStoreSettings | null;
  onPaymentRedirect?: () => void;
}) {
  const subtotal = items.reduce((sum, p) => sum + p.price * (p.quantity || 1), 0);
  const [form, setForm] = useState({
    name: "",
    family: "",
    mobile: "",
    postal: "",
    province: "",
    city: "",
    address: "",
  });
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("manual");
  const [profileUser, setProfileUser] = useState<AuthUser | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [discount, setDiscount] = useState(0);
  const [couponError, setCouponError] = useState("");
  const [serverShipping, setServerShipping] = useState<number | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<"gateway" | "card">("gateway");
  const [cardOrder, setCardOrder] = useState<Order | null>(null);
  const [cardMobile, setCardMobile] = useState("");
  const idempotencyRef = useRef<string>("");
  const cardPaymentInfo = settings?.card_payment;
  const cardPaymentEnabled = Boolean(cardPaymentInfo?.enabled && cardPaymentInfo.card_number);

  const newIdempotencyKey = () => {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
    return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  };
  if (!idempotencyRef.current) idempotencyRef.current = newIdempotencyKey();

  useEffect(() => {
    let cancelled = false;
    if (!couponCode || subtotal <= 0) {
      setDiscount(0);
      setCouponError("");
      return;
    }
    validateDiscountCode(couponCode, subtotal)
      .then((res) => {
        if (!cancelled) {
          setDiscount(res.discount_amount || 0);
          setCouponError("");
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) {
          setDiscount(0);
          setCouponError(getResponseString(e, "error") || "کد تخفیف نامعتبر است.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [couponCode, subtotal]);

  useEffect(() => {
    if (!getAccessToken()) return;
    let cancelled = false;
    Promise.all([
      fetchMe().catch(() => null),
      fetchAddresses().catch(() => [] as Address[]),
    ]).then(([u, list]) => {
      if (cancelled) return;
      setProfileUser(u);
      setSavedAddresses(list || []);
      const base = {
        name: u?.first_name || "",
        family: u?.last_name || "",
        mobile: u?.mobile || "",
        postal: u?.postal_code || "",
        province: u?.province || "",
        city: u?.city || "",
        address: u?.default_address || "",
      };
      if (list && list.length > 0) {
        const picked = list.find((a) => a.is_default) || list[0];
        setSelectedAddressId(String(picked.id));
        const parts = (picked.recipient_name || `${base.name} ${base.family}`.trim()).trim().split(/\s+/);
        setForm({
          name: parts[0] || base.name,
          family: parts.slice(1).join(" ") || base.family,
          mobile: picked.recipient_mobile || base.mobile,
          postal: picked.postal_code || base.postal,
          province: picked.province || base.province,
          city: picked.city || base.city,
          address: picked.address || base.address,
        });
      } else {
        setSelectedAddressId("manual");
        setForm((prev) => ({
          name: prev.name || base.name,
          family: prev.family || base.family,
          mobile: prev.mobile || base.mobile,
          postal: prev.postal || base.postal,
          province: prev.province || base.province,
          city: prev.city || base.city,
          address: prev.address || base.address,
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const setField = (key: keyof typeof form, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const selectSavedAddress = (value: string) => {
    setSelectedAddressId(value);
    if (value === "manual") {
      setForm({
        name: profileUser?.first_name || "",
        family: profileUser?.last_name || "",
        mobile: profileUser?.mobile || "",
        postal: profileUser?.postal_code || "",
        province: profileUser?.province || "",
        city: profileUser?.city || "",
        address: profileUser?.default_address || "",
      });
      return;
    }
    const picked = savedAddresses.find((a) => String(a.id) === value);
    if (!picked) return;
    const fallback = `${profileUser?.first_name || ""} ${profileUser?.last_name || ""}`.trim();
    const parts = (picked.recipient_name || fallback).trim().split(/\s+/);
    setForm({
      name: parts[0] || profileUser?.first_name || "",
      family: parts.slice(1).join(" ") || profileUser?.last_name || "",
      mobile: picked.recipient_mobile || profileUser?.mobile || "",
      postal: picked.postal_code || "",
      province: picked.province || "",
      city: picked.city || "",
      address: picked.address || "",
    });
  };

  const shippingEstimate =
    settings == null
      ? null
      : settings.free_shipping_threshold > 0 && subtotal >= settings.free_shipping_threshold
      ? 0
      : settings.shipping_cost;
  const effectiveShipping = serverShipping ?? shippingEstimate ?? 0;
  const total = Math.max(subtotal - discount, 0) + effectiveShipping;

  const handleSubmit = async () => {
    setError("");
    if (items.length === 0) {
      setError("سبد خرید شما خالی است.");
      return;
    }
    const mobile = normalizeDigits(form.mobile.trim());
    const postal = normalizeDigits(form.postal.trim());
    if (!form.name.trim() || !form.family.trim()) {
      setError("نام و نام خانوادگی گیرنده الزامی است.");
      return;
    }
    if (!/^09\d{9}$/.test(mobile)) {
      setError("شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.");
      return;
    }
    if (!/^\d{10}$/.test(postal)) {
      setError("کد پستی باید ۱۰ رقم باشد.");
      return;
    }
    if (!form.province.trim() || !form.city.trim()) {
      setError("استان و شهر الزامی است.");
      return;
    }
    if (form.address.trim().length < 10) {
      setError("نشانی کامل را وارد کنید (حداقل ۱۰ کاراکتر).");
      return;
    }
    const invalid = items.find((p) => !p.variantId);
    if (invalid) {
      setError(`برای «${invalid.name}» رنگ و سایز انتخاب نشده است. لطفاً از صفحه محصول دوباره به سبد اضافه کنید.`);
      return;
    }
    setSubmitting(true);
    try {
      const order = await createGuestOrder({
        guest_name: `${form.name.trim()} ${form.family.trim()}`.trim(),
        guest_mobile: mobile,
        guest_province: form.province.trim(),
        guest_city: form.city.trim(),
        guest_address: form.address.trim(),
        guest_postal_code: postal,
        address_id: selectedAddressId !== "manual" ? Number(selectedAddressId) : undefined,
        items: items.map((p) => ({ variant: p.variantId as number, quantity: p.quantity || 1 })),
        coupon_code: couponCode || undefined,
        idempotency_key: idempotencyRef.current,
      });
      setServerShipping(order.shipping_cost);

      if (paymentMethod === "card" && cardPaymentEnabled) {
        setCardMobile(mobile);
        setCardOrder(order);
        onPaymentRedirect?.();
        return;
      }

      const payment = await initiatePayment(order.id, order.guest_token);
      if (!payment.success || !payment.payment_url) {
        idempotencyRef.current = newIdempotencyKey();
        setError(
          payment.message ||
            "اتصال به درگاه پرداخت ناموفق بود. سفارش لغو و موجودی کالا آزاد شد؛ لطفاً دوباره تلاش کنید."
        );
        return;
      }
      // انتقال به درگاه پرداخت؛ سبد خرید فقط پس از ایجاد موفق تراکنش خالی می‌شود.
      onPaymentRedirect?.();
      window.location.href = payment.payment_url;
    } catch (e: unknown) {
      idempotencyRef.current = newIdempotencyKey();
      const data = parseApiError(e).response?.data;
      const record =
        typeof data === "object" && data !== null
          ? (data as Record<string, unknown>)
          : null;
      const status = getErrorStatus(e);
      let message = firstErrorMessage(record?.error) || firstErrorMessage(data);
      if (!message) {
        message =
          status === 503
            ? "درگاه پرداخت در حال حاضر پیکربندی نشده است؛ سفارش لغو و موجودی آزاد شد."
            : "ثبت سفارش یا اتصال به درگاه پرداخت انجام نشد.";
      }
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  if (cardOrder) {
    const refreshCardOrder = async () => {
      try {
        const fresh = getAccessToken()
          ? await fetchOrderDetail(cardOrder.order_number)
          : await trackOrder({ order_number: cardOrder.order_number, mobile: cardMobile });
        setCardOrder(fresh);
      } catch {
        // وضعیت پرداخت در پنل مستقل به‌روزرسانی شده است.
      }
    };
    return (
      <main className="inner-page checkout-page">
        <div className="page-heading compact">
          <p>سبد خرید / تکمیل سفارش / پرداخت کارت‌به‌کارت</p>
          <h1>پرداخت کارت‌به‌کارت</h1>
        </div>
        <div className="checkout-card-stage">
          <div className="card-payment-stage-head">
            <div>
              <p>سفارش شما با شماره زیر ثبت شد</p>
              <h2 dir="ltr">{cardOrder.order_number}</h2>
              <small>
                مبلغ سفارش: <b>{formatPrice(cardOrder.total_amount)}</b>
              </small>
            </div>
            <span className="status-pill status-gold">در انتظار پرداخت و تایید مدیر</span>
          </div>
          <div className="checkout-card-stage-grid">
            <div className="account-card checkout-card-panel">
              <CardPaymentPanel
                order={cardOrder}
                guestMobile={cardMobile}
                guestToken={getAccessToken() ? undefined : cardOrder.guest_token}
                onOrderRefresh={refreshCardOrder}
              />
            </div>
            <aside className="order-summary card-stage-summary">
              <h2>خلاصه پرداخت</h2>
              <p>
                <span>شماره سفارش</span>
                <b dir="ltr">{cardOrder.order_number}</b>
              </p>
              <p>
                <span>مبلغ قابل پرداخت</span>
                <b>{formatPrice(cardOrder.total_amount)}</b>
              </p>
              <p>
                <span>وضعیت سفارش</span>
                <b>{ORDER_STATUS_LABELS[cardOrder.status] || cardOrder.status}</b>
              </p>
              <p>
                <span>وضعیت پرداخت</span>
                <b>{PAYMENT_STATUS_LABELS[cardOrder.payment_status] || cardOrder.payment_status}</b>
              </p>
              <div className="card-stage-actions">
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => go(getAccessToken() ? "account" : "order-track")}
                >
                  {getAccessToken() ? "مشاهده در حساب کاربری" : "پیگیری سفارش"}
                </button>
                <button type="button" className="btn-ghost" onClick={() => go("shop")}>
                  بازگشت به فروشگاه
                </button>
              </div>
              <small className="safe">
                سفارش شما فقط پس از ثبت و تایید رسید توسط مدیر پرداخت‌شده محسوب می‌شود.
              </small>
            </aside>
          </div>
        </div>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="inner-page checkout-page">
        <div className="page-heading compact">
          <p>سبد خرید / تکمیل سفارش</p>
          <h1>تکمیل سفارش</h1>
        </div>
        <div className="empty-cart">
          <Icon name="bag" size={54} />
          <h2>سبد خرید شما خالی است</h2>
          <p>برای ثبت سفارش ابتدا محصولی به سبد اضافه کنید.</p>
          <button className="primary-btn" onClick={() => go("shop")}>
            رفتن به فروشگاه
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="inner-page checkout-page">
      <div className="page-heading compact">
        <p>سبد خرید / تکمیل سفارش</p>
        <h1>تکمیل سفارش</h1>
      </div>
      {error && (
        <p style={{ margin: "0 0 16px", padding: 12, borderRadius: 10, background: "rgba(255, 107, 129, .12)", border: "1px solid rgba(255, 107, 129, .3)", color: "#FFB3C0", fontSize: 13 }}>
          {error}
        </p>
      )}
      <div className="checkout-layout">
        <form className="checkout-form" onSubmit={(e) => { e.preventDefault(); handleSubmit(); }}>
          <h2>
            <span>۱</span>
            اطلاعات ارسال
          </h2>
          {savedAddresses.length > 0 && (
            <div className="saved-address-picker">
              <p className="picker-title">آدرس تحویل را انتخاب کنید</p>
              <div className="saved-address-options">
                {savedAddresses.map((a) => (
                  <label
                    key={a.id}
                    className={`saved-address-option ${selectedAddressId === String(a.id) ? "selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="saved-address"
                      checked={selectedAddressId === String(a.id)}
                      onChange={() => selectSavedAddress(String(a.id))}
                    />
                    <div>
                      <b>
                        {a.title || "آدرس"}
                        {a.is_default && <span className="default-badge small">پیش‌فرض</span>}
                      </b>
                      <small>
                        {[a.province, a.city, a.address].filter(Boolean).join("، ")}
                      </small>
                    </div>
                  </label>
                ))}
                <label className={`saved-address-option ${selectedAddressId === "manual" ? "selected" : ""}`}>
                  <input
                    type="radio"
                    name="saved-address"
                    checked={selectedAddressId === "manual"}
                    onChange={() => selectSavedAddress("manual")}
                  />
                  <div>
                    <b>آدرس جدید / ویرایش موقت</b>
                    <small>نشانی دیگری برای این سفارش وارد کنید</small>
                  </div>
                </label>
              </div>
            </div>
          )}
          <div className="form-grid">
            <label>
              نام
              <input placeholder="مثلاً آرمان" value={form.name} onChange={(e) => setField("name", e.target.value)} />
            </label>
            <label>
              نام خانوادگی
              <input placeholder="مثلاً موسوی" value={form.family} onChange={(e) => setField("family", e.target.value)} />
            </label>
            <label>
              شماره موبایل
              <input dir="ltr" inputMode="tel" placeholder="09120000000" value={form.mobile} onChange={(e) => setField("mobile", e.target.value)} />
            </label>
            <label>
              کد پستی
              <input dir="ltr" inputMode="numeric" placeholder="1234567890" value={form.postal} onChange={(e) => setField("postal", e.target.value)} />
            </label>
            <label>
              استان
              <input placeholder="تهران" value={form.province} onChange={(e) => setField("province", e.target.value)} />
            </label>
            <label>
              شهر
              <input placeholder="تهران" value={form.city} onChange={(e) => setField("city", e.target.value)} />
            </label>
            <label className="wide">
              نشانی کامل
              <textarea placeholder="خیابان، کوچه، پلاک و واحد" value={form.address} onChange={(e) => setField("address", e.target.value)} />
            </label>
          </div>
          <h2>
            <span>۲</span>
            روش پرداخت
          </h2>
          <div className="payment-methods">
            <label className={`payment ${paymentMethod === "gateway" ? "selected" : ""}`}>
              <input
                type="radio"
                name="payment"
                checked={paymentMethod === "gateway"}
                onChange={() => setPaymentMethod("gateway")}
              />
              <div>
                <b>پرداخت امن اینترنتی</b>
                <small>درگاه زرین‌پال • کلیه کارت‌های عضو شبکه شتاب</small>
              </div>
            </label>
            {cardPaymentEnabled && (
              <label className={`payment ${paymentMethod === "card" ? "selected" : ""}`}>
                <input
                  type="radio"
                  name="payment"
                  checked={paymentMethod === "card"}
                  onChange={() => setPaymentMethod("card")}
                />
                <div>
                  <b>پرداخت کارت‌به‌کارت</b>
                  <small>واریز به کارت فروشگاه و تایید رسید توسط مدیر</small>
                </div>
              </label>
            )}
          </div>
          {paymentMethod === "card" && cardPaymentInfo && (
            <div className="checkout-card-info">
              <CardPaymentInfoBox info={cardPaymentInfo} orderAmount={total} />
              <p className="card-payment-note">
                پس از ثبت سفارش، مبلغ واریز شده و تصویر رسید را بارگذاری می‌کنید. مبلغ نهایی سفارش
                در سرور محاسبه و مبنای بررسی قرار می‌گیرد.
              </p>
            </div>
          )}
        </form>
        <aside className="order-summary">
          <h2>سفارش شما</h2>
          {items.map((p) => (
            <div className="mini-item" key={cartItemKey(p)}>
              <ProductImage src={p.image} alt={p.name} width={110} height={110} sizes="56px" loading="lazy" decoding="async" className="object-cover w-full h-full" />
              <span>
                {p.name}
                <small>
                  {p.color ? `رنگ ${p.color}` : ""}{p.size ? ` • سایز ${toFaDigits(p.size)}` : ""}
                  {(p.quantity || 1) > 1 ? ` • تعداد ${toFaDigits(p.quantity || 1)}` : ""}
                </small>
              </span>
              <b>{formatPrice(p.price * (p.quantity || 1))}</b>
            </div>
          ))}
          <hr />
          <p>
            <span>جمع کالاها</span>
            <b>{formatPrice(subtotal)}</b>
          </p>
          <p>
            <span>هزینه ارسال</span>
            <b className={effectiveShipping === 0 ? "green" : ""}>
              {shippingEstimate == null && serverShipping == null
                ? "در سرور محاسبه می‌شود"
                : effectiveShipping === 0
                ? "رایگان"
                : formatPrice(effectiveShipping)}
            </b>
          </p>
          {discount > 0 && (
            <p>
              <span>تخفیف {couponCode ? `(${couponCode})` : ""}</span>
              <b style={{ color: "#86EFAC" }}>- {formatPrice(discount)}</b>
            </p>
          )}
          {couponError && <p style={{ color: "#FCA5A5", fontSize: 12 }}>{couponError}</p>}
          <p className="total">
            <span>مبلغ تقریبی نهایی</span>
            <b>{formatPrice(total)}</b>
          </p>
          <button type="button" className="add-cart" disabled={submitting} onClick={handleSubmit}>
            {submitting
              ? paymentMethod === "card"
                ? "در حال ثبت سفارش..."
                : "در حال اتصال به درگاه..."
              : paymentMethod === "card"
              ? "ثبت سفارش و ادامه پرداخت کارت‌به‌کارت"
              : "پرداخت و ثبت سفارش"}
          </button>
          <p className="checkout-legal-note">
            با ثبت سفارش،{" "}
            <Link href="/terms">قوانین و مقررات</Link>،{" "}
            <Link href="/privacy">حریم خصوصی</Link> و{" "}
            <Link href="/returns">شرایط تعویض و مرجوعی</Link> فروشگاه را می‌پذیرید.
          </p>
          <small className="safe">
            {paymentMethod === "card"
              ? "پس از ثبت سفارش، رسید پرداخت را بارگذاری می‌کنید و مدیر آن را بررسی می‌کند."
              : "پرداخت از طریق درگاه امن بانکی انجام می‌شود و مبلغ نهایی در سرور محاسبه می‌گردد."}
          </small>
        </aside>
      </div>
    </main>
  );
}

/* ==================== ORDER TRACK ==================== */
function OrderTrack({ settings }: { settings: PublicStoreSettings | null }) {
  const [orderNumber, setOrderNumber] = useState("");
  const [mobile, setMobile] = useState("");
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    setError("");
    setOrder(null);
    if (!orderNumber.trim() || !mobile.trim()) {
      setError("شماره سفارش و شماره موبایل را وارد کنید.");
      return;
    }
    setLoading(true);
    try {
      const res = await trackOrder({ order_number: orderNumber.trim(), mobile: mobile.trim() });
      setOrder(res);
    } catch (e: unknown) {
      setError(getResponseString(e, "error") || "سفارش با این مشخصات یافت نشد.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="inner-page">
      <div className="page-heading compact">
        <p>خانه / پیگیری سفارش</p>
        <h1>پیگیری سفارش</h1>
      </div>
      <div className="account-form" style={{ margin: "0 auto 24px" }}>
        {error && (
          <div style={{ marginBottom: 16, padding: 12, borderRadius: 10, background: "rgba(255, 107, 129, .12)", border: "1px solid rgba(255, 107, 129, .3)", color: "#FFB3C0", fontSize: 13 }}>
            {error}
          </div>
        )}
        <label>
          شماره سفارش
          <input dir="ltr" placeholder="FRV-..." value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
        </label>
        <label>
          شماره موبایل گیرنده
          <input dir="ltr" inputMode="tel" placeholder="09120000000" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </label>
        <button className="add-cart" onClick={submit} disabled={loading}>
          {loading ? "در حال جستجو..." : "پیگیری سفارش"}
        </button>
      </div>
      <div className="track-support-card">
        <h2>
          <Phone size={17} /> نیاز به راهنمایی یا پشتیبانی دارید؟
        </h2>
        <p>
          اگر در پیگیری سفارش مشکلی داشتید یا سوالی درباره وضعیت ارسال و مرجوعی دارید، از
          راه‌های زیر با پشتیبانی KATONI PURE در ارتباط باشید. لطفاً شماره سفارش خود را همراه
          داشته باشید.
        </p>
        <div className="track-support-links">
          {settings?.phone ? (
            <a href={`tel:${settings.phone.replace(/\s+/g, "")}`}>
              <Phone size={14} /> <span dir="ltr">{settings.phone}</span>
            </a>
          ) : null}
          {settings?.email ? (
            <a href={`mailto:${settings.email}`}>
              <Mail size={14} /> <span dir="ltr">{settings.email}</span>
            </a>
          ) : null}
          {settings?.support_hours ? (
            <span>
              <Clock size={14} /> {settings.support_hours}
            </span>
          ) : null}
          <Link href="/contact">
            <Phone size={14} /> صفحه تماس با ما
          </Link>
          <Link href="/faq">
            <ShieldCheck size={14} /> سوالات متداول
          </Link>
        </div>
        {!settings?.phone && !settings?.email && (
          <p style={{ margin: "12px 0 0", color: "#F5C46B", fontSize: 11 }}>
            برخی راه‌های ارتباطی هنوز در پنل مدیریت ثبت نشده است؛ از صفحه تماس با ما وضعیت را
            ببینید.
          </p>
        )}
      </div>
      {order && (
        <div className="account-card track-order-card">
          <OrderDetailView
            order={order}
            guestMobile={mobile}
            onOrderRefresh={async () => {
              try {
                const fresh = await trackOrder({ order_number: order.order_number, mobile });
                setOrder(fresh);
              } catch {
                // به‌روزرسانی اختیاری است؛ وضعیت پرداخت در پنل مستقل نمایش داده می‌شود.
              }
            }}
          />
        </div>
      )}
    </main>
  );
}

/* ==================== PAYMENT RESULT ==================== */
function PaymentResult({ go }: { go: (p: Page) => void }) {
  const searchParams = useSearchParams();
  const initialSuccessRaw = (searchParams?.get("success") || "").toLowerCase();
  const initialStatus = searchParams?.get("status") || "";
  const initialOrderNumber = searchParams?.get("order_number") || "";
  const initialTransactionId = searchParams?.get("transaction_id") || "";
  const initialError = searchParams?.get("error") || "";
  const hasResult = !!searchParams?.toString();

  const [server, setServer] = useState<PaymentStatusResponse | null>(null);
  const [verifying, setVerifying] = useState(!!initialTransactionId);
  const [verifyError, setVerifyError] = useState("");

  useEffect(() => {
    if (!initialTransactionId) {
      setVerifying(false);
      return;
    }
    let cancelled = false;
    setVerifying(true);
    setVerifyError("");
    fetchPaymentStatus(initialTransactionId, initialOrderNumber || undefined)
      .then((res) => {
        if (!cancelled) setServer(res);
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setVerifyError(
          getResponseString(e, "error") ||
            "استعلام وضعیت پرداخت از سرور انجام نشد؛ لطفاً از صفحه پیگیری سفارش استفاده کنید."
        );
      })
      .finally(() => {
        if (!cancelled) setVerifying(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialTransactionId, initialOrderNumber]);

  const awaitingServer = !!initialTransactionId && verifying && !server;
  const serverStatus = server?.status || "";
  const success = !!server?.verified && serverStatus === "successful";
  const pending = !success && (awaitingServer || serverStatus === "pending");
  const status = serverStatus || initialStatus || (success ? "successful" : "failed");
  const orderNumber = server?.order_number || initialOrderNumber;
  const transactionId = server?.transaction_id || initialTransactionId;
  const error = verifyError || initialError;

  const heading = awaitingServer
    ? "در حال استعلام وضعیت پرداخت"
    : success
    ? "پرداخت موفق"
    : pending
    ? "پرداخت در انتظار تایید"
    : "نتیجه پرداخت";

  return (
    <main className="inner-page">
      <div className="page-heading compact">
        <p>خانه / نتیجه پرداخت</p>
        <h1>{heading}</h1>
      </div>
      <div className="empty-cart" style={{ maxWidth: 620, margin: "0 auto 60px" }}>
        <Icon name={success ? "check" : pending ? "bag" : "close"} size={54} />
        <h2>
          {awaitingServer
            ? "در حال بررسی وضعیت پرداخت از سرور..."
            : success
            ? "پرداخت شما با موفقیت تایید شد"
            : pending
            ? "پرداخت در انتظار تایید نهایی درگاه است"
            : "پرداخت ناموفق یا لغو شد"}
        </h2>
        {awaitingServer ? (
          <p>لطفاً چند لحظه صبر کنید تا نتیجه واقعی تراکنش از سرور استعلام شود.</p>
        ) : !hasResult || (!initialTransactionId && !initialOrderNumber) ? (
          <p>اطلاعات این صفحه کامل نیست. برای مشاهده وضعیت سفارش از صفحه پیگیری استفاده کنید.</p>
        ) : success ? (
          <>
            <p>سفارش شما پس از تایید نهایی درگاه، در وضعیت «در انتظار بررسی» قرار گرفت.</p>
            {orderNumber && (
              <p>
                شماره سفارش: <b dir="ltr">{orderNumber}</b>
              </p>
            )}
            {transactionId && (
              <p>
                کد پیگیری تراکنش: <b dir="ltr">{transactionId}</b>
              </p>
            )}
          </>
        ) : pending ? (
          <>
            <p>
              پرداخت هنوز از سمت درگاه نهایی نشده است. در صورت کسر وجه، وضعیت طی چند دقیقه
              به‌روزرسانی می‌شود؛ می‌توانید از صفحه پیگیری سفارش نیز بررسی کنید.
            </p>
            {orderNumber && (
              <p>
                شماره سفارش: <b dir="ltr">{orderNumber}</b> — وضعیت:{" "}
                {PAYMENT_STATUS_LABELS[status] || status}
              </p>
            )}
          </>
        ) : (
          <>
            <p>
              {error || "تراکنش تکمیل نشد یا توسط شما لغو شد. در صورت لغو سفارش، رزرو موجودی کالا آزاد شده است."}
            </p>
            {orderNumber && (
              <p>
                شماره سفارش: <b dir="ltr">{orderNumber}</b> — وضعیت:{" "}
                {PAYMENT_STATUS_LABELS[status] || status}
              </p>
            )}
            {!initialTransactionId && initialSuccessRaw === "true" && (
              <p>برای مشاهده وضعیت واقعی، از صفحه پیگیری سفارش استفاده کنید.</p>
            )}
          </>
        )}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 12 }}>
          <button className="primary-btn" onClick={() => go("shop")}>
            بازگشت به فروشگاه
          </button>
          <button className="primary-btn" onClick={() => go("order-track")}>
            پیگیری سفارش
          </button>
        </div>
      </div>
    </main>
  );
}

/* ==================== WISHLIST ==================== */
function Wishlist({
  items,
  go,
  openProduct,
  addToCart,
  removeFromWish,
}: {
  items: Product[];
  go: (p: Page) => void;
  openProduct: (p: Product) => void;
  addToCart: (p: Product) => void;
  removeFromWish: (id: number) => void;
}) {
  if (items.length === 0) {
    return (
      <main className="inner-page">
        <div className="page-heading compact">
          <p>خانه / علاقه‌مندی‌ها</p>
          <h1>علاقه‌مندی‌های شما</h1>
        </div>
        <div className="empty-cart">
          <Icon name="heart" size={54} />
          <h2>هیچ محصولی در علاقه‌مندی‌ها نیست</h2>
          <p>محصولات مورد علاقه را به لیست ذخیره‌شده اضافه کنید.</p>
          <button className="primary-btn" onClick={() => go("shop")}>
            رفتن به فروشگاه
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="inner-page">
      <div className="page-heading compact">
        <p>خانه / علاقه‌مندی‌ها</p>
        <h1>علاقه‌مندی‌های شما</h1>
      </div>
      <div className="products-grid catalog-grid">
        {items.map((p) => (
          <article key={p.id} className="product-card">
            <div className="product-image" onClick={() => openProduct(p)}>
              <ProductImage src={p.image} alt={p.name} width={900} height={900} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" loading="lazy" decoding="async" className="object-cover w-full h-full" />
              <button className="heart liked" onClick={(e) => {
                e.stopPropagation();
                removeFromWish(p.id);
              }}>
                <Icon name="heart" size={19} />
              </button>
            </div>
            <div className="product-info">
              <p>{p.category}</p>
              <h3 onClick={() => openProduct(p)} style={{ cursor: "pointer" }}>{p.name}</h3>
              <div className="price"><strong>{formatPrice(p.price)}</strong></div>
              <button className="add-cart" style={{ marginTop: 10 }} onClick={() => addToCart(p)}>
                افزودن به سبد خرید
              </button>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}

/* ==================== COMPARE ==================== */
function Compare({
  items,
  go,
  openProduct,
  removeFromCompare,
}: {
  items: Product[];
  go: (p: Page) => void;
  openProduct: (p: Product) => void;
  removeFromCompare: (id: number) => void;
}) {
  if (items.length === 0) {
    return (
      <main className="inner-page">
        <div className="page-heading compact">
          <p>خانه / مقایسه محصولات</p>
          <h1>مقایسه محصولات</h1>
        </div>
        <div className="empty-cart">
          <Icon name="compare" size={54} />
          <h2>هیچ محصولی برای مقایسه انتخاب نشده است</h2>
          <p>تا ۴ محصول را از صفحه محصولات برای مقایسه انتخاب کنید.</p>
          <button className="primary-btn" onClick={() => go("shop")}>
            رفتن به فروشگاه
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="inner-page">
      <div className="page-heading compact">
        <p>خانه / مقایسه محصولات</p>
        <h1>مقایسه محصولات</h1>
      </div>
      <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>ویژگی</th>
              {items.map((p) => (
                <th key={p.id} style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>
                  <button onClick={() => openProduct(p)} style={{ background: "none", border: 0, cursor: "pointer", font: "inherit", color: "inherit", padding: 0 }}>
                    {p.name}
                  </button>
                  <button onClick={() => removeFromCompare(p.id)} style={{ marginRight: 8, background: "none", border: 0, cursor: "pointer", color: "#4DA3FF" }}>
                    حذف
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)", fontWeight: 600 }}>قیمت</td>
              {items.map((p) => (
                <td key={p.id} style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>
                  {formatPrice(p.price)}
                </td>
              ))}
            </tr>
            <tr>
              <td style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>دسته‌بندی</td>
              {items.map((p) => (
                <td key={p.id} style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>{p.category || "—"}</td>
              ))}
            </tr>
            <tr>
              <td style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>برند</td>
              {items.map((p) => (
                <td key={p.id} style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>{p.brand_name || "—"}</td>
              ))}
            </tr>
            <tr>
              <td style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>جنسیت</td>
              {items.map((p) => (
                <td key={p.id} style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>{GENDER_LABELS[p.gender || ""] || p.gender || "یونیسکس"}</td>
              ))}
            </tr>
            <tr>
              <td style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)" }}>توضیح کوتاه</td>
              {items.map((p) => (
                <td key={p.id} style={{ textAlign: "right", padding: "12px", borderBottom: "1px solid var(--line)", fontSize: 12, lineHeight: 2 }}>{p.short_description || "—"}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </main>
  );
}

/* ==================== ACCOUNT ==================== */
type AccountTab = "overview" | "profile" | "addresses" | "orders" | "history" | "wishlist" | "security" | "notifications";

type AddressFormState = {
  title: string;
  recipient_name: string;
  recipient_mobile: string;
  province: string;
  city: string;
  address: string;
  postal_code: string;
  is_default: boolean;
};

const EMPTY_ADDRESS_FORM: AddressFormState = {
  title: "",
  recipient_name: "",
  recipient_mobile: "",
  province: "",
  city: "",
  address: "",
  postal_code: "",
  is_default: false,
};

function Account({
  go,
  wishlist,
  openProduct,
  addToCart,
  removeFromWish,
}: {
  go: (p: Page) => void;
  wishlist: Product[];
  openProduct: (p: Product) => void;
  addToCart: (p: Product) => void;
  removeFromWish: (id: number) => void;
}) {
  const [isLogin, setIsLogin] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [formData, setFormData] = useState({ fullName: "", mobile: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [dataError, setDataError] = useState("");
  const [tab, setTab] = useState<AccountTab>("overview");

  // Profile
  const [profileForm, setProfileForm] = useState({ first_name: "", last_name: "", email: "" });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState("");
  const [profileSuccess, setProfileSuccess] = useState("");

  // Addresses
  const [addressForm, setAddressForm] = useState<AddressFormState | null>(null);
  const [editingAddressId, setEditingAddressId] = useState<number | null>(null);
  const [addressSaving, setAddressSaving] = useState(false);
  const [addressError, setAddressError] = useState("");
  const [addressSuccess, setAddressSuccess] = useState("");
  const [addressActionId, setAddressActionId] = useState<number | null>(null);

  // Orders
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderActionLoading, setOrderActionLoading] = useState(false);
  const [orderActionError, setOrderActionError] = useState("");
  const [orderQuery, setOrderQuery] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [ordersRefreshing, setOrdersRefreshing] = useState(false);

  // Notifications
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState("");
  const [notificationsUnread, setNotificationsUnread] = useState(0);

  // Security
  const [passwordForm, setPasswordForm] = useState({
    old_password: "",
    new_password: "",
    confirm_password: "",
  });
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");

  const loadAccount = useCallback(async () => {
    setDataLoading(true);
    setDataError("");
    try {
      const me = await fetchMe();
      setUser(me);
      const [ordersResult, addressesResult] = await Promise.allSettled([
        fetchMyOrders({ page_size: 100 }),
        fetchAddresses(),
      ]);
      if (ordersResult.status === "fulfilled") {
        setOrders(ordersResult.value.results || []);
      } else {
        setOrders([]);
      }
      if (addressesResult.status === "fulfilled") {
        setAddresses(addressesResult.value);
      } else {
        setAddresses([]);
      }
    } catch (err: unknown) {
      if (getErrorStatus(err) === 401) {
        await logout();
        setUser(null);
      } else {
        setDataError(getErrorMessage(err, "بارگذاری اطلاعات حساب انجام نشد."));
      }
    } finally {
      setDataLoading(false);
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    setOrdersRefreshing(true);
    try {
      const res = await fetchMyOrders({ page_size: 100 });
      setOrders(res.results || []);
    } catch (err: unknown) {
      setOrderActionError(getErrorMessage(err, "به‌روزرسانی سفارش‌ها انجام نشد."));
    } finally {
      setOrdersRefreshing(false);
    }
  }, []);

  const refreshAddresses = useCallback(async () => {
    try {
      const [list, me] = await Promise.all([fetchAddresses(), fetchMe()]);
      setAddresses(list);
      setUser(me);
    } catch {
      // خطای شبکه مانع نمایش وضعیت فعلی نمی‌شود
    }
  }, []);

  const loadNotifications = useCallback(async (silent = false) => {
    if (!getAccessToken()) return;
    if (!silent) setNotificationsLoading(true);
    setNotificationsError("");
    try {
      const res = await fetchNotifications({ page_size: 50 });
      setNotifications(res.results || []);
      setNotificationsUnread(res.unread_count || 0);
    } catch (err: unknown) {
      if (!silent) {
        setNotificationsError(getErrorMessage(err, "دریافت اعلان‌ها انجام نشد."));
      }
    } finally {
      if (!silent) setNotificationsLoading(false);
    }
  }, []);

  const markOneNotificationRead = async (id: number) => {
    setNotificationsError("");
    try {
      const res = await markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setNotificationsUnread(res.unread_count || 0);
    } catch (err: unknown) {
      setNotificationsError(getErrorMessage(err, "به‌روزرسانی وضعیت اعلان انجام نشد."));
    }
  };

  const markAllNotificationsAsRead = async () => {
    setNotificationsError("");
    try {
      const res = await markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setNotificationsUnread(res.unread_count || 0);
    } catch (err: unknown) {
      setNotificationsError(getErrorMessage(err, "خوانده‌شدن همه اعلان‌ها انجام نشد."));
    }
  };

  useEffect(() => {
    if (user) loadNotifications(true);
  }, [user, loadNotifications]);

  useEffect(() => {
    if (user && tab === "notifications") loadNotifications();
  }, [user, tab, loadNotifications]);

  useEffect(() => {
    if (isAdminAuthenticated()) {
      setAdminUser(
        getAdminUser() || {
          id: 0,
          mobile: "",
          email: "",
          first_name: "",
          last_name: "",
          is_staff: true,
          is_superuser: false,
          date_joined: "",
        }
      );
    }
    if (getAccessToken()) {
      loadAccount();
    }
  }, [loadAccount]);

  useEffect(() => {
    if (user) {
      setProfileForm({
        first_name: user.first_name || "",
        last_name: user.last_name || "",
        email: user.email || "",
      });
    }
  }, [user]);

  const handleInputChange = (field: keyof typeof formData, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async () => {
    setError("");
    if (!formData.mobile.trim() || !formData.password) {
      setError("شماره موبایل و رمز عبور را وارد کنید.");
      return;
    }
    if (!isLogin && formData.password.length < 8) {
      setError("رمز عبور باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    setLoading(true);
    try {
      if (!isLogin) {
        const [first_name, ...rest] = formData.fullName.trim().split(/\s+/);
        await registerUser({
          mobile: formData.mobile,
          password: formData.password,
          first_name,
          last_name: rest.join(" "),
        });
      }
      const res = await loginUser({
        mobile: formData.mobile,
        password: formData.password,
      });
      if (res.user.is_staff) {
        localStorage.setItem("admin_access_token", res.access);
        localStorage.setItem("admin_refresh_token", res.refresh);
        localStorage.setItem("admin_user", JSON.stringify(res.user));
        setAdminUser(res.user);
      } else {
        adminLogout();
        setAdminUser(null);
      }
      setUser(res.user);
      setTab("overview");
      await loadAccount();
    } catch (err: unknown) {
      const status = getErrorStatus(err);
      let message = getErrorMessage(err, "");
      if (!message) {
        message = status != null ? `خطای سرور (کد ${status})` : "ارتباط با سرور برقرار نشد.";
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    adminLogout();
    setAdminUser(null);
    setUser(null);
    setOrders([]);
    setAddresses([]);
    setNotifications([]);
    setNotificationsUnread(0);
    setSelectedOrder(null);
    go("home");
  };

  const saveProfile = async () => {
    setProfileError("");
    setProfileSuccess("");
    if (profileForm.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profileForm.email)) {
      setProfileError("فرمت ایمیل واردشده معتبر نیست.");
      return;
    }
    setProfileSaving(true);
    try {
      const updated = await updateMe({
        first_name: profileForm.first_name.trim(),
        last_name: profileForm.last_name.trim(),
        email: profileForm.email.trim(),
      });
      setUser(updated);
      setProfileSuccess("اطلاعات حساب با موفقیت ذخیره شد.");
    } catch (err: unknown) {
      setProfileError(getErrorMessage(err, "ذخیره اطلاعات انجام نشد."));
    } finally {
      setProfileSaving(false);
    }
  };

  const openNewAddress = () => {
    setEditingAddressId(null);
    setAddressForm({
      ...EMPTY_ADDRESS_FORM,
      recipient_name: `${user?.first_name || ""} ${user?.last_name || ""}`.trim(),
      recipient_mobile: user?.mobile || "",
      province: user?.province || "",
      city: user?.city || "",
      address: user?.default_address || "",
      is_default: addresses.length === 0,
    });
    setAddressError("");
    setAddressSuccess("");
  };

  const openEditAddress = (item: Address) => {
    setEditingAddressId(item.id);
    setAddressForm({
      title: item.title || "",
      recipient_name: item.recipient_name || "",
      recipient_mobile: item.recipient_mobile || "",
      province: item.province || "",
      city: item.city || "",
      address: item.address || "",
      postal_code: item.postal_code || "",
      is_default: !!item.is_default,
    });
    setAddressError("");
    setAddressSuccess("");
  };

  const saveAddress = async () => {
    if (!addressForm) return;
    setAddressError("");
    setAddressSuccess("");
    const mobile = normalizeDigits(addressForm.recipient_mobile.trim());
    const postal = normalizeDigits(addressForm.postal_code.trim());
    if (mobile && !/^09\d{9}$/.test(mobile)) {
      setAddressError("شماره موبایل گیرنده باید ۱۱ رقم و با ۰۹ شروع شود.");
      return;
    }
    if (!addressForm.province.trim() || !addressForm.city.trim()) {
      setAddressError("استان و شهر الزامی است.");
      return;
    }
    if (!/^\d{10}$/.test(postal)) {
      setAddressError("کد پستی باید ۱۰ رقم باشد.");
      return;
    }
    if (addressForm.address.trim().length < 10) {
      setAddressError("نشانی کامل باید حداقل ۱۰ کاراکتر باشد.");
      return;
    }
    setAddressSaving(true);
    try {
      const payload = {
        title: addressForm.title.trim(),
        recipient_name: addressForm.recipient_name.trim(),
        recipient_mobile: mobile,
        province: addressForm.province.trim(),
        city: addressForm.city.trim(),
        address: addressForm.address.trim(),
        postal_code: postal,
        is_default: addressForm.is_default,
      };
      if (editingAddressId != null) {
        await updateAddress(editingAddressId, payload);
      } else {
        await createAddress(payload);
      }
      setAddressForm(null);
      setEditingAddressId(null);
      setAddressSuccess(editingAddressId != null ? "آدرس با موفقیت ویرایش شد." : "آدرس جدید ذخیره شد.");
      await refreshAddresses();
    } catch (err: unknown) {
      setAddressError(getErrorMessage(err, "ذخیره آدرس انجام نشد."));
    } finally {
      setAddressSaving(false);
    }
  };

  const makeDefaultAddress = async (id: number) => {
    setAddressActionId(id);
    setAddressError("");
    setAddressSuccess("");
    try {
      await setDefaultAddress(id);
      await refreshAddresses();
      setAddressSuccess("آدرس پیش‌فرض تغییر کرد.");
    } catch (err: unknown) {
      setAddressError(getErrorMessage(err, "تغییر آدرس پیش‌فرض انجام نشد."));
    } finally {
      setAddressActionId(null);
    }
  };

  const removeAddress = async (id: number) => {
    if (!window.confirm("این آدرس حذف شود؟")) return;
    setAddressActionId(id);
    setAddressError("");
    setAddressSuccess("");
    try {
      await deleteAddress(id);
      await refreshAddresses();
      setAddressSuccess("آدرس حذف شد.");
    } catch (err: unknown) {
      setAddressError(getErrorMessage(err, "حذف آدرس انجام نشد."));
    } finally {
      setAddressActionId(null);
    }
  };

  const openOrder = async (orderNumber: string) => {
    setOrderActionError("");
    setOrderLoading(true);
    try {
      const detail = await fetchOrderDetail(orderNumber);
      setSelectedOrder(detail);
    } catch (err: unknown) {
      setOrderActionError(getErrorMessage(err, "دریافت جزئیات سفارش انجام نشد."));
    } finally {
      setOrderLoading(false);
    }
  };

  const handleCancelOrder = async () => {
    if (!selectedOrder) return;
    if (!window.confirm("آیا از لغو این سفارش اطمینان دارید؟")) return;
    setOrderActionError("");
    setOrderActionLoading(true);
    try {
      const updated = await cancelMyOrder(selectedOrder.order_number, "لغو توسط کاربر");
      setSelectedOrder(updated);
      await refreshOrders();
    } catch (err: unknown) {
      setOrderActionError(getErrorMessage(err, "لغو سفارش انجام نشد."));
    } finally {
      setOrderActionLoading(false);
    }
  };

  const submitPassword = async () => {
    setPasswordError("");
    setPasswordSuccess("");
    if (!passwordForm.old_password || !passwordForm.new_password) {
      setPasswordError("رمز عبور فعلی و رمز عبور جدید الزامی است.");
      return;
    }
    if (passwordForm.new_password.length < 8) {
      setPasswordError("رمز عبور جدید باید حداقل ۸ کاراکتر باشد.");
      return;
    }
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      setPasswordError("تکرار رمز عبور جدید با آن مطابقت ندارد.");
      return;
    }
    setPasswordSaving(true);
    try {
      const result = await changePassword(passwordForm);
      setPasswordSuccess(result.message || "رمز عبور با موفقیت تغییر کرد.");
      setPasswordForm({ old_password: "", new_password: "", confirm_password: "" });
    } catch (err: unknown) {
      setPasswordError(getErrorMessage(err, "تغییر رمز عبور انجام نشد."));
    } finally {
      setPasswordSaving(false);
    }
  };

  // ---------- Unauthenticated view ----------
  if (!user) {
    return (
      <main className="account-page">
        <div className="account-art">
          <div>
            <p>به خانواده KATONI PURE بپیوندید</p>
            <h1>
              برای رقابت
              <br />
              ساخته شدی.
            </h1>
            <span>
              از پیشنهادهای اختصاصی، پیگیری آسان سفارش‌ها و دسترسی زودتر به کالکشن‌ها بهره‌مند شوید.
            </span>
          </div>
        </div>
        <div className="account-form">
          <div className="logo">
            <BrandLockup />
          </div>
          <h2>{isLogin ? "خوش آمدید" : "ساخت حساب کاربری"}</h2>
          <p>
            {isLogin
              ? "برای ورود به حساب، اطلاعات خود را وارد کنید."
              : "با چند قدم ساده به خانواده KATONI PURE بپیوندید."}
          </p>
          {error && (
            <div className="account-message error">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
          <div className="auth-tabs">
            <button
              type="button"
              className={isLogin ? "active" : ""}
              onClick={() => {
                setIsLogin(true);
                setError("");
              }}
            >
              ورود
            </button>
            <button
              type="button"
              className={!isLogin ? "active" : ""}
              onClick={() => {
                setIsLogin(false);
                setError("");
              }}
            >
              ثبت‌نام
            </button>
          </div>
          {!isLogin && (
            <label>
              نام و نام خانوادگی
              <input
                placeholder="نام کامل شما"
                value={formData.fullName}
                onChange={(e) => handleInputChange("fullName", e.target.value)}
              />
            </label>
          )}
          <label>
            شماره موبایل
            <input
              dir="ltr"
              type="tel"
              placeholder="۰۹۱۲۰۰۰۰۰۰۰"
              value={formData.mobile}
              onChange={(e) => handleInputChange("mobile", e.target.value)}
            />
          </label>
          <label>
            رمز عبور
            <input
              type="password"
              placeholder="حداقل ۸ کاراکتر"
              value={formData.password}
              onChange={(e) => handleInputChange("password", e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
            />
          </label>
          <button type="button" className="forgot">
            رمز عبور را فراموش کرده‌اید؟
          </button>
          <button type="button" className="add-cart" onClick={handleSubmit} disabled={loading}>
            {loading
              ? "در حال پردازش..."
              : isLogin
              ? "ورود به حساب کاربری"
              : "ایجاد حساب کاربری"}
          </button>
        </div>
      </main>
    );
  }

  // ---------- Derived data ----------
  const fullName = `${user.first_name || ""} ${user.last_name || ""}`.trim();
  const successfulOrders = orders.filter((o) => o.payment_status === "successful");
  const totalSpent = successfulOrders.reduce((sum, o) => sum + (o.total_amount || 0), 0);
  const activeOrders = orders.filter((o) => !["delivered", "cancelled"].includes(o.status));
  const defaultAddress = addresses.find((a) => a.is_default) || addresses[0] || null;
  const recentOrders = orders.slice(0, 3);

  const needle = orderQuery.trim().toLowerCase();
  const visibleOrders = orders.filter((o) => {
    if (orderStatusFilter && o.status !== orderStatusFilter) return false;
    if (!needle) return true;
    const haystack = [
      o.order_number,
      o.status_label,
      ORDER_STATUS_LABELS[o.status],
      ...(o.items || []).map((it) => it.product_name_snapshot || it.product_name || ""),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(needle);
  });
  const historyOrders = orders.filter(
    (o) => o.payment_status === "successful" || o.status === "delivered"
  );

  const tabs: { key: AccountTab; label: string; icon: React.ElementType }[] = [
    { key: "overview", label: "پیشخوان", icon: Package },
    { key: "orders", label: "سفارش‌های من", icon: Truck },
    {
      key: "notifications",
      label: notificationsUnread > 0 ? `اعلان‌ها (${toFaDigits(notificationsUnread)})` : "اعلان‌ها",
      icon: Bell,
    },
    { key: "history", label: "سابقه خرید", icon: History },
    { key: "addresses", label: "آدرس‌ها", icon: MapPin },
    { key: "profile", label: "مشخصات فردی", icon: User },
    { key: "wishlist", label: `علاقه‌مندی‌ها (${toFaDigits(wishlist.length)})`, icon: Heart },
    { key: "security", label: "امنیت حساب", icon: ShieldCheck },
  ];

  return (
    <main className="account-dashboard">
      <div className="account-dashboard-head">
        <div>
          <p className="account-eyebrow">حساب کاربری KATONI PURE</p>
          <h1>{fullName || user.mobile}</h1>
          <span className="account-mobile" dir="ltr">{user.mobile}</span>
        </div>
        <div className="account-head-actions">
          {adminUser && (
            <a href="/admin/dashboard" className="btn-gold" style={{ textDecoration: "none" }}>
              پنل مدیریت
            </a>
          )}
          <button type="button" className="btn-outline" onClick={() => go("order-track")}>
            پیگیری سفارش مهمان
          </button>
          <button type="button" className="btn-ghost" onClick={handleLogout}>
            <LogOut size={15} />
            خروج
          </button>
        </div>
      </div>

      <div className="account-dashboard-layout">
        <aside className="account-sidebar">
          <nav className="account-nav" aria-label="منوی حساب کاربری">
            {tabs.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`account-nav-item ${tab === item.key ? "active" : ""}`}
                onClick={() => {
                  setTab(item.key);
                  if (item.key !== "orders") setSelectedOrder(null);
                }}
              >
                <item.icon size={17} />
                <span>{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <section className="account-content">
          {dataLoading && !orders.length && !addresses.length ? (
            <div className="account-loading">
              <span className="spinner" />
              در حال بارگذاری حساب کاربری...
            </div>
          ) : (
            <>
              {dataError && (
                <div className="account-message error">
                  <AlertCircle size={16} />
                  <span>{dataError}</span>
                  <button type="button" className="btn-tiny" onClick={loadAccount}>تلاش مجدد</button>
                </div>
              )}

              {/* ===== OVERVIEW ===== */}
              {tab === "overview" && (
                <div className="account-panel">
                  <div className="account-hero">
                    <div>
                      <p>خوش آمدید</p>
                      <h2>{fullName || "مشتری KATONI PURE"}</h2>
                      <span>
                        خلاصه فعالیت‌ها، سفارش‌های اخیر و اطلاعات حساب شما در یک نگاه.
                      </span>
                    </div>
                    <div className="account-hero-actions">
                      <button type="button" className="btn-gold" onClick={() => setTab("orders")}>
                        مشاهده سفارش‌ها
                      </button>
                      <button type="button" className="btn-outline" onClick={() => setTab("profile")}>
                        ویرایش مشخصات
                      </button>
                    </div>
                  </div>

                  <div className="account-stats">
                    <div className="account-stat">
                      <span className="stat-icon"><Package size={18} /></span>
                      <small>کل سفارش‌ها</small>
                      <b>{toFaDigits(orders.length)}</b>
                    </div>
                    <div className="account-stat">
                      <span className="stat-icon"><Clock size={18} /></span>
                      <small>سفارش‌های در جریان</small>
                      <b>{toFaDigits(activeOrders.length)}</b>
                    </div>
                    <div className="account-stat">
                      <span className="stat-icon"><Wallet size={18} /></span>
                      <small>مجموع خرید موفق</small>
                      <b>{formatPrice(totalSpent)}</b>
                    </div>
                    <div className="account-stat">
                      <span className="stat-icon"><MapPin size={18} /></span>
                      <small>آدرس‌های ذخیره‌شده</small>
                      <b>{toFaDigits(addresses.length)}</b>
                    </div>
                  </div>

                  <div className="account-grid-two">
                    <div className="account-card">
                      <div className="account-card-head">
                        <h3>سفارش‌های اخیر</h3>
                        <button type="button" className="btn-link" onClick={() => setTab("orders")}>
                          همه سفارش‌ها
                          <ArrowLeft size={14} />
                        </button>
                      </div>
                      {recentOrders.length === 0 ? (
                        <div className="empty-state compact">
                          <ShoppingBagIcon />
                          <p>هنوز سفارشی ثبت نکرده‌اید.</p>
                          <button type="button" className="btn-gold" onClick={() => go("shop")}>
                            شروع خرید
                          </button>
                        </div>
                      ) : (
                        <div className="overview-orders">
                          {recentOrders.map((o) => (
                            <button
                              type="button"
                              key={o.id}
                              className="overview-order-row"
                              onClick={() => {
                                setTab("orders");
                                openOrder(o.order_number);
                              }}
                            >
                              <span dir="ltr">{o.order_number}</span>
                              <small>{formatDateTime(o.created_at)}</small>
                              <b>{formatPrice(o.total_amount)}</b>
                              <span className={statusTone(o.status)}>
                                {ORDER_STATUS_LABELS[o.status] || o.status}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="account-card">
                      <div className="account-card-head">
                        <h3>آدرس پیش‌فرض</h3>
                        <button type="button" className="btn-link" onClick={() => setTab("addresses")}>
                          مدیریت آدرس‌ها
                        </button>
                      </div>
                      {defaultAddress ? (
                        <div className="default-address">
                          <b>{defaultAddress.title || "آدرس اصلی"}</b>
                          <p>{[defaultAddress.province, defaultAddress.city, defaultAddress.address].filter(Boolean).join("، ")}</p>
                          <small>کد پستی: <span dir="ltr">{defaultAddress.postal_code}</span></small>
                        </div>
                      ) : (
                        <div className="empty-state compact">
                          <MapPin size={26} />
                          <p>هنوز آدرسی ذخیره نکرده‌اید.</p>
                          <button type="button" className="btn-outline" onClick={() => { setTab("addresses"); openNewAddress(); }}>
                            افزودن آدرس
                          </button>
                        </div>
                      )}

                      <div className="account-info-list">
                        <div><span>وضعیت حساب</span><b className={user.is_active === false ? "text-danger" : "text-success"}>{user.is_active === false ? "غیرفعال" : "فعال"}</b></div>
                        <div><span>تاریخ عضویت</span><b>{formatDateTime(user.date_joined)}</b></div>
                        <div><span>آخرین ورود</span><b>{formatDateTime(user.last_login)}</b></div>
                      </div>
                    </div>
                  </div>

                  <div className="account-card">
                    <div className="account-card-head">
                      <h3>سابقه خرید</h3>
                      <button type="button" className="btn-link" onClick={() => setTab("history")}>
                        مشاهده کامل
                      </button>
                    </div>
                    {historyOrders.length === 0 ? (
                      <p className="muted-line">پس از تکمیل اولین خرید، جزئیات اقلام خریداری‌شده اینجا نمایش داده می‌شود.</p>
                    ) : (
                      <div className="order-card-meta">
                        <span>تعداد خرید موفق: <b>{toFaDigits(historyOrders.length)}</b></span>
                        <span>مجموع مبالغ: <b>{formatPrice(totalSpent)}</b></span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ===== ORDERS ===== */}
              {tab === "orders" && (
                <div className="account-panel">
                  {selectedOrder ? (
                    orderLoading ? (
                      <div className="account-loading"><span className="spinner" /> در حال دریافت جزئیات...</div>
                    ) : (
                      <div className="account-card">
                        <OrderDetailView
                          order={selectedOrder}
                          onBack={() => { setSelectedOrder(null); setOrderActionError(""); }}
                          onCancel={handleCancelOrder}
                          cancelling={orderActionLoading}
                          actionError={orderActionError}
                          onOrderRefresh={async () => {
                            await refreshOrders();
                            try {
                              const fresh = await fetchOrderDetail(selectedOrder.order_number);
                              setSelectedOrder(fresh);
                            } catch {
                              // وضعیت پرداخت در پنل مستقل به‌روزرسانی شده است.
                            }
                          }}
                        />
                      </div>
                    )
                  ) : (
                    <>
                      <div className="account-card-head">
                        <h2 className="panel-title">سفارش‌های من</h2>
                        <button type="button" className="btn-outline" onClick={refreshOrders} disabled={ordersRefreshing}>
                          <RefreshCw size={14} />
                          {ordersRefreshing ? "در حال به‌روزرسانی..." : "به‌روزرسانی"}
                        </button>
                      </div>
                      <div className="orders-filters">
                        <label>
                          جست‌وجو
                          <input
                            placeholder="شماره سفارش یا نام محصول"
                            value={orderQuery}
                            onChange={(e) => setOrderQuery(e.target.value)}
                          />
                        </label>
                        <label>
                          وضعیت سفارش
                          <select value={orderStatusFilter} onChange={(e) => setOrderStatusFilter(e.target.value)}>
                            <option value="">همه وضعیت‌ها</option>
                            {ORDER_STATUS_OPTIONS.map(([value, label]) => (
                              <option key={value} value={value}>{label}</option>
                            ))}
                          </select>
                        </label>
                      </div>
                      {orderActionError && (
                        <div className="account-message error">
                          <AlertCircle size={16} />
                          <span>{orderActionError}</span>
                        </div>
                      )}
                      {orderLoading && (
                        <div className="account-loading"><span className="spinner" /> در حال دریافت جزئیات...</div>
                      )}
                      {visibleOrders.length === 0 ? (
                        <div className="account-card">
                          <div className="empty-state">
                            <Package size={34} />
                            <h3>{orders.length === 0 ? "هنوز سفارشی ندارید" : "سفارشی با این فیلترها یافت نشد"}</h3>
                            <p>{orders.length === 0 ? "با انتخاب محصولات KATONI PURE، اولین سفارش خود را ثبت کنید." : "فیلترها را تغییر دهید یا جست‌وجو را پاک کنید."}</p>
                            {orders.length === 0 && (
                              <button type="button" className="btn-gold" onClick={() => go("shop")}>رفتن به فروشگاه</button>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="order-list">
                          {visibleOrders.map((o) => {
                            const qty = (o.items || []).reduce((sum, item) => sum + item.quantity, 0) || o.items_count || 0;
                            return (
                              <article key={o.id} className="order-card">
                                <div className="order-card-top">
                                  <div>
                                    <span className="order-number" dir="ltr">{o.order_number}</span>
                                    <small>{formatDateTime(o.created_at)}</small>
                                  </div>
                                  <div className="order-card-badges">
                                    <span className={statusTone(o.status)}>
                                      {o.status_label || ORDER_STATUS_LABELS[o.status] || o.status}
                                    </span>
                                    <span className={paymentTone(o.payment_status)}>
                                      {o.payment_status_label || PAYMENT_STATUS_LABELS[o.payment_status] || o.payment_status}
                                    </span>
                                  </div>
                                </div>
                                <div className="order-card-meta">
                                  <span>مبلغ نهایی: <b>{formatPrice(o.total_amount)}</b></span>
                                  <span>تعداد اقلام: <b>{toFaDigits(qty)}</b></span>
                                  <span>روش ارسال: <b>{o.shipment?.carrier_label || "در انتظار تعیین"}</b></span>
                                  {o.shipment?.tracking_code && (
                                    <span>کد رهگیری: <b dir="ltr">{o.shipment.tracking_code}</b></span>
                                  )}
                                </div>
                                <div className="order-card-actions">
                                  <button type="button" className="btn-outline" onClick={() => openOrder(o.order_number)}>
                                    مشاهده جزئیات و پیگیری
                                    <ArrowLeft size={14} />
                                  </button>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* ===== PURCHASE HISTORY ===== */}
              {tab === "history" && (
                <div className="account-panel">
                  <div className="account-card-head">
                    <h2 className="panel-title">سابقه خرید</h2>
                    <span className="muted-badge">{toFaDigits(historyOrders.length)} خرید موفق</span>
                  </div>
                  {historyOrders.length === 0 ? (
                    <div className="account-card">
                      <div className="empty-state">
                        <History size={34} />
                        <h3>سابقه خریدی ثبت نشده است</h3>
                        <p>سفارش‌های پرداخت‌شده و تحویل‌شده با جزئیات کامل اقلام در این بخش نمایش داده می‌شوند.</p>
                        <button type="button" className="btn-gold" onClick={() => go("shop")}>رفتن به فروشگاه</button>
                      </div>
                    </div>
                  ) : (
                    <div className="order-list">
                      {historyOrders.map((o) => (
                        <article key={o.id} className="account-card history-card">
                          <div className="order-card-top">
                            <div>
                              <span className="order-number" dir="ltr">{o.order_number}</span>
                              <small>تاریخ ثبت: {formatDateTime(o.created_at)}</small>
                            </div>
                            <div className="order-card-badges">
                              <span className={statusTone(o.status)}>
                                {o.status_label || ORDER_STATUS_LABELS[o.status] || o.status}
                              </span>
                              <span className={paymentTone(o.payment_status)}>
                                {o.payment_status_label || PAYMENT_STATUS_LABELS[o.payment_status] || o.payment_status}
                              </span>
                            </div>
                          </div>
                          <OrderItemsTable items={o.items} />
                          <div className="history-footer">
                            <div>
                              <small>نشانی تحویل</small>
                              <p>{[o.guest_province, o.guest_city, o.guest_address].filter(Boolean).join("، ") || "—"}</p>
                            </div>
                            <div className="history-total">
                              <small>مبلغ نهایی پرداخت‌شده</small>
                              <b>{formatPrice(o.total_amount)}</b>
                            </div>
                            <button type="button" className="btn-outline" onClick={() => { setTab("orders"); openOrder(o.order_number); }}>
                              جزئیات سفارش
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ===== NOTIFICATIONS ===== */}
              {tab === "notifications" && (
                <div className="account-panel">
                  <div className="account-card-head">
                    <h2 className="panel-title">اعلان‌ها</h2>
                    <div className="notification-head-actions">
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => loadNotifications()}
                        disabled={notificationsLoading}
                      >
                        <RefreshCw size={14} />
                        {notificationsLoading ? "در حال به‌روزرسانی..." : "به‌روزرسانی"}
                      </button>
                      {notificationsUnread > 0 && (
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={markAllNotificationsAsRead}
                        >
                          <CheckCircle2 size={14} />
                          خواندن همه
                        </button>
                      )}
                    </div>
                  </div>
                  {notificationsError && (
                    <div className="account-message error">
                      <AlertCircle size={16} />
                      <span>{notificationsError}</span>
                    </div>
                  )}
                  {notificationsLoading && notifications.length === 0 ? (
                    <div className="account-card account-loading">
                      <span className="spinner" /> در حال دریافت اعلان‌ها...
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="account-card">
                      <div className="empty-state">
                        <Bell size={34} />
                        <h3>اعلانی وجود ندارد</h3>
                        <p>
                          اطلاع‌رسانی‌های مربوط به ثبت رسید، تایید یا رد پرداخت کارت‌به‌کارت در این
                          بخش نمایش داده می‌شود.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="notification-list">
                      {notifications.map((item) => {
                        const metaOrderNumber =
                          typeof item.metadata?.order_number === "string"
                            ? item.metadata.order_number
                            : null;
                        const orderNumber = item.order_number || metaOrderNumber;
                        const reason =
                          typeof item.metadata?.reason === "string"
                            ? item.metadata.reason
                            : "";
                        return (
                          <article
                            key={item.id}
                            className={`account-card notification-card ${item.is_read ? "" : "unread"}`}
                          >
                            <div className="notification-card-head">
                              <div className="notification-card-title">
                                {!item.is_read && <span className="notification-dot" />}
                                <b>{item.title}</b>
                                <span className="status-pill status-neutral">{item.kind_label}</span>
                              </div>
                              <small>{formatDateTime(item.created_at)}</small>
                            </div>
                            <p>{item.message}</p>
                            {reason && (
                              <div className="account-message error compact">
                                <AlertCircle size={14} />
                                <span>دلیل رد رسید: {reason}</span>
                              </div>
                            )}
                            <div className="notification-card-actions">
                              {orderNumber && (
                                <button
                                  type="button"
                                  className="btn-tiny"
                                  onClick={() => {
                                    setTab("orders");
                                    openOrder(orderNumber);
                                  }}
                                >
                                  مشاهده سفارش و وضعیت پرداخت
                                </button>
                              )}
                              {!item.is_read && (
                                <button
                                  type="button"
                                  className="btn-tiny"
                                  onClick={() => markOneNotificationRead(item.id)}
                                >
                                  <CheckCircle2 size={13} />
                                  علامت‌گذاری به‌عنوان خوانده‌شده
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ===== ADDRESSES ===== */}
              {tab === "addresses" && (
                <div className="account-panel">
                  <div className="account-card-head">
                    <h2 className="panel-title">آدرس‌های من</h2>
                    {!addressForm && (
                      <button type="button" className="btn-gold" onClick={openNewAddress}>
                        <Plus size={15} />
                        افزودن آدرس جدید
                      </button>
                    )}
                  </div>
                  {addressError && (
                    <div className="account-message error">
                      <AlertCircle size={16} />
                      <span>{addressError}</span>
                    </div>
                  )}
                  {addressSuccess && (
                    <div className="account-message success">
                      <CheckCircle2 size={16} />
                      <span>{addressSuccess}</span>
                    </div>
                  )}

                  {addressForm && (
                    <div className="account-card address-form-card">
                      <h3>{editingAddressId != null ? "ویرایش آدرس" : "آدرس جدید"}</h3>
                      <div className="account-form-grid">
                        <label>
                          عنوان آدرس
                          <input
                            placeholder="مثلاً خانه یا محل کار"
                            value={addressForm.title}
                            onChange={(e) => setAddressForm({ ...addressForm, title: e.target.value })}
                          />
                        </label>
                        <label>
                          نام گیرنده
                          <input
                            value={addressForm.recipient_name}
                            onChange={(e) => setAddressForm({ ...addressForm, recipient_name: e.target.value })}
                          />
                        </label>
                        <label>
                          موبایل گیرنده
                          <input
                            dir="ltr"
                            inputMode="tel"
                            placeholder="09120000000"
                            value={addressForm.recipient_mobile}
                            onChange={(e) => setAddressForm({ ...addressForm, recipient_mobile: e.target.value })}
                          />
                        </label>
                        <label>
                          کد پستی
                          <input
                            dir="ltr"
                            inputMode="numeric"
                            placeholder="1234567890"
                            value={addressForm.postal_code}
                            onChange={(e) => setAddressForm({ ...addressForm, postal_code: e.target.value })}
                          />
                        </label>
                        <label>
                          استان
                          <input
                            placeholder="تهران"
                            value={addressForm.province}
                            onChange={(e) => setAddressForm({ ...addressForm, province: e.target.value })}
                          />
                        </label>
                        <label>
                          شهر
                          <input
                            placeholder="تهران"
                            value={addressForm.city}
                            onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                          />
                        </label>
                        <label className="wide">
                          نشانی کامل
                          <textarea
                            rows={3}
                            placeholder="خیابان، کوچه، پلاک و واحد"
                            value={addressForm.address}
                            onChange={(e) => setAddressForm({ ...addressForm, address: e.target.value })}
                          />
                        </label>
                        <label className="checkbox-row wide">
                          <input
                            type="checkbox"
                            checked={addressForm.is_default}
                            onChange={(e) => setAddressForm({ ...addressForm, is_default: e.target.checked })}
                          />
                          <span>این آدرس پیش‌فرض من باشد</span>
                        </label>
                      </div>
                      <div className="form-actions">
                        <button type="button" className="btn-gold" onClick={saveAddress} disabled={addressSaving}>
                          {addressSaving ? "در حال ذخیره..." : "ذخیره آدرس"}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => { setAddressForm(null); setEditingAddressId(null); setAddressError(""); }}
                        >
                          انصراف
                        </button>
                      </div>
                    </div>
                  )}

                  {addresses.length === 0 ? (
                    <div className="account-card">
                      <div className="empty-state">
                        <MapPin size={34} />
                        <h3>هنوز آدرسی ثبت نکرده‌اید</h3>
                        <p>آدرس‌های خود را ذخیره کنید تا در خریدهای بعدی سریع‌تر سفارش ثبت کنید.</p>
                        {!addressForm && (
                          <button type="button" className="btn-gold" onClick={openNewAddress}>افزودن آدرس جدید</button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="address-grid">
                      {addresses.map((a) => (
                        <article key={a.id} className={`address-card ${a.is_default ? "is-default" : ""}`}>
                          <div className="address-card-head">
                            <b>{a.title || "آدرس"}</b>
                            {a.is_default && <span className="default-badge">پیش‌فرض</span>}
                          </div>
                          <p className="address-recipient">
                            {a.recipient_name || "—"}
                            {a.recipient_mobile ? <span dir="ltr"> • {a.recipient_mobile}</span> : null}
                          </p>
                          <p>{[a.province, a.city].filter(Boolean).join("، ")}</p>
                          <p className="address-lines">{a.address}</p>
                          <small>کد پستی: <span dir="ltr">{a.postal_code}</span></small>
                          <div className="address-actions">
                            {!a.is_default && (
                              <button
                                type="button"
                                className="btn-tiny"
                                onClick={() => makeDefaultAddress(a.id)}
                                disabled={addressActionId === a.id}
                              >
                                {addressActionId === a.id ? "..." : "انتخاب به‌عنوان پیش‌فرض"}
                              </button>
                            )}
                            <button type="button" className="btn-tiny" onClick={() => openEditAddress(a)}>
                              <Pencil size={13} />
                              ویرایش
                            </button>
                            <button
                              type="button"
                              className="btn-tiny danger"
                              onClick={() => removeAddress(a.id)}
                              disabled={addressActionId === a.id}
                            >
                              <Trash2 size={13} />
                              حذف
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ===== PROFILE ===== */}
              {tab === "profile" && (
                <div className="account-panel">
                  <div className="account-card-head">
                    <h2 className="panel-title">مشخصات فردی</h2>
                  </div>
                  <div className="account-card">
                    {profileError && (
                      <div className="account-message error">
                        <AlertCircle size={16} />
                        <span>{profileError}</span>
                      </div>
                    )}
                    {profileSuccess && (
                      <div className="account-message success">
                        <CheckCircle2 size={16} />
                        <span>{profileSuccess}</span>
                      </div>
                    )}
                    <div className="account-form-grid">
                      <label>
                        نام
                        <input
                          value={profileForm.first_name}
                          onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                        />
                      </label>
                      <label>
                        نام خانوادگی
                        <input
                          value={profileForm.last_name}
                          onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                        />
                      </label>
                      <label>
                        شماره موبایل
                        <input dir="ltr" value={user.mobile} disabled />
                        <small className="field-hint">شماره موبایل به‌عنوان شناسه حساب قابل تغییر نیست.</small>
                      </label>
                      <label>
                        ایمیل
                        <input
                          dir="ltr"
                          type="email"
                          placeholder="name@example.com"
                          value={profileForm.email}
                          onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                        />
                      </label>
                    </div>
                    <div className="form-actions">
                      <button type="button" className="btn-gold" onClick={saveProfile} disabled={profileSaving}>
                        {profileSaving ? "در حال ذخیره..." : "ذخیره تغییرات"}
                      </button>
                    </div>
                  </div>
                  <div className="account-card account-meta-cards">
                    <div><small>تاریخ عضویت</small><b>{formatDateTime(user.date_joined)}</b></div>
                    <div><small>وضعیت حساب</small><b>{user.is_active === false ? "غیرفعال" : "فعال"}</b></div>
                    <div><small>آخرین ورود</small><b>{formatDateTime(user.last_login)}</b></div>
                  </div>
                </div>
              )}

              {/* ===== WISHLIST ===== */}
              {tab === "wishlist" && (
                <div className="account-panel">
                  <div className="account-card-head">
                    <h2 className="panel-title">علاقه‌مندی‌ها</h2>
                    {wishlist.length > 0 && (
                      <button type="button" className="btn-link" onClick={() => go("wishlist")}>
                        صفحه علاقه‌مندی‌ها
                      </button>
                    )}
                  </div>
                  {wishlist.length === 0 ? (
                    <div className="account-card">
                      <div className="empty-state">
                        <Heart size={34} />
                        <h3>لیست علاقه‌مندی‌های شما خالی است</h3>
                        <p>محصولات مورد علاقه‌تان را با قلب ذخیره کنید تا اینجا قابل مشاهده باشند.</p>
                        <button type="button" className="btn-gold" onClick={() => go("shop")}>مشاهده محصولات</button>
                      </div>
                    </div>
                  ) : (
                    <div className="wishlist-account-grid">
                      {wishlist.map((p) => (
                        <article key={p.id} className="wishlist-item account-card">
                          <button type="button" className="wishlist-thumb" onClick={() => openProduct(p)}>
                            <ProductImage
                              src={p.image}
                              alt={p.name}
                              width={92}
                              height={92}
                              sizes="64px"
                              loading="lazy"
                              decoding="async"
                            />
                          </button>
                          <div className="wishlist-info">
                            <b>{p.name}</b>
                            <small>{p.brand_name || p.category_name || ""}</small>
                            <span>{formatPrice(p.price)}</span>
                            <div className="wishlist-actions">
                              <button type="button" className="btn-gold" onClick={() => addToCart(p)}>افزودن به سبد</button>
                              <button type="button" className="btn-ghost" onClick={() => removeFromWish(p.id)}>
                                <Trash2 size={14} />
                                حذف
                              </button>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ===== SECURITY ===== */}
              {tab === "security" && (
                <div className="account-panel">
                  <div className="account-card-head">
                    <h2 className="panel-title">امنیت حساب</h2>
                  </div>
                  <div className="account-grid-two">
                    <div className="account-card">
                      <h3 className="card-subtitle">
                        <Lock size={16} />
                        تغییر رمز عبور
                      </h3>
                      {passwordError && (
                        <div className="account-message error">
                          <AlertCircle size={16} />
                          <span>{passwordError}</span>
                        </div>
                      )}
                      {passwordSuccess && (
                        <div className="account-message success">
                          <CheckCircle2 size={16} />
                          <span>{passwordSuccess}</span>
                        </div>
                      )}
                      <div className="account-form-grid single">
                        <label>
                          رمز عبور فعلی
                          <input
                            type={showPasswords ? "text" : "password"}
                            autoComplete="current-password"
                            value={passwordForm.old_password}
                            onChange={(e) => setPasswordForm({ ...passwordForm, old_password: e.target.value })}
                          />
                        </label>
                        <label>
                          رمز عبور جدید
                          <input
                            type={showPasswords ? "text" : "password"}
                            autoComplete="new-password"
                            placeholder="حداقل ۸ کاراکتر"
                            value={passwordForm.new_password}
                            onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                          />
                        </label>
                        <label>
                          تکرار رمز عبور جدید
                          <input
                            type={showPasswords ? "text" : "password"}
                            autoComplete="new-password"
                            value={passwordForm.confirm_password}
                            onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                          />
                        </label>
                      </div>
                      <div className="form-actions">
                        <button type="button" className="btn-gold" onClick={submitPassword} disabled={passwordSaving}>
                          {passwordSaving ? "در حال تغییر..." : "تغییر رمز عبور"}
                        </button>
                        <button type="button" className="btn-ghost" onClick={() => setShowPasswords((v) => !v)}>
                          {showPasswords ? <EyeOff size={15} /> : <Eye size={15} />}
                          {showPasswords ? "پنهان کردن رمزها" : "نمایش رمزها"}
                        </button>
                      </div>
                    </div>
                    <div className="account-card">
                      <h3 className="card-subtitle">
                        <ShieldCheck size={16} />
                        وضعیت حساب
                      </h3>
                      <dl className="detail-list">
                        <div><dt>شماره موبایل</dt><dd dir="ltr">{user.mobile}</dd></div>
                        <div><dt>وضعیت</dt><dd>{user.is_active === false ? "غیرفعال" : "فعال"}</dd></div>
                        <div><dt>تاریخ عضویت</dt><dd>{formatDateTime(user.date_joined)}</dd></div>
                        <div><dt>آخرین ورود</dt><dd>{formatDateTime(user.last_login)}</dd></div>
                        <div><dt>تعداد آدرس‌ها</dt><dd>{toFaDigits(addresses.length)}</dd></div>
                      </dl>
                      <div className="form-actions">
                        <button type="button" className="btn-danger" onClick={handleLogout}>
                          <LogOut size={15} />
                          خروج از حساب کاربری
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}

function ShoppingBagIcon() {
  return <Package size={30} />;
}

/* ==================== FOOTER ==================== */
const ENAMAD_SEAL_ID = "9414887";
const ENAMAD_SEAL_CODE = "Y5PlOakqCHZys1IOz8kxT4M6tuUhOBYZ";
const ENAMAD_VERIFY_URL = `https://trustseal.enamad.ir/?id=${ENAMAD_SEAL_ID}&Code=${ENAMAD_SEAL_CODE}`;
const ENAMAD_LOGO_URL = `https://trustseal.enamad.ir/logo.aspx?id=${ENAMAD_SEAL_ID}&Code=${ENAMAD_SEAL_CODE}`;

/* ==================== GUIDES ==================== */
function GuidesIndex() {
  return (
    <main className="inner-page guides-page">
      <div className="page-heading compact info-heading">
        <p>
          <Link href="/">خانه</Link>
          <span aria-hidden="true"> / </span>
          راهنمای خرید کفش ورزشی
        </p>
        <h1>راهنمای خرید و نگهداری کفش ورزشی</h1>
        <span>راهنماهای کاربردی برای انتخاب کفش بسکتبال، تمرین، سایز مناسب و نگهداری از کفش ورزشی</span>
      </div>
      <div className="guides-grid">
        {GUIDE_TOPICS.map((guide) => (
          <article className="guide-card" key={guide.href}>
            <p>{guide.eyebrow}</p>
            <h2>
              <Link href={guide.href} prefetch={false}>
                {guide.title}
              </Link>
            </h2>
            <span>{guide.description}</span>
            <Link href={guide.href} className="guide-card-link" prefetch={false}>
              مطالعه راهنما <Icon name="left" size={15} />
            </Link>
          </article>
        ))}
      </div>
    </main>
  );
}

function GuideDetail({ slug }: { slug: string }) {
  const guide = getGuide(slug);
  if (!guide) {
    return (
      <main className="inner-page guides-page">
        <div className="empty-cart">
          <h1>راهنما پیدا نشد</h1>
          <p>این راهنما در دسترس نیست.</p>
          <Link href="/guides" className="primary-btn">
            مشاهده همه راهنماها
          </Link>
        </div>
      </main>
    );
  }
  return (
    <main className="inner-page guides-page">
      <div className="page-heading compact info-heading">
        <p>
          <Link href="/">خانه</Link>
          <span aria-hidden="true"> / </span>
          <Link href="/guides">راهنماها</Link>
          <span aria-hidden="true"> / </span>
          {guide.title}
        </p>
        <p className="home-eyebrow">{guide.eyebrow}</p>
        <h1>{guide.h1}</h1>
        <span>{guide.metaDescription}</span>
      </div>
      <div className="legal-content">
        <section className="legal-section">
          <p>{guide.intro}</p>
        </section>
        {guide.sections.map((section, index) => (
          <section className="legal-section" key={`${section.title}-${index}`}>
            <h2>{section.title}</h2>
            {section.paragraphs?.map((paragraph, pIndex) => (
              <p key={pIndex}>{paragraph}</p>
            ))}
            {section.items && section.items.length > 0 && (
              <ul>
                {section.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <Check size={15} aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
      <section className="info-card">
        <h2>راهنماهای مرتبط</h2>
        <div className="category-seo-guides">
          {guide.related.map((item) => (
            <Link key={item.href} href={item.href} prefetch={false}>
              {item.label}
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

function Footer({ settings }: { go?: (p: Page) => void; settings: PublicStoreSettings | null }) {
  const phone = settings?.phone || "";
  const email = settings?.email || "";
  const address = settings?.address || "";
  const hasContact = Boolean(phone || email || address);
  const socialHref = (
    kind: "instagram" | "telegram" | "whatsapp",
    value?: string
  ) => {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    const handle = raw.replace(/^@/, "");
    if (kind === "telegram") {
      return /^[A-Za-z0-9_]{4,}$/.test(handle) ? `https://t.me/${handle}` : `https://${raw}`;
    }
    if (kind === "instagram") {
      return /^[A-Za-z0-9._]{2,}$/.test(handle)
        ? `https://instagram.com/${handle}`
        : `https://${raw}`;
    }
    const digits = raw.replace(/[^\d+]/g, "");
    if (/^(\+98|0098|98|0)9\d{9}$/.test(digits)) {
      let normalized = digits
        .replace(/^0098/, "")
        .replace(/^\+98/, "")
        .replace(/^98/, "")
        .replace(/^0/, "");
      if (normalized.length === 10) normalized = `98${normalized}`;
      return `https://wa.me/${normalized}`;
    }
    return `https://${raw}`;
  };
  const socials = [
    { key: "instagram", label: "اینستاگرام", href: socialHref("instagram", settings?.instagram) },
    { key: "telegram", label: "تلگرام", href: socialHref("telegram", settings?.telegram) },
    { key: "whatsapp", label: "واتساپ", href: socialHref("whatsapp", settings?.whatsapp) },
  ].filter((item) => item.href);
  return (
    <footer>
      <div className={`footer-main${hasContact ? "" : " footer-main-compact"}`}>
        <div className="footer-brand">
          <div className="logo light">
            <BrandLockup />
          </div>
          <p>
            <Link href="/" className="footer-brand-link" prefetch={false}>
              کتونی پیور
            </Link>{" "}
            (KATONI PURE)، مقصد تخصصی کفش‌های ورزشی و بسکتبال؛ برای کسانی که برای رقابت ساخته شده‌اند.
          </p>
          {socials.length > 0 && (
            <div className="socials">
              {socials.map((item) => (
                <a
                  key={item.key}
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {item.label}
                </a>
              ))}
            </div>
          )}
          <div className="enamad-trust">
            <span className="enamad-trust-label">نماد اعتماد الکترونیکی</span>
            <a
              className="enamad-seal"
              href={ENAMAD_VERIFY_URL}
              target="_blank"
              referrerPolicy="origin"
              aria-label="مشاهده و اعتبارسنجی نماد اعتماد الکترونیکی اینماد"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- official eNamad seal must load from its exact external URL */}
              <img
                {...({ code: ENAMAD_SEAL_CODE } as Record<string, string>)}
                src={ENAMAD_LOGO_URL}
                alt=""
                referrerPolicy="origin"
                style={{ cursor: "pointer" }}
              />
            </a>
          </div>
        </div>
        <div>
          <h3>خرید</h3>
          <Link href="/shop?search=%D8%A8%D8%B3%DA%A9%D8%AA%D8%A8%D8%A7%D9%84" prefetch={false}>کفش بسکتبال</Link>
          <Link href="/shop?search=%D8%B1%D8%A7%D9%86%DB%8C%D9%86%DA%AF" prefetch={false}>کفش رانینگ</Link>
          <Link href="/shop?search=%D9%88%D8%B1%D8%B2%D8%B4%DB%8C" prefetch={false}>کفش ورزشی</Link>
          <Link href="/shop?section=newest" prefetch={false}>جدیدترین‌ها</Link>
          <Link href="/shop?section=bestsellers" prefetch={false}>پرفروش‌ها</Link>
          <Link href="/shop?discount=true" prefetch={false}>تخفیف‌دارها</Link>
          <Link href="/categories" prefetch={false}>دسته‌بندی‌ها</Link>
        </div>
        <div>
          <h3>حساب و سفارش‌ها</h3>
          <Link href="/account" prefetch={false}>حساب کاربری</Link>
          <Link href="/wishlist" prefetch={false}>علاقه‌مندی‌ها</Link>
          <Link href="/cart" prefetch={false}>سبد خرید</Link>
          <Link href="/order-track" prefetch={false}>پیگیری سفارش</Link>
        </div>
        <div>
          <h3>اطلاعات و پشتیبانی</h3>
          <Link href="/about">درباره ما</Link>
          <Link href="/contact">تماس با ما</Link>
          <Link href="/faq">سوالات متداول</Link>
          <Link href="/terms">قوانین و مقررات</Link>
          <Link href="/privacy">حریم خصوصی</Link>
          <Link href="/shipping">شرایط ارسال سفارش</Link>
          <Link href="/returns">شرایط تعویض و مرجوعی</Link>
          <Link href="/size-guide">راهنمای انتخاب سایز</Link>
          <Link href="/guides">راهنماهای انتخاب کفش</Link>
          <Link href="/guides/basketball-shoe-guide">راهنمای کفش بسکتبال</Link>
        </div>
        {hasContact && (
          <div>
            <h3>ارتباط با ما</h3>
            {address && <p>{address}</p>}
            {phone && (
              <p dir="ltr">
                <a href={`tel:${phone.replace(/\s+/g, "")}`}>{phone}</a>
              </p>
            )}
            {email && (
              <p dir="ltr">
                <a href={`mailto:${email}`}>{email}</a>
              </p>
            )}
          </div>
        )}
      </div>
      <div className="footer-bottom">
        <span>© ۱۴۰۵ KATONI PURE — MOVE BEYOND LIMITS · قدرت در هر قدم.</span>
        <span>تمامی حقوق محفوظ است.</span>
      </div>
    </footer>
  );
}

/* ==================== ROOT APP ==================== */
const PAGE_ROUTES: Record<Page, string> = {
  home: "/",
  shop: "/shop",
  categories: "/categories",
  product: "/shop",
  cart: "/cart",
  checkout: "/checkout",
  account: "/account",
  wishlist: "/wishlist",
  compare: "/compare",
  "order-track": "/order-track",
  "payment-result": "/payment/result",
  about: "/about",
  contact: "/contact",
  terms: "/terms",
  privacy: "/privacy",
  shipping: "/shipping",
  returns: "/returns",
  "size-guide": "/size-guide",
  faq: "/faq",
  guides: "/guides",
  guide: "/guides",
};

const CART_KEY = "katoni_cart_v1";
const WISHLIST_KEY = "katoni_wishlist_v1";
const VISITOR_KEY = "katoni_visitor_key_v1";

function getVisitorKey(): string {
  if (typeof window === "undefined") return "";
  try {
    let key = window.localStorage.getItem(VISITOR_KEY) || "";
    if (!/^[A-Za-z0-9:_\-]{8,100}$/.test(key)) {
      const randomPart =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      key = `v-${randomPart}`;
      window.localStorage.setItem(VISITOR_KEY, key);
    }
    return key;
  } catch {
    return `guest-${Date.now().toString(36)}`;
  }
}
const COMPARE_KEY = "katoni_compare_v1";

function loadStored<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

const MemoHeader = memo(Header);
const MemoFooter = memo(Footer);
const MemoHome = memo(Home);
const MemoShop = memo(Shop);
const MemoProductPage = memo(ProductPage);
const MemoCart = memo(Cart);
const MemoCheckout = memo(Checkout);
const MemoOrderTrack = memo(OrderTrack);
const MemoPaymentResult = memo(PaymentResult);
const MemoWishlist = memo(Wishlist);
const MemoCompare = memo(Compare);
const MemoAccount = memo(Account);
const MemoCategoriesIndex = memo(CategoriesIndex);
const MemoGuidesIndex = memo(GuidesIndex);
const MemoGuideDetail = memo(GuideDetail);
const MemoInfoPage = memo(InfoPage);

function StorefrontInner({
  initialSettings,
  initialCategories,
  initialHome,
  initialShop,
  initialProduct,
  initialCategoriesData,
  guideSlug,
}: StorefrontProps) {
  const router = useRouter();
  const pathname = usePathname() || "/";
  const route = pathname.replace(/\/+$/, "") || "/";

  let page: Page = "home";
  let productSlug = "";
  let categorySlug: string | undefined;
  if (route === "/shop") page = "shop";
  else if (route === "/categories") page = "categories";
  else if (route.startsWith("/categories/")) {
    page = "shop";
    categorySlug = safeDecodeRoutePart(route.split("/")[2] || "");
  } else if (route.startsWith("/products/")) {
    page = "product";
    productSlug = safeDecodeRoutePart(route.split("/")[2] || "");
  } else if (route === "/cart") page = "cart";
  else if (route === "/checkout") page = "checkout";
  else if (route === "/account") page = "account";
  else if (route === "/wishlist") page = "wishlist";
  else if (route === "/compare") page = "compare";
  else if (route === "/order-track") page = "order-track";
  else if (route === "/payment/result") page = "payment-result";
  else if (route === "/about") page = "about";
  else if (route === "/contact") page = "contact";
  else if (route === "/terms") page = "terms";
  else if (route === "/privacy") page = "privacy";
  else if (route === "/shipping") page = "shipping";
  else if (route === "/returns") page = "returns";
  else if (route === "/size-guide") page = "size-guide";
  else if (route === "/faq") page = "faq";
  else if (route === "/guides") page = "guides";
  else if (route.startsWith("/guides/")) {
    page = "guide";
  }

  const [cart, setCart] = useState<Product[]>([]);
  const [wishlist, setWishlist] = useState<Product[]>([]);
  const [compare, setCompare] = useState<Product[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [settings, setSettings] = useState<PublicStoreSettings | null>(initialSettings ?? null);
  const [hydrated, setHydrated] = useState(false);
  const { toast, show } = useToast();
  const cartRef = useRef<Product[]>([]);
  const wishlistRef = useRef<Product[]>([]);
  const compareRef = useRef<Product[]>([]);

  useEffect(() => {
    const storedCart = loadStored<Product[]>(CART_KEY, []);
    const storedWishlist = loadStored<Product[]>(WISHLIST_KEY, []);
    const storedCompare = loadStored<Product[]>(COMPARE_KEY, []);
    cartRef.current = storedCart;
    wishlistRef.current = storedWishlist;
    compareRef.current = storedCompare;
    setCart(storedCart);
    setWishlist(storedWishlist);
    setCompare(storedCompare);
    setCouponCode(window.sessionStorage.getItem("katoni_coupon") || "");
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (initialSettings) return;
    fetchStoreSettings()
      .then(setSettings)
      .catch(() => {});
  }, [initialSettings]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }, [cart, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
  }, [wishlist, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(COMPARE_KEY, JSON.stringify(compare));
  }, [compare, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    window.sessionStorage.setItem("katoni_coupon", couponCode || "");
  }, [couponCode, hydrated]);

  const go = useCallback(
    (next: Page) => {
      const target = PAGE_ROUTES[next];
      if (!target) return;
      router.push(target);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [router]
  );

  const openProduct = useCallback(
    (product: Product) => {
      if (product.slug) router.push(`/products/${encodeURIComponent(product.slug)}`);
      else router.push("/shop");
    },
    [router]
  );

  const addToCart = useCallback(
    (product: Product) => {
      const variants = product.variants ?? [];
      let variant: ProductVariant | undefined;
      if (product.variantId != null) {
        const explicit = variants.find((v) => v.id === product.variantId);
        if (explicit) {
          if (explicit.is_active === false || (explicit.available_stock ?? 0) <= 0) {
            show("این سایز/رنگ در حال حاضر ناموجود است");
            return;
          }
          variant = explicit;
        } else if ((product.stockAvailable ?? 0) <= 0 || product.inStock === false) {
          show("این محصول در حال حاضر ناموجود است");
          return;
        }
      } else if (variants.length > 0) {
        variant = variants.find(
          (v) => v.is_active !== false && (v.available_stock ?? 0) > 0
        );
        if (!variant) {
          show("این محصول در حال حاضر ناموجود است");
          return;
        }
      } else if (product.inStock === false || (product.stockAvailable ?? 1) <= 0) {
        show("این محصول در حال حاضر ناموجود است");
        return;
      }
      const item: Product = variant
        ? {
            ...product,
            variantId: variant.id,
            color: variant.color,
            size: variant.size,
            price: variant.final_price ?? product.price,
            stockAvailable: variant.available_stock,
            quantity: 1,
          }
        : { ...product, quantity: 1 };
      if (variants.length > 0 && !item.variantId) {
        show("ابتدا رنگ و سایز محصول را از صفحه محصول انتخاب کنید");
        if (item.slug) router.push(`/products/${encodeURIComponent(item.slug)}`);
        return;
      }
      if (item.stockAvailable != null && item.stockAvailable <= 0) {
        show("این محصول در حال حاضر ناموجود است");
        return;
      }
      const key = cartItemKey(item);
      const current = cartRef.current;
      const existing = current.find((p) => cartItemKey(p) === key);
      const currentQty = existing?.quantity || 0;
      const max = item.stockAvailable;
      if (max != null && currentQty + 1 > max) {
        show(`حداکثر موجودی این محصول ${toFaDigits(max)} عدد است`);
        return;
      }
      const next = existing
        ? current.map((p) =>
            cartItemKey(p) === key ? { ...p, quantity: (p.quantity || 1) + 1 } : p
          )
        : [...current, item];
      cartRef.current = next;
      setCart(next);
      show(`${item.name} به سبد خرید اضافه شد`);
    },
    [router, show]
  );

  const removeFromCart = useCallback((key: string) => {
    const next = cartRef.current.filter((p) => cartItemKey(p) !== key);
    cartRef.current = next;
    setCart(next);
  }, []);

  const updateQty = useCallback(
    (key: string, delta: number) => {
      const current = cartRef.current;
      const item = current.find((p) => cartItemKey(p) === key);
      if (!item) return;
      const nextQty = (item.quantity || 1) + delta;
      if (nextQty <= 0) {
        const next = current.filter((p) => cartItemKey(p) !== key);
        cartRef.current = next;
        setCart(next);
        return;
      }
      if (delta > 0 && item.stockAvailable != null && nextQty > item.stockAvailable) {
        show(`حداکثر موجودی این محصول ${toFaDigits(item.stockAvailable)} عدد است`);
        return;
      }
      const next = current.map((p) =>
        cartItemKey(p) === key ? { ...p, quantity: nextQty } : p
      );
      cartRef.current = next;
      setCart(next);
    },
    [show]
  );

  const toggleWish = useCallback(
    (product: Product) => {
      const current = wishlistRef.current;
      const exists = current.some((p) => p.id === product.id);
      const next = exists
        ? current.filter((p) => p.id !== product.id)
        : [...current, { ...product, quantity: 1 }];
      wishlistRef.current = next;
      setWishlist(next);
      if (product.slug) {
        toggleProductFavorite(product.slug, getVisitorKey(), exists ? "remove" : "add").catch(
          () => undefined
        );
      }
      show(exists ? "از علاقه‌مندی‌ها حذف شد" : "به علاقه‌مندی‌ها اضافه شد");
    },
    [show]
  );

  const removeFromWish = useCallback(
    (id: number) => {
      const current = wishlistRef.current;
      const target = current.find((p) => p.id === id);
      const next = current.filter((p) => p.id !== id);
      wishlistRef.current = next;
      setWishlist(next);
      if (target?.slug) {
        toggleProductFavorite(target.slug, getVisitorKey(), "remove").catch(() => undefined);
      }
      show("از علاقه‌مندی‌ها حذف شد");
    },
    [show]
  );

  const toggleCompare = useCallback(
    (product: Product) => {
      const current = compareRef.current;
      if (current.some((p) => p.id === product.id)) {
        const next = current.filter((p) => p.id !== product.id);
        compareRef.current = next;
        setCompare(next);
        show("از مقایسه حذف شد");
        return;
      }
      if (current.length >= 4) {
        show("حداکثر ۴ محصول برای مقایسه");
        return;
      }
      const next = [...current, { ...product, quantity: 1 }];
      compareRef.current = next;
      setCompare(next);
      show("به مقایسه اضافه شد");
    },
    [show]
  );

  const removeFromCompare = useCallback((id: number) => {
    const next = compareRef.current.filter((p) => p.id !== id);
    compareRef.current = next;
    setCompare(next);
  }, []);

  const clearAfterPayment = useCallback(() => {
    cartRef.current = [];
    setCart([]);
    setCouponCode("");
  }, []);

  const wishlistIds = useMemo(() => wishlist.map((p) => p.id), [wishlist]);
  const compareIds = useMemo(() => compare.map((p) => p.id), [compare]);

  const announcement =
    brandify(settings?.announcement) ||
    `${BRAND_SLOGAN} — کیفیت برتر، انتخابی برای هر قدم`;

  const content = (() => {
    if (page === "categories") {
      return <MemoCategoriesIndex go={go} initialCategories={initialCategoriesData} />;
    }
    if (page === "guides") {
      return <MemoGuidesIndex />;
    }
    if (page === "guide") {
      const slug = guideSlug || safeDecodeRoutePart(route.split("/")[2] || "");
      return <MemoGuideDetail slug={slug} />;
    }
    if (page === "shop") {
      return (
        <MemoShop
          addToCart={addToCart}
          toggleWish={toggleWish}
          categorySlug={categorySlug}
          wishlistIds={wishlistIds}
          initialData={initialShop}
        />
      );
    }
    if (page === "product") {
      if (!productSlug) {
        return (
          <main className="inner-page">
            <div className="empty-cart">
              <h2>محصول یافت نشد</h2>
              <button className="primary-btn" onClick={() => go("shop")}>بازگشت به فروشگاه</button>
            </div>
          </main>
        );
      }
      return (
        <MemoProductPage
          slug={productSlug}
          go={go}
          addToCart={addToCart}
          toggleWish={toggleWish}
          toggleCompare={toggleCompare}
          wishlistIds={wishlistIds}
          compareIds={compareIds}
          settings={settings}
          initialProduct={initialProduct}
        />
      );
    }
    if (page === "cart") {
      return (
        <MemoCart
          items={cart}
          remove={removeFromCart}
          updateQty={updateQty}
          go={go}
          couponCode={couponCode}
          onCouponChange={setCouponCode}
          settings={settings}
        />
      );
    }
    if (page === "checkout") {
      return (
        <MemoCheckout
          items={cart}
          go={go}
          couponCode={couponCode}
          settings={settings}
          onPaymentRedirect={clearAfterPayment}
        />
      );
    }
    if (page === "payment-result") return <MemoPaymentResult go={go} />;
    if (page === "order-track") return <MemoOrderTrack settings={settings} />;
    if (
      page === "about" ||
      page === "contact" ||
      page === "terms" ||
      page === "privacy" ||
      page === "shipping" ||
      page === "returns" ||
      page === "size-guide" ||
      page === "faq"
    ) {
      return <MemoInfoPage kind={page as InfoPageKind} settings={settings} />;
    }
    if (page === "account") {
      return (
        <MemoAccount
          go={go}
          wishlist={wishlist}
          openProduct={openProduct}
          addToCart={addToCart}
          removeFromWish={removeFromWish}
        />
      );
    }
    if (page === "wishlist") {
      return (
        <MemoWishlist
          items={wishlist}
          go={go}
          openProduct={openProduct}
          addToCart={addToCart}
          removeFromWish={removeFromWish}
        />
      );
    }
    if (page === "compare") {
      return (
        <MemoCompare
          items={compare}
          go={go}
          openProduct={openProduct}
          removeFromCompare={removeFromCompare}
        />
      );
    }
    return (
      <MemoHome
        go={go}
        addToCart={addToCart}
        toggleWish={toggleWish}
        wishlistIds={wishlistIds}
        settings={settings}
        initialData={initialHome}
      />
    );
  })();

  return (
    <div className="min-h-screen">
      <MemoHeader
        page={page}
        go={go}
        cartCount={cart.reduce((sum, p) => sum + (p.quantity || 1), 0)}
        wishlistCount={wishlist.length}
        compareCount={compare.length}
        announcement={announcement}
        initialCategories={initialCategories}
      />
      {content}
      {page !== "account" && <MemoFooter go={go} settings={settings} />}
      <Toast message={toast} />
    </div>
  );
}

export default function Storefront(props: StorefrontProps = {}) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center">بارگذاری...</div>}>
      <StorefrontInner {...props} />
    </Suspense>
  );
}
