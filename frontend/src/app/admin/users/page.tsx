"use client";
import Crud, { type Field } from "@/components/admin/Crud";

const FIELDS: Field[] = [
  { k: "mobile", l: "موبایل" }, { k: "first_name", l: "نام" }, { k: "last_name", l: "نام خانوادگی" },
  { k: "email", l: "ایمیل" }, { k: "password", l: "رمز (حداقل ۸)", t: "password" },
  { k: "is_staff", l: "مدیر", t: "check" }, { k: "is_active", l: "فعال", t: "check" },
];

export default function Page() {
  return <Crud title="کاربران" res="users" fields={FIELDS} />;
}
