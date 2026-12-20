import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "راهنمای انتخاب سایز",
  description:
    "راهنمای اندازه‌گیری طول پا، انتخاب سایز مناسب کفش ورزشی و بسکتبال و توضیح تفاوت سایزبندی برندهای مختلف در KATONI PURE.",
  alternates: { canonical: "/size-guide" },
};

export default function Page() {
  return <Storefront />;
}
