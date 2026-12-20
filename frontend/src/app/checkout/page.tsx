import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "تکمیل سفارش",
  description: "تکمیل اطلاعات ارسال و پرداخت سفارش در KATONI PURE",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return <Storefront />;
}
