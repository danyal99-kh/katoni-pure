import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "پیگیری سفارش",
  description: "پیگیری وضعیت سفارش‌های KATONI PURE با شماره سفارش و موبایل",
  alternates: { canonical: "/order-track" },
};

export default function OrderTrackPage() {
  return <Storefront />;
}
