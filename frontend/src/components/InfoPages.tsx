"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  HelpCircle,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Truck,
  Wallet,
  PackageCheck,
  Ruler,
  Info,
} from "lucide-react";
import type { PublicStoreSettings } from "@/lib/api/settings";
import {
  DEFAULT_ABOUT,
  DEFAULT_FAQ,
  DEFAULT_PRIVACY,
  DEFAULT_RETURN_POLICY,
  DEFAULT_SHIPPING_POLICY,
  DEFAULT_SIZE_GUIDE,
  DEFAULT_TERMS,
  normalizeSizeChart,
  parseAdminContent,
  type ContentSection,
  type FaqEntry,
} from "@/lib/legalContent";

export type InfoPageKind =
  | "about"
  | "contact"
  | "terms"
  | "privacy"
  | "shipping"
  | "returns"
  | "size-guide"
  | "faq";

const MISSING_VALUE = "به‌زودی اعلام می‌شود";

const formatPrice = (price: number) =>
  `${price.toLocaleString("fa-IR").replace(/٬/g, "،")} تومان`;

function socialHref(kind: "instagram" | "telegram" | "whatsapp", value?: string) {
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
    let normalized = digits.replace(/^0098/, "").replace(/^\+98/, "").replace(/^98/, "").replace(/^0/, "");
    if (normalized.length === 10) normalized = `98${normalized}`;
    return `https://wa.me/${normalized}`;
  }
  return `https://${raw}`;
}

function InfoShell({
  breadcrumb,
  title,
  subtitle,
  children,
}: {
  breadcrumb: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <main className="inner-page info-page">
      <div className="page-heading compact info-heading">
        <p>
          <Link href="/">خانه</Link> / {breadcrumb}
        </p>
        <h1>{title}</h1>
        <span>{subtitle}</span>
      </div>
      {children}
    </main>
  );
}

function LegalSections({ sections }: { sections: ContentSection[] }) {
  return (
    <div className="legal-content">
      {sections.map((section, index) => (
        <section className="legal-section" key={`${section.title || "section"}-${index}`}>
          {section.title && <h2>{section.title}</h2>}
          {section.paragraphs?.map((paragraph, i) => (
            <p key={i}>{paragraph}</p>
          ))}
          {section.items && section.items.length > 0 && (
            <ul>
              {section.items.map((item, i) => (
                <li key={i}>
                  <CheckCircle2 size={15} aria-hidden />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}

function LegalNote() {
  return (
    <div className="info-note">
      <ShieldCheck size={18} aria-hidden />
      <p>
        این صفحه اطلاعات عمومی فروشگاه را برای شفافیت بیشتر ارائه می‌کند و حقوق قانونی خریدار
        مطابق قوانین جمهوری اسلامی ایران از جمله قانون تجارت الکترونیکی و قانون حمایت از حقوق
        مصرف‌کنندگان محفوظ است.
      </p>
    </div>
  );
}

function InfoCtas() {
  return (
    <div className="info-cta-row">
      <Link href="/contact" className="info-btn info-btn-primary">
        تماس با پشتیبانی <ArrowLeft size={16} />
      </Link>
      <Link href="/order-track" className="info-btn">
        پیگیری سفارش
      </Link>
    </div>
  );
}

function ContactStrip({ settings }: { settings: PublicStoreSettings | null }) {
  const phone = settings?.phone || "";
  const email = settings?.email || "";
  const address = settings?.address || "";
  const hours = settings?.support_hours || "";
  const hasAny = Boolean(phone || email || address || hours);
  if (!hasAny) {
    return (
      <div className="info-note info-note-warn">
        <HelpCircle size={18} aria-hidden />
        <p>
          اطلاعات تماس فروشگاه هنوز منتشر نشده است. برای مشاهده جدیدترین وضعیت راه‌های ارتباطی
          به صفحه{" "}
          <Link href="/contact" className="inline-link">
            تماس با ما
          </Link>{" "}
          مراجعه کنید.
        </p>
      </div>
    );
  }
  return (
    <div className="contact-strip">
      {phone && (
        <a href={`tel:${phone.replace(/\s+/g, "")}`}>
          <Phone size={16} /> <span dir="ltr">{phone}</span>
        </a>
      )}
      {email && (
        <a href={`mailto:${email}`}>
          <Mail size={16} /> <span dir="ltr">{email}</span>
        </a>
      )}
      {hours && (
        <span className="contact-strip-item">
          <Clock size={16} /> {hours}
        </span>
      )}
      {address && (
        <span className="contact-strip-item">
          <MapPin size={16} /> {address}
        </span>
      )}
    </div>
  );
}

/* ==================== ABOUT ==================== */
export function AboutPage({ settings }: { settings: PublicStoreSettings | null }) {
  const custom = parseAdminContent(settings?.about_content);
  const sections = custom.length > 0 ? custom : DEFAULT_ABOUT;
  return (
    <InfoShell
      breadcrumb="درباره ما"
      title="درباره کتونی پیور (KATONI PURE)"
      subtitle="آشنایی با فروشگاه، حوزه فعالیت، ارزش‌ها و اهداف ما"
    >
      <div className="info-hero-card">
        <div>
          <p className="info-eyebrow">MOVE BEYOND LIMITS</p>
          <h2>قدرت در هر قدم؛ انتخابی مطمئن برای ورزش و زندگی</h2>
          <p>
            کتونی پیور با تمرکز بر کفش‌های ورزشی باکیفیت و تجربه‌ای شفاف از خرید آنلاین، همراه
            قدم‌های شما در انتخاب درست است.
          </p>
        </div>
        <div className="info-hero-stats">
          <div>
            <strong>اطلاعات شفاف</strong>
            <span>نمایش رنگ، سایز و موجودی واقعی</span>
          </div>
          <div>
            <strong>خرید شفاف</strong>
            <span>قیمت، ارسال و قوانین روشن</span>
          </div>
          <div>
            <strong>پشتیبانی پاسخگو</strong>
            <span>در کنار شما تا پایان سفارش</span>
          </div>
        </div>
      </div>

      <LegalSections sections={sections} />

      <div className="info-card">
        <h2>
          <Phone size={18} /> راه‌های تماس
        </h2>
        <p>
          برای مشاوره خرید، پیگیری سفارش یا هر پرسش دیگر از طریق راه‌های زیر با ما در ارتباط
          باشید:
        </p>
        <ContactStrip settings={settings} />
        <div className="info-cta-row">
          <Link href="/contact" className="info-btn info-btn-primary">
            صفحه تماس با ما <ArrowLeft size={16} />
          </Link>
          <Link href="/shop" className="info-btn">
            مشاهده محصولات
          </Link>
        </div>
      </div>
    </InfoShell>
  );
}

/* ==================== CONTACT ==================== */
export function ContactPage({ settings }: { settings: PublicStoreSettings | null }) {
  const phone = settings?.phone || "";
  const email = settings?.email || "";
  const address = settings?.address || "";
  const hours = settings?.support_hours || "";
  const socials = [
    {
      key: "whatsapp",
      label: "واتساپ",
      icon: MessageCircle,
      href: socialHref("whatsapp", settings?.whatsapp),
    },
    {
      key: "telegram",
      label: "تلگرام",
      icon: Send,
      href: socialHref("telegram", settings?.telegram),
    },
    {
      key: "instagram",
      label: "اینستاگرام",
      icon: Instagram,
      href: socialHref("instagram", settings?.instagram),
    },
  ].filter((item) => item.href);
  const cards = [
    {
      key: "phone",
      title: "شماره تماس",
      icon: Phone,
      value: phone,
      href: phone ? `tel:${phone.replace(/\s+/g, "")}` : "",
      ltr: true,
      description: "تماس تلفنی با پشتیبانی فروشگاه",
    },
    {
      key: "email",
      title: "ایمیل پشتیبانی",
      icon: Mail,
      value: email,
      href: email ? `mailto:${email}` : "",
      ltr: true,
      description: "ارسال پیام و درخواست‌های پشتیبانی",
    },
    {
      key: "address",
      title: "آدرس فروشگاه",
      icon: MapPin,
      value: address,
      href: "",
      ltr: false,
      description: "نشانی ثبت‌شده فروشگاه",
    },
    {
      key: "hours",
      title: "ساعات پاسخگویی",
      icon: Clock,
      value: hours,
      href: "",
      ltr: false,
      description: "زمان پاسخگویی به تماس‌ها و پیام‌ها",
    },
  ];
  const missingFields = cards.filter((card) => !card.value).map((card) => card.title);

  return (
    <InfoShell
      breadcrumb="تماس با ما"
      title="تماس با کتونی پیور (KATONI PURE)"
      subtitle="در کتونی پیور (KATONI PURE) خوشحال می‌شویم در کنار شما باشیم"
    >
      {missingFields.length > 0 && (
        <div className="info-note info-note-warn">
          <HelpCircle size={18} aria-hidden />
          <p>
            برخی اطلاعات تماس فروشگاه هنوز منتشر نشده است ({missingFields.join("، ")}). این
            اطلاعات به‌محض تکمیل توسط فروشگاه، به‌صورت خودکار در همین صفحه نمایش داده می‌شود.
          </p>
        </div>
      )}

      <div className="contact-grid">
        {cards.map((card) => {
          const CardIcon = card.icon;
          const missing = !card.value;
          const body = (
            <>
              <span className="contact-card-icon">
                <CardIcon size={20} />
              </span>
              <span className="contact-card-body">
                <small>{card.title}</small>
                <strong
                  dir={!missing && card.ltr ? "ltr" : "rtl"}
                  className={missing ? "is-missing-value" : undefined}
                >
                  {card.value || MISSING_VALUE}
                </strong>
                <em>{missing ? "این اطلاعات در حال تکمیل است" : card.description}</em>
              </span>
            </>
          );
          if (missing) {
            return (
              <div className="contact-card is-missing" key={card.key}>
                {body}
              </div>
            );
          }
          return card.href ? (
            <a className="contact-card" href={card.href} key={card.key}>
              {body}
            </a>
          ) : (
            <div className="contact-card" key={card.key}>
              {body}
            </div>
          );
        })}
      </div>

      <div className="info-card">
        <h2>
          <MessageCircle size={18} /> پیام‌رسان‌ها و شبکه‌های اجتماعی
        </h2>
        {socials.length > 0 ? (
          <>
            <p>از طریق کانال‌های زیر نیز می‌توانید با ما در ارتباط باشید:</p>
            <div className="social-links">
              {socials.map((item) => {
                const SocialIcon = item.icon;
                return (
                  <a
                    key={item.key}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="info-btn"
                  >
                    <SocialIcon size={17} /> {item.label}
                  </a>
                );
              })}
            </div>
          </>
        ) : (
          <p className="missing-inline">
            اطلاعات شبکه‌های اجتماعی فروشگاه {MISSING_VALUE}.
          </p>
        )}
      </div>

      <div className="info-card">
        <h2>
          <Clock size={18} /> راهنمای سریع ارتباط
        </h2>
        <ul className="info-plain-list">
          <li>
            <b>پیگیری سفارش:</b> پیش از تماس، شماره سفارش و شماره موبایل گیرنده را آماده داشته
            باشید یا از صفحه{" "}
            <Link href="/order-track" className="inline-link">
              پیگیری سفارش
            </Link>{" "}
            استفاده کنید.
          </li>
          <li>
            <b>تعویض و مرجوعی:</b> شرایط و روند ثبت درخواست را در صفحه{" "}
            <Link href="/returns" className="inline-link">
              شرایط تعویض و مرجوعی
            </Link>{" "}
            ببینید.
          </li>
          <li>
            <b>سوالات رایج:</b> پاسخ پرسش‌های متداول در صفحه{" "}
            <Link href="/faq" className="inline-link">
              سوالات متداول
            </Link>{" "}
            آمده است.
          </li>
          <li>
            <b>حریم خصوصی:</b> نحوه نگهداری و استفاده از اطلاعات شما در صفحه{" "}
            <Link href="/privacy" className="inline-link">
              حریم خصوصی
            </Link>{" "}
            توضیح داده شده است.
          </li>
        </ul>
      </div>
    </InfoShell>
  );
}

/* ==================== TERMS ==================== */
export function TermsPage({ settings }: { settings: PublicStoreSettings | null }) {
  const custom = parseAdminContent(settings?.terms_content);
  const sections = custom.length > 0 ? custom : DEFAULT_TERMS;
  return (
    <InfoShell
      breadcrumb="قوانین و مقررات"
      title="قوانین و مقررات"
      subtitle="شرایط ثبت سفارش، پرداخت، لغو سفارش و استفاده از فروشگاه"
    >
      <LegalSections sections={sections} />
      <LegalNote />
      <InfoCtas />
    </InfoShell>
  );
}

/* ==================== PRIVACY ==================== */
export function PrivacyPage({ settings }: { settings: PublicStoreSettings | null }) {
  const custom = parseAdminContent(settings?.privacy_content);
  const sections = custom.length > 0 ? custom : DEFAULT_PRIVACY;
  return (
    <InfoShell
      breadcrumb="حریم خصوصی"
      title="حریم خصوصی"
      subtitle="نحوه دریافت، استفاده و حفاظت از اطلاعات مشتریان KATONI PURE"
    >
      <LegalSections sections={sections} />
      <LegalNote />
      <InfoCtas />
    </InfoShell>
  );
}

/* ==================== SHIPPING ==================== */
export function ShippingPage({ settings }: { settings: PublicStoreSettings | null }) {
  const custom = parseAdminContent(settings?.shipping_policy_content);
  const sections = custom.length > 0 ? custom : DEFAULT_SHIPPING_POLICY;
  const shippingCost = settings?.shipping_cost ?? 0;
  const freeThreshold = settings?.free_shipping_threshold ?? 0;
  const deliveryTime = settings?.delivery_time || "";
  const methods = String(settings?.shipping_methods || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <InfoShell
      breadcrumb="شرایط ارسال سفارش"
      title="شرایط ارسال سفارش"
      subtitle="روش‌ها، هزینه، زمان تحویل و پیگیری ارسال سفارش"
    >
      <div className="info-stat-grid">
        <div className="info-stat-card">
          <span className="info-stat-icon">
            <Wallet size={19} />
          </span>
          <small>هزینه ارسال</small>
          <strong>{shippingCost > 0 ? formatPrice(shippingCost) : "رایگان"}</strong>
        </div>
        <div className="info-stat-card">
          <span className="info-stat-icon">
            <PackageCheck size={19} />
          </span>
          <small>سقف ارسال رایگان</small>
          <strong>
            {freeThreshold > 0
              ? `سفارش‌های بالای ${formatPrice(freeThreshold)}`
              : "اعلام نشده"}
          </strong>
        </div>
        <div className="info-stat-card">
          <span className="info-stat-icon">
            <Clock size={19} />
          </span>
          <small>زمان تقریبی تحویل</small>
          <strong className={!deliveryTime ? "is-missing-value" : undefined}>
            {deliveryTime || MISSING_VALUE}
          </strong>
        </div>
      </div>

      <div className="info-card">
        <h2>
          <Truck size={18} /> روش‌های ارسال
        </h2>
        {methods.length > 0 ? (
          <ul className="info-plain-list">
            {methods.map((method, index) => (
              <li key={index}>
                <CheckCircle2 size={15} /> {method}
              </li>
            ))}
          </ul>
        ) : (
          <p className="missing-inline">
            جزئیات روش‌های ارسال فروشگاه {MISSING_VALUE}. روش ارسال و شرکت حمل‌ونقل انتخاب‌شده
            برای هر سفارش در بخش پیگیری سفارش نمایش داده می‌شود.
          </p>
        )}
      </div>

      <LegalSections sections={sections} />
      <LegalNote />
      <InfoCtas />
    </InfoShell>
  );
}

/* ==================== RETURNS ==================== */
export function ReturnsPage({ settings }: { settings: PublicStoreSettings | null }) {
  const custom = parseAdminContent(settings?.return_policy_content);
  const sections = custom.length > 0 ? custom : DEFAULT_RETURN_POLICY;
  return (
    <InfoShell
      breadcrumb="شرایط تعویض و مرجوعی"
      title="شرایط تعویض و مرجوعی"
      subtitle="شرایط تعویض سایز، بازگشت کالا، بازپرداخت وجه و هزینه‌های ارسال"
    >
      <div className="info-highlight">
        <RotateCcw size={22} />
        <div>
          <b>مهلت قانونی انصراف از خرید: ۷ روز کاری از تاریخ تحویل کالا</b>
          <p>
            مطابق قانون تجارت الکترونیکی، خریدار می‌تواند در این مهلت بدون پرداخت جریمه از خرید
            منصرف شود. حقوق قانونی مربوط به کالای معیوب یا مغایر با سفارش نیز در تمام شرایط
            محفوظ است.
          </p>
        </div>
      </div>
      <LegalSections sections={sections} />
      <div className="info-card">
        <h2>
          <FileText size={18} /> ثبت درخواست تعویض یا مرجوعی
        </h2>
        <p>
          برای ثبت درخواست، شماره سفارش خود را از طریق صفحه تماس با ما یا کانال‌های پشتیبانی
          اعلام کنید. در صورت وجود عیب یا مغایرت، ارسال تصویر کالا به بررسی سریع‌تر کمک می‌کند.
        </p>
        <InfoCtas />
      </div>
      <LegalNote />
    </InfoShell>
  );
}

/* ==================== SIZE GUIDE ==================== */
export function SizeGuidePage({ settings }: { settings: PublicStoreSettings | null }) {
  const custom = parseAdminContent(settings?.size_guide_content);
  const sections = custom.length > 0 ? custom : DEFAULT_SIZE_GUIDE;
  const chart = normalizeSizeChart(settings?.size_chart);

  return (
    <InfoShell
      breadcrumb="راهنمای انتخاب سایز"
      title="راهنمای انتخاب سایز"
      subtitle="اندازه‌گیری دقیق طول پا، انتخاب سایز مناسب و تفاوت سایزبندی برندها در کفش‌های ورزشی"
    >
      <div className="info-highlight">
        <Ruler size={22} />
        <div>
          <b>پیش از خرید، طول پای خود را اندازه بگیرید</b>
          <p>
            سایز کفش در برندها و مدل‌های مختلف یکسان نیست؛ اندازه‌گیری طول پا و بررسی جدول
            سایزبندی اختصاصی هر محصول، مطمئن‌ترین راه برای انتخاب سایز درست است.
          </p>
        </div>
      </div>

      <div className="info-card size-chart-card">
        <h2>
          <Ruler size={18} /> جدول راهنمای سایزبندی
        </h2>
        {chart.length > 0 ? (
          <>
            <p>
              ارقام زیر بر اساس اطلاعات ثبت‌شده فروشگاه ارائه شده است. طول پای خود را با ستون
              «طول پا» مقایسه کنید و در صورت وجود جدول اختصاصی در صفحه محصول، آن را مبنا قرار
              دهید.
            </p>
            <div className="size-chart-wrap">
              <table className="size-chart-table">
                <thead>
                  <tr>
                    <th>سایز کفش</th>
                    <th>طول پا (سانتی‌متر)</th>
                    <th>توضیح</th>
                  </tr>
                </thead>
                <tbody>
                  {chart.map((row, index) => (
                    <tr key={`${row.size}-${index}`}>
                      <td>{row.size}</td>
                      <td>{row.foot_length_cm}</td>
                      <td>{row.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="info-note info-note-warn size-chart-empty">
            <Info size={18} aria-hidden />
            <p>
              جدول سایزبندی عمومی هنوز توسط فروشگاه منتشر نشده است. به دلیل تفاوت سایزبندی
              برندها و مدل‌های مختلف کفش ورزشی، هیچ جدول تبدیل عمومی بدون بررسی برند منتشر
              نمی‌شود. لطفاً پیش از خرید، جدول یا توضیح اختصاصی هر محصول را در صفحه همان محصول
              بررسی کنید و در صورت تردید از پشتیبانی راهنمایی بگیرید.
            </p>
          </div>
        )}
      </div>

      <LegalSections sections={sections} />

      <div className="info-card">
        <h2>
          <MessageCircle size={18} /> در انتخاب سایز تردید دارید؟
        </h2>
        <p>
          کارشناسان KATONI PURE می‌توانند در انتخاب سایز مناسب کفش بسکتبال، رانینگ و تمرینی
          کنار شما باشند. پیش از تماس، طول پای خود را اندازه‌گیری کنید و شماره سایز فعلی
          کفش‌های ورزشی‌تان را آماده داشته باشید.
        </p>
        <div className="category-seo-guides">
          <strong>راهنماهای مرتبط:</strong>
          <Link href="/guides/basketball-shoe-guide">راهنمای انتخاب کفش بسکتبال</Link>
          <Link href="/guides/training-shoe-guide">راهنمای انتخاب کفش تمرین</Link>
          <Link href="/guides/shoe-care-guide">راهنمای نگهداری از کفش ورزشی</Link>
        </div>
        <InfoCtas />
      </div>
    </InfoShell>
  );
}

/* ==================== FAQ ==================== */
export function FaqPage({ settings }: { settings: PublicStoreSettings | null }) {
  const customRaw = Array.isArray(settings?.faq_items) ? settings!.faq_items : [];
  const customItems: FaqEntry[] = customRaw.filter(
    (item): item is FaqEntry => Boolean(item?.question && item?.answer)
  );
  const items: FaqEntry[] = customItems.length > 0 ? customItems : DEFAULT_FAQ;
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <InfoShell
      breadcrumb="سوالات متداول"
      title="سوالات متداول"
      subtitle="پاسخ پرسش‌های رایج درباره خرید، پرداخت، ارسال، تعویض و مرجوعی"
    >
      <div className="faq-list">
        {items.map((item, index) => {
          const open = openIndex === index;
          return (
            <div className={`faq-item${open ? " open" : ""}`} key={`${item.question}-${index}`}>
              <button
                type="button"
                className="faq-question"
                aria-expanded={open}
                aria-controls={`faq-panel-${index}`}
                onClick={() => setOpenIndex(open ? null : index)}
              >
                <span>
                  <HelpCircle size={17} aria-hidden />
                  {item.question}
                </span>
                <ChevronDown size={18} className="faq-chevron" aria-hidden />
              </button>
              <div className="faq-answer" id={`faq-panel-${index}`} hidden={!open}>
                <p>{item.answer}</p>
              </div>
            </div>
          );
        })}
      </div>
      <div className="info-card">
        <h2>
          <MessageCircle size={18} /> پاسخ سوال خود را پیدا نکردید؟
        </h2>
        <p>
          کارشناسان پشتیبانی KATONI PURE آماده راهنمایی شما هستند. از صفحه تماس با ما با ما در
          ارتباط باشید.
        </p>
        <InfoCtas />
      </div>
    </InfoShell>
  );
}

export function InfoPage({
  kind,
  settings,
}: {
  kind: InfoPageKind;
  settings: PublicStoreSettings | null;
}) {
  switch (kind) {
    case "about":
      return <AboutPage settings={settings} />;
    case "contact":
      return <ContactPage settings={settings} />;
    case "terms":
      return <TermsPage settings={settings} />;
    case "privacy":
      return <PrivacyPage settings={settings} />;
    case "shipping":
      return <ShippingPage settings={settings} />;
    case "returns":
      return <ReturnsPage settings={settings} />;
    case "size-guide":
      return <SizeGuidePage settings={settings} />;
    case "faq":
      return <FaqPage settings={settings} />;
    default:
      return null;
  }
}
