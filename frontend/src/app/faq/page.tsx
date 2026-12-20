import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "سوالات متداول",
  description: "پاسخ پرسش‌های رایج درباره خرید، پرداخت، ارسال، تعویض و مرجوعی در فروشگاه KATONI PURE.",
  alternates: { canonical: "/faq" },
};

export default function Page() {
  return <Storefront />;
}
