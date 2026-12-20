import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "سبد خرید",
  description: "سبد خرید شما در فروشگاه KATONI PURE — MOVE BEYOND LIMITS",
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return <Storefront />;
}
