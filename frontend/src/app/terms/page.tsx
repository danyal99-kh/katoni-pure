import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "قوانین و مقررات",
  description: "قوانین و مقررات خرید از KATONI PURE شامل شرایط ثبت سفارش، پرداخت، لغو سفارش و استفاده از فروشگاه.",
  alternates: { canonical: "/terms" },
};

export default function Page() {
  return <Storefront />;
}
