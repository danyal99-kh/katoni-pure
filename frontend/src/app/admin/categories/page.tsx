"use client";
import Crud from "@/components/admin/Crud";

export default function Page() {
  return <Crud title="دسته‌بندی‌ها" res="categories" fields={[
    { k: "name", l: "نام" }, { k: "slug", l: "Slug" },
    { k: "description", l: "توضیحات", t: "textarea" },
    { k: "image", l: "تصویر دسته‌بندی", t: "file" },
    { k: "parent", l: "والد", t: "select", o: "categories" },
    { k: "sort_order", l: "ترتیب", t: "number" }, { k: "is_active", l: "فعال", t: "check" },
  ]} />;
}
