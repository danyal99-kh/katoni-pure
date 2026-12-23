import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "علاقه‌مندی‌ها",
  description: "فهرست محصولات مورد علاقه شما در فروشگاه KATONI PURE",
  path: "/wishlist",
  robots: PRIVATE_ROBOTS,
});

export default function WishlistPage() {
  return <Storefront />;
}
