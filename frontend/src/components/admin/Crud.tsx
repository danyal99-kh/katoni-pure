"use client";
import { useCallback, useEffect, useState } from "react";
import api from "@/lib/api";

export type Field = {
  k: string; l: string;
  t?: "text" | "number" | "textarea" | "check" | "select" | "file" | "datetime" | "password";
  o?: string | [string, string][]; // لیست ثابت یا نام منبع
  hide?: boolean; // در جدول نمایش داده نشود
  labelField?: string; // فیلد منبع برای نمایش در انتخاب‌گر (پیش‌فرض: name)
  def?: any; // مقدار پیش‌فرض هنگام ایجاد
  readOnly?: boolean; // فقط خواندنی (در ویرایش ارسال نمی‌شود)
};
type Props = { title: string; res: string; fields: Field[]; noCreate?: boolean; noDelete?: boolean };

const box = "w-full p-2 rounded bg-[#090D18] border border-[#263B61] text-sm";

const formatError = (e: any): string => {
  const data = e?.response?.data;
  const raw = data?.error ?? data?.detail ?? data;
  if (raw == null) return e?.message || "خطایی رخ داد.";
  if (typeof raw === "string") return raw;
  if (Array.isArray(raw)) return raw.join(" ");
  if (typeof raw === "object") {
    const parts = Object.entries(raw).flatMap(([key, value]) =>
      Array.isArray(value) ? value.map((v) => `${key}: ${v}`) : [`${key}: ${value}`]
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

const toISOStringOrInput = (value: any): any => {
  if (!value) return value ?? "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toISOString();
};

export default function Crud({ title, res, fields, noCreate, noDelete }: Props) {
  const [rows, setRows] = useState<any[]>([]);
  const [opts, setOpts] = useState<Record<string, [string, string][]>>({});
  const [form, setForm] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const fail = (e: any) => setError(formatError(e));
  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/admin/${res}/`);
      setRows(data.results ?? data);
      for (const f of fields) {
        if (typeof f.o === "string") {
          const { data: optData } = await api.get(`/admin/${f.o}/`);
          const items = optData.results ?? optData;
          const labelField = f.labelField ?? "name";
          setOpts((p) => ({ ...p, [f.k]: items.map((r: any) => [String(r.id), String(r[labelField] ?? r.label ?? r.name ?? r.title ?? r.code ?? "")]) }));
        }
      }
    } catch (e) { fail(e); }
  }, [res]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const options = (f: Field) => (Array.isArray(f.o) ? f.o : opts[f.k] ?? []);

  const newForm = () => {
    const row: Record<string, any> = {};
    for (const f of fields) {
      if (f.def !== undefined) row[f.k] = f.def;
      else if (f.t === "check") row[f.k] = f.k === "is_active" || f.k === "applies_to_all";
    }
    return row;
  };

  const save = async () => {
    setBusy(true); setError("");
    const body: any = {};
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
    let payload: any = body;
    let config = {};
    if (Object.values(body).some((v) => v instanceof File)) {
      payload = new FormData();
      Object.entries(body).forEach(([k, v]: any) => {
        if (v instanceof File) payload.append(k, v);
        else payload.append(k, v ?? "");
      });
      config = { headers: { "Content-Type": "multipart/form-data" } };
    }
    try {
      if (form.id) await api.patch(`/admin/${res}/${form.id}/`, payload, config);
      else await api.post(`/admin/${res}/`, payload, config);
      setForm(null); load();
    } catch (e: any) {
      fail(e);
    } finally { setBusy(false); }
  };

  const remove = async (id: number) => {
    if (!confirm("حذف شود؟")) return;
    setError("");
    try { await api.delete(`/admin/${res}/${id}/`); load(); } catch (e: any) { fail(e); }
  };

  const open = (row: any) => {
    const next = { ...row };
    fields.forEach((f) => {
      if (f.t === "datetime" && next[f.k]) next[f.k] = toLocalInput(next[f.k]);
    });
    setError(""); setForm(next);
  };

  const cell = (row: any, f: Field) => {
    const v = row[f.k];
    if (f.t === "check") return v ? "✓" : "✗";
    if (f.t === "select") return options(f).find((o) => o[0] === String(v))?.[1] ?? "—";
    if (f.t === "file") return v ? <img src={v} alt="" className="w-12 h-12 object-cover rounded" /> : "—";
    if (f.t === "datetime") return v ? new Date(v).toLocaleString("fa-IR") : "—";
    return v;
  };

  const cols = fields.filter((f) => !f.hide && f.t !== "password");

  return (
    <div className="space-y-4 mb-10">
      <div className="flex justify-between">
        <h1 className="text-xl font-bold">{title}</h1>
        {!noCreate && (
          <button onClick={() => { setError(""); setForm(newForm()); }}
            className="px-4 py-2 bg-[#4DA3FF] text-[#090D18] font-bold rounded">+ جدید</button>
          )}
      </div>
      {error && <p className="p-3 rounded bg-[#263B61]/30 text-sm text-right">{error}</p>}
      {form && (
        <div className="grid md:grid-cols-2 gap-3 p-4 bg-[#101B35] rounded-xl text-right">
          {fields.map((f) => {
            const set = (v: any) => setForm((p: any) => ({ ...p, [f.k]: v }));
            const isFile = typeof File !== "undefined" && form[f.k] instanceof File;
            const existingUrl = typeof form[f.k] === "string" ? form[f.k] : "";
            return (
              <label key={f.k} className="text-xs space-y-1">
                <span className="block">{f.l}{f.readOnly ? " (فقط خواندنی)" : ""}</span>
                {f.readOnly ? (
                  <input className={box} value={form[f.k] ?? "—"} disabled readOnly />
                ) : f.t === "textarea" ? (
                  <textarea className={box} rows={3} value={form[f.k] ?? ""} onChange={(e) => set(e.target.value)} />
                ) : f.t === "select" ? (
                  <select className={box} value={form[f.k] ?? ""} onChange={(e) => set(e.target.value)}>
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
                      <img src={existingUrl} alt="" className="w-20 h-20 object-cover rounded border border-[#263B61]" />
                    )}
                    <input type="file" accept="image/*" className={box}
                      onChange={(e) => set(e.target.files?.[0])} />
                    {isFile && <span className="block text-[#4DA3FF]">{form[f.k].name}</span>}
                  </div>
                ) : (
                  <input className={box}
                    type={f.t === "datetime" ? "datetime-local" : f.t ?? "text"}
                    value={form[f.k] ?? ""}
                    onChange={(e) => set(e.target.value)} />
                )}
              </label>
            );
          })}
          <div className="md:col-span-2 flex gap-2">
            <button disabled={busy} onClick={save} className="px-4 py-2 bg-[#4DA3FF] text-[#090D18] rounded font-bold">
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
              <tr key={r.id} className="border-t border-[#1B2944]">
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
