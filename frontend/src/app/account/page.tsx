import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "حساب کاربری",
  description: "ورود و ثبت‌نام در حساب کاربری KATONI PURE",
  path: "/account",
  robots: PRIVATE_ROBOTS,
});

export default function AccountPage() {
  return <Storefront />;
}
