import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "شرایط ارسال سفارش",
  description: "روش‌ها، هزینه، زمان تقریبی تحویل و نحوه پیگیری ارسال سفارش در فروشگاه KATONI PURE.",
  alternates: { canonical: "/shipping" },
};

export default function Page() {
  return <Storefront />;
}
