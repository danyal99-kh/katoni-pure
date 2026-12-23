import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "سبد خرید",
  description: "سبد خرید شما در فروشگاه KATONI PURE — MOVE BEYOND LIMITS",
  path: "/cart",
  robots: PRIVATE_ROBOTS,
});

export default function CartPage() {
  return <Storefront />;
}
