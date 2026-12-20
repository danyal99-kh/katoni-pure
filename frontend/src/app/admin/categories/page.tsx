"use client";
import Crud, { type Field } from "@/components/admin/Crud";

const FIELDS: Field[] = [
  { k: "name", l: "نام" }, { k: "slug", l: "Slug" },
  { k: "description", l: "توضیحات", t: "textarea" },
  { k: "image", l: "تصویر دسته‌بندی", t: "file" },
  { k: "parent", l: "والد", t: "select", o: "categories" },
  { k: "sort_order", l: "ترتیب", t: "number" }, { k: "is_active", l: "فعال", t: "check" },
];

export default function Page() {
  return <Crud title="دسته‌بندی‌ها" res="categories" fields={FIELDS} />;
}
