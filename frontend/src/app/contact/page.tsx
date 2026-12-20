import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "تماس با ما",
  description: "راه‌های ارتباط با پشتیبانی KATONI PURE؛ تلفن، ایمیل، نشانی، ساعات پاسخگویی و پیام‌رسان‌های فروشگاه.",
  alternates: { canonical: "/contact" },
};

export default function Page() {
  return <Storefront />;
}
