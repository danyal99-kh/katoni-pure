"use client";
import Crud, { type Field } from "@/components/admin/Crud";

const FIELDS: Field[] = [
  { k: "code", l: "کد" },
  { k: "type", l: "نوع", t: "select", o: [["percentage", "درصدی"], ["fixed", "مبلغ ثابت"]], def: "percentage" },
  { k: "value", l: "مقدار", t: "number", required: true },
  { k: "min_order_amount", l: "حداقل مبلغ خرید", t: "number" },
  { k: "starts_at", l: "شروع", t: "datetime" }, { k: "ends_at", l: "پایان", t: "datetime" },
  { k: "max_uses", l: "حداکثر استفاده", t: "number" },
  { k: "max_uses_per_user", l: "حد استفاده هر کاربر", t: "number" },
  { k: "used_count", l: "تعداد استفاده شده", t: "number", readOnly: true },
  { k: "is_active", l: "فعال", t: "check" },
  { k: "applies_to_all", l: "اعمال به همه محصولات", t: "check" },
];

export default function Page() {
  return <Crud title="کدهای تخفیف" res="discounts" fields={FIELDS} />;
}
