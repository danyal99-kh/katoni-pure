import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "حریم خصوصی",
  description: "نحوه دریافت، استفاده و حفاظت از اطلاعات شخصی مشتریان در فروشگاه اینترنتی KATONI PURE.",
  alternates: { canonical: "/privacy" },
};

export default function Page() {
  return <Storefront />;
}
