import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "مقایسه محصولات",
  description: "مقایسه مشخصات محصولات انتخاب‌شده در فروشگاه KATONI PURE",
  path: "/compare",
  robots: PRIVATE_ROBOTS,
});

export default function ComparePage() {
  return <Storefront />;
}
