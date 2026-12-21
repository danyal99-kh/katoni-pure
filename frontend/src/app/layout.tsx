import type { Metadata } from "next";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://katoni-pure.ir";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "KATONI PURE | MOVE BEYOND LIMITS — فروشگاه کفش ورزشی و بسکتبال",
    template: "%s | KATONI PURE",
  },
  description:
    "KATONI PURE؛ فروشگاه اینترنتی تخصصی کفش بسکتبال، کفش ورزشی، رانینگ، تمرینی و اسپرت روزمره. MOVE BEYOND LIMITS — قدرت در هر قدم.",
  keywords:
    "KATONI PURE, کاتونی پیور, کفش بسکتبال, کفش ورزشی, کفش رانینگ, کفش تمرینی, کفش اسپرت, فروشگاه اینترنتی کفش ورزشی, MOVE BEYOND LIMITS",
  authors: [{ name: "KATONI PURE" }],
  applicationName: "KATONI PURE",
  alternates: { canonical: "/" },
  openGraph: {
    title: "KATONI PURE | MOVE BEYOND LIMITS",
    description:
      "فروشگاه تخصصی کفش‌های بسکتبال، رانینگ، تمرینی و اسپرت روزمره. بازی رو متفاوت شروع کن.",
    type: "website",
    locale: "fa_IR",
    siteName: "KATONI PURE",
    url: "/",
    images: [
      {
        url: "/assets/hero/hero-basketball.jpg",
        width: 1920,
        height: 1080,
        alt: "KATONI PURE — MOVE BEYOND LIMITS | کفش بسکتبال و ورزشی",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "KATONI PURE | MOVE BEYOND LIMITS",
    description:
      "فروشگاه تخصصی کفش‌های بسکتبال، رانینگ، تمرینی و اسپرت روزمره KATONI PURE.",
    images: ["/assets/hero/hero-basketball.jpg"],
  },
  robots: "index, follow",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <link rel="apple-touch-icon" href="/icons/icon-192x192.png" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#1D2430" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="KATONI PURE" />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
