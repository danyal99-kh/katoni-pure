import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "حساب کاربری",
  description: "ورود و ثبت‌نام در حساب کاربری KATONI PURE",
  alternates: { canonical: "/account" },
};

export default function AccountPage() {
  return <Storefront />;
}
