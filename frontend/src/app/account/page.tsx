import type { Metadata } from "next";
import Storefront from "@/components/Storefront";
import { PRIVATE_ROBOTS, buildPageMetadata } from "@/lib/seo";
import { getCategories, getStoreSettings } from "@/lib/server/catalog";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "حساب کاربری",
  description: "ورود و ثبت‌نام در حساب کاربری KATONI PURE",
  path: "/account",
  robots: PRIVATE_ROBOTS,
});

export default async function AccountPage() {
  const [settings, categories] = await Promise.all([
    getStoreSettings(),
    getCategories(),
  ]);
  return (
    <Storefront
      initialSettings={settings}
      initialCategories={categories ?? undefined}
    />
  );
}
