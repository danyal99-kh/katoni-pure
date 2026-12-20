"use client";
import Crud, { type Field } from "@/components/admin/Crud";

const FIELDS: Field[] = [
  { k: "name", l: "نام" }, { k: "slug", l: "Slug" },
  { k: "logo", l: "لوگو", t: "file" }, { k: "is_active", l: "فعال", t: "check" },
];

export default function Page() {
  return <Crud title="برندها" res="brands" fields={FIELDS} />;
}
