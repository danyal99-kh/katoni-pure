import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "دسته‌بندی‌های کفش ورزشی",
  description: "مرور همه دسته‌بندی‌های کفش بسکتبال، رانینگ، تمرینی و اسپرت در فروشگاه KATONI PURE",
  alternates: { canonical: "/categories" },
  openGraph: { url: "/categories" },
};

export default function CategoriesIndexPage() {
  return <Storefront />;
}
