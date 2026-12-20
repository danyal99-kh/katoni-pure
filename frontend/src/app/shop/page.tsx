import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "فروشگاه کفش ورزشی",
  description: "خرید آنلاین کفش بسکتبال، رانینگ، تمرینی و اسپرت اورجینال از KATONI PURE با فیلتر قیمت، سایز و برند. MOVE BEYOND LIMITS",
  alternates: { canonical: "/shop" },
};

export default function ShopPage() {
  return <Storefront />;
}
