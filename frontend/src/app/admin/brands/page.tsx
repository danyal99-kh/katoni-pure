"use client";
import Crud from "@/components/admin/Crud";

export default function Page() {
  return <Crud title="برندها" res="brands" fields={[
    { k: "name", l: "نام" }, { k: "slug", l: "Slug" },
    { k: "logo", l: "لوگو", t: "file" }, { k: "is_active", l: "فعال", t: "check" },
  ]} />;
}
