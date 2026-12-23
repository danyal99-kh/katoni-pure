import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "پیگیری سفارش",
  description: "پیگیری وضعیت سفارش‌های KATONI PURE با شماره سفارش و موبایل",
  path: "/order-track",
  robots: PRIVATE_ROBOTS,
});

export default function OrderTrackPage() {
  return <Storefront />;
}
