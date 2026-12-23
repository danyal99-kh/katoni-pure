"use client";

import type { ChangeEvent, InputHTMLAttributes } from "react";

export type NumericValue = string | number | null | undefined;

/** تبدیل ارقام فارسی/عربی به لاتین برای پردازش عددی امن. */
export function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
}

/** مقدار عددی را به رشته‌ی نمایشی Input تبدیل می‌کند؛ null/undefined خالی می‌ماند. */
export function toInputValue(value: NumericValue): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

/**
 * تبدیل ورودی کاربر به عدد صحیح.
 * - مقدار خالی -> null (هرگز به‌صورت خودکار صفر نمی‌شود)
 * - مقدار نامعتبر (شامل اعشار) -> NaN
 */
export function parseIntegerInput(value: NumericValue): number | null {
  if (value === null || value === undefined) return null;
  const raw = normalizeDigits(String(value)).trim();
  if (!raw) return null;
  if (!/^[+-]?\d+$/.test(raw)) return Number.NaN;
  return Number(raw);
}

type NumberInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange"
> & {
  value: NumericValue;
  onValueChange: (raw: string) => void;
  allowNegative?: boolean;
};

/**
 * کامپوننت مشترک فیلدهای عددی پنل مدیریت.
 * مقدار خالی را خالی نگه می‌دارد، صفر واقعی را «0» نمایش می‌دهد و تبدیل
 * ضمنی رشته خالی به صفر انجام نمی‌دهد.
 */
export default function NumberInput({
  value,
  onValueChange,
  allowNegative = false,
  className = "kp-admin-input",
  dir = "ltr",
  ...rest
}: NumberInputProps) {
  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const next = normalizeDigits(e.target.value);
    if (next === "") {
      onValueChange("");
      return;
    }
    const pattern = allowNegative ? /^-?\d*$/ : /^\d*$/;
    if (!pattern.test(next)) return;
    onValueChange(next);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode={allowNegative ? "decimal" : "numeric"}
      autoComplete="off"
      dir={dir}
      className={className}
      value={toInputValue(value)}
      onChange={handleChange}
    />
  );
}
