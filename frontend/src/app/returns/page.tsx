import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

export const metadata: Metadata = {
  title: "شرایط تعویض و مرجوعی",
  description: "شرایط تعویض سایز، بازگشت کالا، حق انصراف قانونی ۷ روزه و بازپرداخت وجه در KATONI PURE.",
  alternates: { canonical: "/returns" },
};

export default function Page() {
  return <Storefront />;
}
