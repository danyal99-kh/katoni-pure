import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "درباره ما",
  description: "آشنایی با KATONI PURE، فروشگاه اینترنتی تخصصی کفش‌های ورزشی و بسکتبال؛ حوزه فعالیت، ارزش‌ها و اهداف ما.",
  alternates: { canonical: "/about" },
};

export default function Page() {
  return <Storefront />;
}
