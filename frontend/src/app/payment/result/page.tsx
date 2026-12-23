import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "نتیجه پرداخت",
  description: "وضعیت نتیجه پرداخت سفارش در فروشگاه KATONI PURE",
  path: "/payment/result",
  robots: PRIVATE_ROBOTS,
});

export default function PaymentResultPage() {
  return <Storefront />;
}
