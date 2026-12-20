import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "مقایسه محصولات",
  robots: { index: false, follow: false },
};

export default function ComparePage() {
  return <Storefront />;
}
