import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  // موقت برای تایید عنوان اینماد؛ پس از تایید این خط را حذف/به حالت قبل برگردانید.
  title: {
    absolute:
      "11869485 | KATONI PURE | MOVE BEYOND LIMITS — فروشگاه کفش ورزشی و بسکتبال",
  },
  alternates: { canonical: "/" },
  openGraph: { url: "/" },
};

export default function HomePage() {
  return <Storefront />;
}
