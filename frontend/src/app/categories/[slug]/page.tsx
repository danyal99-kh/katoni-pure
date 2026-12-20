import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "کالکشن کفش ورزشی",
  description: "محصولات دسته‌بندی‌شده فروشگاه تخصصی کفش ورزشی KATONI PURE",
};

export default function CategoryPage() {
  return <Storefront />;
}
