"use client";
import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import api from "@/lib/api";
import { parseApiError } from "@/lib/api-errors";

export type Field = {
  k: string; l: string;
  t?: "text" | "number" | "textarea" | "check" | "select" | "file" | "datetime" | "password";
  o?: string | [string, string][]; // لیست ثابت یا نام منبع
  hide?: boolean; // در جدول نمایش داده نشود
  labelField?: string; // فیلد منبع برای نمایش در انتخاب‌گر (پیش‌فرض: name)
  def?: unknown; // مقدار پیش‌فرض هنگام ایجاد
  readOnly?: boolean; // فقط خواندنی (در ویرایش ارسال نمی‌شود)
};
type Props = { title: string; res: string; fields: Field[]; noCreate?: boolean; noDelete?: boolean };

type CrudRow = Record<string, unknown> & { id: number };
type CrudForm = Record<string, unknown> & { id?: number };

const box = "w-full p-2 rounded bg-[#1D2430] border border-[#44536D] text-sm";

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
      if (f.def !== undefined) row[f.k] = f.def;
      else if (f.t === "check") row[f.k] = f.k === "is_active" || f.k === "applies_to_all";
    }
    return row;
  };

  const save = async () => {
    if (!form) return;
    setBusy(true); setError("");
    const body: Record<string, unknown> = {};
    for (const f of fields) {
      if (f.readOnly) continue;
      const v = form[f.k];
      if (f.t === "file") { if (v instanceof File) body[f.k] = v; continue; }
      if (f.t === "password" && !v) continue;
      if (f.t === "check") body[f.k] = !!v;
      else if (f.t === "datetime") body[f.k] = toISOStringOrInput(v);
      else if ((f.t === "number" || f.t === "select") && (v === "" || v == null)) {
        if (form.id) body[f.k] = f.t === "number" ? null : "";
      } else body[f.k] = v ?? "";
    }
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
    });
    setError(""); setForm(next);
  };

  const cell = (row: CrudRow, f: Field) => {
    const v = row[f.k];
    if (f.t === "check") return v ? "✓" : "✗";
    if (f.t === "select") return options(f).find((o) => o[0] === String(v))?.[1] ?? "—";
    if (f.t === "file") {
      return typeof v === "string" && v ? (
        <Image src={v} alt="" width={48} height={48} unoptimized className="w-12 h-12 object-cover rounded" />
      ) : "—";
    }
    if (f.t === "datetime") return v ? new Date(String(v)).toLocaleString("fa-IR") : "—";
    if (v == null) return "";
    if (typeof v === "string" || typeof v === "number") return v;
    return String(v);
  };

  const cols = fields.filter((f) => !f.hide && f.t !== "password");

  return (
    <div className="space-y-4 mb-10">
      <div className="flex justify-between">
        <h1 className="text-xl font-bold">{title}</h1>
        {!noCreate && (
          <button onClick={() => { setError(""); setForm(newForm()); }}
            className="px-4 py-2 bg-[#4DA3FF] text-[#0F1724] font-bold rounded">+ جدید</button>
          )}
      </div>
      {error && <p className="p-3 rounded bg-[#44536D]/30 text-sm text-right">{error}</p>}
      {form && (
        <div className="grid md:grid-cols-2 gap-3 p-4 bg-[#2B3544] rounded-xl text-right">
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
              <label key={f.k} className="text-xs space-y-1">
                <span className="block">{f.l}{f.readOnly ? " (فقط خواندنی)" : ""}</span>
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
                  <input type="checkbox" checked={!!form[f.k]} onChange={(e) => set(e.target.checked)} />
                ) : f.t === "file" ? (
                  <div className="space-y-2">
                    {existingUrl && !isFile && (
                      <Image src={existingUrl} alt="" width={80} height={80} unoptimized className="w-20 h-20 object-cover rounded border border-[#44536D]" />
                    )}
                    <input type="file" accept="image/*" className={box}
                      onChange={(e) => set(e.target.files?.[0])} />
                    {isFile && <span className="block text-[#4DA3FF]">{fileName}</span>}
                  </div>
                ) : (
                  <input className={box}
                    type={f.t === "datetime" ? "datetime-local" : f.t ?? "text"}
                    value={displayValue}
                    onChange={(e) => set(e.target.value)} />
                )}
              </label>
            );
          })}
          <div className="md:col-span-2 flex gap-2">
            <button disabled={busy} onClick={save} className="px-4 py-2 bg-[#4DA3FF] text-[#0F1724] rounded font-bold">
              {busy ? "در حال ذخیره..." : "ذخیره"}
            </button>
            <button onClick={() => setForm(null)} className="px-4 py-2 border rounded">انصراف</button>
          </div>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-right">
          <thead><tr>{cols.map((f) => <th key={f.k} className="p-2">{f.l}</th>)}<th>عملیات</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-[#3C4A60]">
                {cols.map((f) => <td key={f.k} className="p-2">{cell(r, f)}</td>)}
                <td className="whitespace-nowrap">
                  <button onClick={() => open(r)} className="p-2 text-[#4DA3FF]">ویرایش</button>
                  {!noDelete && <button onClick={() => remove(r.id)} className="p-2 text-red-400">حذف</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
