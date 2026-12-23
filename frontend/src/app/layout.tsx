import type { Metadata } from "next";
import "./globals.css";
import JsonLd from "@/components/seo/JsonLd";
import {
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_ALT,
  SITE_NAME,
  buildOrganizationJsonLd,
  buildWebsiteJsonLd,
  getSiteUrl,
} from "@/lib/seo";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "KATONI PURE | فروشگاه اینترنتی کفش ورزشی و کتونی بسکتبال",
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "KATONI PURE؛ فروشگاه اینترنتی تخصصی کفش ورزشی، کفش بسکتبال، رانینگ، تمرینی و کتونی اسپرت. خرید آنلاین با ضمانت اصالت و راهنمای انتخاب سایز — MOVE BEYOND LIMITS.",
  keywords: [
    "KATONI PURE",
    "کتونی پیور",
    "کتونی پور",
    "Katoni Pure Shoes",
    "خرید کفش ورزشی",
    "خرید کتونی ورزشی",
    "کتونی اسپرت",
    "کفش اسپرت مردانه",
    "خرید کفش ورزشی مردانه",
    "کفش بسکتبال",
    "کفش رانینگ",
    "کفش تمرینی",
  ],
  authors: [{ name: SITE_NAME, url: siteUrl }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  applicationName: SITE_NAME,
  openGraph: {
    title: "KATONI PURE | فروشگاه اینترنتی کفش ورزشی و کتونی بسکتبال",
    description:
      "فروشگاه تخصصی کفش ورزشی، بسکتبال، رانینگ، تمرینی و اسپرت روزمره. MOVE BEYOND LIMITS — قدرت در هر قدم.",
    type: "website",
    locale: "fa_IR",
    siteName: SITE_NAME,
    url: "/",
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1920,
        height: 1080,
        alt: DEFAULT_OG_IMAGE_ALT,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "KATONI PURE | فروشگاه اینترنتی کفش ورزشی و کتونی بسکتبال",
    description:
      "فروشگاه تخصصی کفش ورزشی، بسکتبال، رانینگ، تمرینی و اسپرت روزمره KATONI PURE.",
    images: [DEFAULT_OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- App Router head-level stylesheet for Vazirmatn */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@300;400;500;600;700;800&display=swap"
        />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#1D2430" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="KATONI PURE" />
      </head>
      <body className="antialiased">
        <JsonLd data={buildOrganizationJsonLd()} />
        <JsonLd data={buildWebsiteJsonLd()} />
        {children}
      </body>
    </html>
  );
}
