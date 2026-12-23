"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Pencil, Plus, Save, Trash2, X } from "lucide-react";
import api from "@/lib/api";
import { parseApiError } from "@/lib/api-errors";
import NumberInput, {
  parseIntegerInput,
  toInputValue,
  type NumericValue,
} from "./NumberInput";

export type Field = {
  k: string; l: string;
  t?: "text" | "number" | "textarea" | "check" | "select" | "file" | "datetime" | "password";
  o?: string | [string, string][]; // لیست ثابت یا نام منبع
  hide?: boolean; // در جدول نمایش داده نشود
  labelField?: string; // فیلد منبع برای نمایش در انتخاب‌گر (پیش‌فرض: name)
  def?: unknown; // مقدار پیش‌فرض هنگام ایجاد
  readOnly?: boolean; // فقط خواندنی (در ویرایش ارسال نمی‌شود)
  required?: boolean; // برای فیلدهای عددی الزامی هنگام ایجاد/ویرایش
};
type Props = { title: string; res: string; fields: Field[]; noCreate?: boolean; noDelete?: boolean };

type CrudRow = Record<string, unknown> & { id: number };
type CrudForm = Record<string, unknown> & { id?: number };

const box = "kp-admin-input";

const formatError = (e: unknown): string => {
  const apiError = parseApiError(e);
  const data = apiError.response?.data;
  const record =
    typeof data === "object" && data !== null
      ? (data as Record<string, unknown>)
      : null;
  const raw = record ? (record.error ?? record.detail ?? record) : data;
  if (raw == null) return apiError.message || "خطایی رخ داد.";
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw.join(" ");
  if (typeof raw === "object") {
    const parts = Object.entries(raw).flatMap(([key, value]) =>
      Array.isArray(value)
        ? value.map((v) => `${key}: ${String(v)}`)
        : [`${key}: ${String(value)}`]
    );
    return parts.join(" | ") || JSON.stringify(raw);
  }
  return String(raw);
};

const toLocalInput = (value: string): string => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const toISOStringOrInput = (value: unknown): unknown => {
  if (!value) return value ?? "";
  const d = new Date(String(value));
  if (Number.isNaN(d.getTime())) return value;
  return d.toISOString();
};

export default function Crud({ title, res, fields, noCreate, noDelete }: Props) {
  const [rows, setRows] = useState<CrudRow[]>([]);
  const [opts, setOpts] = useState<Record<string, [string, string][]>>({});
  const [form, setForm] = useState<CrudForm | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const fail = (e: unknown) => setError(formatError(e));
  const load = useCallback(async () => {
    try {
      const { data } = await api.get<{ results?: CrudRow[] } | CrudRow[]>(`/admin/${res}/`);
      const raw = Array.isArray(data) ? data : data.results;
      setRows(Array.isArray(raw) ? raw : []);
      for (const f of fields) {
        if (typeof f.o === "string") {
          const { data: optData } = await api.get<{ results?: Record<string, unknown>[] } | Record<string, unknown>[]>(`/admin/${f.o}/`);
          const items = Array.isArray(optData) ? optData : optData.results ?? [];
          const labelField = f.labelField ?? "name";
          setOpts((p) => ({
            ...p,
            [f.k]: items.map((r) => [
              String(r.id),
              String(r[labelField] ?? r.label ?? r.name ?? r.title ?? r.code ?? ""),
            ]),
          }));
        }
      }
    } catch (e) { fail(e); }
  }, [res, fields]);
  useEffect(() => { load(); }, [load]);

  const options = (f: Field) => (Array.isArray(f.o) ? f.o : opts[f.k] ?? []);

  const newForm = (): CrudForm => {
    const row: CrudForm = {};
    for (const f of fields) {
      if (f.t === "number") row[f.k] = "";
      else if (f.def !== undefined) row[f.k] = f.def;
      else if (f.t === "check") row[f.k] = f.k === "is_active" || f.k === "applies_to_all";
    }
    return row;
  };

  const save = async () => {
    if (!form) return;
    const body: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.readOnly) continue;
      const v = form[f.k];
      if (f.t === "file") { if (v instanceof File) body[f.k] = v; continue; }
      if (f.t === "password" && !v) continue;
      if (f.t === "check") body[f.k] = !!v;
      else if (f.t === "datetime") body[f.k] = toISOStringOrInput(v);
      else if (f.t === "number") {
        const parsed = parseIntegerInput(v as NumericValue);
        if (parsed === null) {
          if (f.required) {
            setError(`${f.l} الزامی است.`);
            return;
          }
          // در ویرایش، خالی بودن فیلد عددی اختیاری مطابق قرارداد API ارسال می‌شود
          // (برای فیلدهای nullable، null و برای بقیه مقدار پیش‌فرض بک‌اند اعمال می‌شود).
          if (form.id) body[f.k] = null;
          continue;
        }
        if (Number.isNaN(parsed)) {
          setError(`${f.l} باید عدد صحیح باشد.`);
          return;
        }
        if (parsed < 0) {
          setError(`${f.l} نمی‌تواند منفی باشد.`);
          return;
        }
        body[f.k] = parsed;
      } else if (f.t === "select" && (v === "" || v == null)) {
        if (form.id) body[f.k] = "";
      } else body[f.k] = v ?? "";
    }
    setBusy(true); setError("");
    let payload: Record<string, unknown> | FormData = body;
    let config = {};
    if (Object.values(body).some((v) => v instanceof File)) {
      const formData = new FormData();
      Object.entries(body).forEach(([k, v]) => {
        if (v instanceof File) formData.append(k, v);
        else if (typeof v === "string" || v instanceof Blob) formData.append(k, v);
        else formData.append(k, String(v ?? ""));
      });
      payload = formData;
      config = { headers: { "Content-Type": "multipart/form-data" } };
    }
    try {
      if (form.id) await api.patch(`/admin/${res}/${form.id}/`, payload, config);
      else await api.post(`/admin/${res}/`, payload, config);
      setForm(null); load();
    } catch (e: unknown) {
      fail(e);
    } finally { setBusy(false); }
  };

  const remove = async (id: number) => {
    if (!confirm("حذف شود؟")) return;
    setError("");
    try { await api.delete(`/admin/${res}/${id}/`); load(); } catch (e: unknown) { fail(e); }
  };

  const open = (row: CrudRow) => {
    const next: CrudForm = { ...row };
    fields.forEach((f) => {
      if (f.t === "datetime" && next[f.k]) next[f.k] = toLocalInput(String(next[f.k]));
      if (f.t === "number") next[f.k] = toInputValue(next[f.k] as NumericValue);
    });
    setError(""); setForm(next);
  };

  const cell = (row: CrudRow, f: Field) => {
    const v = row[f.k];
    if (f.t === "check") {
      return (
        <span className={`kp-admin-badge ${v ? "is-success" : "is-muted"}`}>
          {v ? "فعال" : "غیرفعال"}
        </span>
      );
    }
    if (f.t === "select") return options(f).find((o) => o[0] === String(v))?.[1] ?? "—";
    if (f.t === "file") {
      return typeof v === "string" && v ? (
        <Image src={v} alt="" width={48} height={48} unoptimized className="kp-admin-thumb" />
      ) : "—";
    }
    if (f.t === "datetime") return v ? new Date(String(v)).toLocaleString("fa-IR") : "—";
    if (v == null) return "";
    if (typeof v === "string" || typeof v === "number") return v;
    return String(v);
  };

  const cols = fields.filter((f) => !f.hide && f.t !== "password");

  return (
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">{title}</h1>
        </div>
        {!noCreate && (
          <button
            type="button"
            onClick={() => { setError(""); setForm(newForm()); }}
            className="kp-admin-btn kp-admin-btn-primary"
          >
            <Plus size={16} />
            جدید
          </button>
        )}
      </div>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      {form && (
        <div className="kp-admin-form">
          <div className="kp-admin-form-head">
            <h2 className="kp-admin-section-title">
              {form.id ? "ویرایش" : "ایجاد"} {title}
            </h2>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-icon"
              aria-label="بستن فرم"
            >
              <X size={18} />
            </button>
          </div>
          <div className="kp-admin-grid kp-admin-grid-2">
            {fields.map((f) => {
              const set = (v: unknown) => setForm((p) => (p ? { ...p, [f.k]: v } : p));
              const current = form[f.k];
              const isFile = typeof File !== "undefined" && current instanceof File;
              const existingUrl = typeof current === "string" ? current : "";
              const fileName = current instanceof File ? current.name : "";
              const displayValue =
                typeof current === "string" || typeof current === "number"
                  ? current
                  : current == null
                    ? ""
                    : String(current);
              return (
                <label
                  key={f.k}
                  className={`kp-admin-field ${f.t === "textarea" ? "kp-admin-col-span-2" : ""}`}
                >
                  <span className="kp-admin-label">
                    {f.l}{f.readOnly ? " (فقط خواندنی)" : ""}
                  </span>
                  {f.readOnly ? (
                    <input className={box} value={displayValue || "—"} disabled readOnly />
                  ) : f.t === "textarea" ? (
                    <textarea className={box} rows={3} value={displayValue} onChange={(e) => set(e.target.value)} />
                  ) : f.t === "select" ? (
                    <select className={box} value={displayValue} onChange={(e) => set(e.target.value)}>
                      <option value="">—</option>
                      {options(f)
                        .filter((o) => !(f.k === "parent" && form.id != null && o[0] === String(form.id)))
                        .map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  ) : f.t === "check" ? (
                    <span className="flex min-h-[42px] items-center gap-2">
                      <input
                        type="checkbox"
                        className="kp-admin-input"
                        checked={!!form[f.k]}
                        onChange={(e) => set(e.target.checked)}
                      />
                      <span className="kp-admin-hint">{form[f.k] ? "فعال" : "غیرفعال"}</span>
                    </span>
                  ) : f.t === "file" ? (
                    <div className="space-y-2">
                      {existingUrl && !isFile && (
                        <Image
                          src={existingUrl}
                          alt=""
                          width={80}
                          height={80}
                          unoptimized
                          className="kp-admin-thumb !h-20 !w-20"
                        />
                      )}
                      <input type="file" accept="image/*" className={box}
                        onChange={(e) => set(e.target.files?.[0])} />
                      {isFile && <span className="block text-[12px] text-[#4DA3FF]">{fileName}</span>}
                    </div>
                  ) : f.t === "number" ? (
                    <NumberInput
                      value={current as NumericValue}
                      onValueChange={set}
                      placeholder=""
                    />
                  ) : (
                    <input className={box}
                      dir={f.t === "datetime" ? "ltr" : undefined}
                      type={f.t === "datetime" ? "datetime-local" : f.t ?? "text"}
                      value={displayValue}
                      onChange={(e) => set(e.target.value)} />
                  )}
                </label>
              );
            })}
          </div>
          <div className="kp-admin-form-actions">
            <div className="kp-admin-form-buttons">
              <button
                type="button"
                disabled={busy}
                onClick={save}
                className="kp-admin-btn kp-admin-btn-primary"
              >
                <Save size={15} />
                {busy ? "در حال ذخیره..." : "ذخیره"}
              </button>
              <button
                type="button"
                onClick={() => setForm(null)}
                className="kp-admin-btn kp-admin-btn-ghost"
              >
                انصراف
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="kp-admin-card kp-admin-table-card">
        <div className="kp-admin-table-wrap">
          <table className="kp-admin-table">
            <thead>
              <tr>
                {cols.map((f) => <th key={f.k}>{f.l}</th>)}
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  {cols.map((f) => <td key={f.k}>{cell(r, f)}</td>)}
                  <td>
                    <div className="kp-admin-row-actions">
                      <button
                        type="button"
                        onClick={() => open(r)}
                        className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
                      >
                        <Pencil size={13} />
                        ویرایش
                      </button>
                      {!noDelete && (
                        <button
                          type="button"
                          onClick={() => remove(r.id)}
                          className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                        >
                          <Trash2 size={13} />
                          حذف
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={cols.length + 1}>
                    <div className="kp-admin-empty">هنوز موردی ثبت نشده است.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
