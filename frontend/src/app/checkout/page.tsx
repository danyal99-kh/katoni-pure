import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "تکمیل سفارش",
  description: "تکمیل اطلاعات ارسال و پرداخت سفارش در KATONI PURE",
  path: "/checkout",
  robots: PRIVATE_ROBOTS,
});

export default function CheckoutPage() {
  return <Storefront />;
}
