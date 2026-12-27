"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  createAdminCategory,
  deleteAdminCategory,
  fetchAdminCategories,
  reorderAdminCategories,
  updateAdminCategory,
  type AdminCategory,
} from "@/lib/api/admin";
import { parseApiError } from "@/lib/api-errors";
import NumberInput, {
  parseIntegerInput,
  type NumericValue,
} from "@/components/admin/NumberInput";
import { resolveMediaUrl } from "@/lib/media";

type AdminCategoryNode = AdminCategory & { children: AdminCategoryNode[] };

type CategoryForm = {
  id?: number;
  name: string;
  slug: string;
  description: string;
  parent: string;
  is_active: boolean;
  sort_order: string;
  imageFile: File | null;
  remove_image: boolean;
  existingImage: string;
};

const box = "kp-admin-input";

function formatError(e: unknown): string {
  const apiError = parseApiError(e);
  const data = apiError.response?.data;
  const record =
    typeof data === "object" && data !== null ? (data as Record<string, unknown>) : null;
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
}

function buildCategoryTree(rows: AdminCategory[]): AdminCategoryNode[] {
  const byId = new Map<number, AdminCategoryNode>();
  rows.forEach((row) => {
    byId.set(row.id, { ...row, children: [] });
  });
  const roots: AdminCategoryNode[] = [];
  byId.forEach((node) => {
    const parent = node.parent != null ? byId.get(Number(node.parent)) : undefined;
    if (parent && parent.id !== node.id) parent.children.push(node);
    else roots.push(node);
  });
  const sortNodes = (nodes: AdminCategoryNode[]) => {
    nodes.sort(
      (a, b) =>
        (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0) ||
        a.name.localeCompare(b.name, "fa")
    );
    nodes.forEach((node) => sortNodes(node.children));
  };
  sortNodes(roots);
  return roots;
}

function flattenTree(
  nodes: AdminCategoryNode[],
  depth = 0
): Array<{ node: AdminCategoryNode; depth: number }> {
  const rows: Array<{ node: AdminCategoryNode; depth: number }> = [];
  nodes.forEach((node) => {
    rows.push({ node, depth });
    if (node.children.length > 0) {
      rows.push(...flattenTree(node.children, depth + 1));
    }
  });
  return rows;
}

function collectDescendantIds(node: AdminCategoryNode): Set<number> {
  const ids = new Set<number>();
  const walk = (current: AdminCategoryNode) => {
    current.children.forEach((child) => {
      ids.add(child.id);
      walk(child);
    });
  };
  walk(node);
  return ids;
}

function findNode(nodes: AdminCategoryNode[], id: number): AdminCategoryNode | null {
  for (const node of nodes) {
    if (node.id === id) return node;
    const found = findNode(node.children, id);
    if (found) return found;
  }
  return null;
}

export default function AdminCategoriesPage() {
  const [rows, setRows] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [form, setForm] = useState<CategoryForm | null>(null);
  const [dragId, setDragId] = useState<number | null>(null);
  const [dragOverId, setDragOverId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAdminCategories();
      setRows(data);
    } catch (e) {
      setError(formatError(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const fullTree = useMemo(() => buildCategoryTree(rows), [rows]);

  const siblingsMap = useMemo(() => {
    const map = new Map<number, AdminCategoryNode[]>();
    const walk = (nodes: AdminCategoryNode[]) => {
      nodes.forEach((node) => {
        map.set(node.id, nodes);
        if (node.children.length > 0) walk(node.children);
      });
    };
    walk(fullTree);
    return map;
  }, [fullTree]);

  const hasFilters = Boolean(query.trim()) || statusFilter !== "all";
  const canDrag = !hasFilters && !busy;

  const visibleTree = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q && statusFilter === "all") return fullTree;
    const matches = (node: AdminCategoryNode) => {
      const matchesQuery =
        !q || `${node.name} ${node.slug}`.toLowerCase().includes(q);
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "active" ? node.is_active : !node.is_active);
      return matchesQuery && matchesStatus;
    };
    const filterNodes = (nodes: AdminCategoryNode[]): AdminCategoryNode[] => {
      const result: AdminCategoryNode[] = [];
      nodes.forEach((node) => {
        const filteredChildren = filterNodes(node.children);
        if (!matches(node) && filteredChildren.length === 0) return;
        result.push({
          ...node,
          children: matches(node) ? node.children : filteredChildren,
        });
      });
      return result;
    };
    return filterNodes(fullTree);
  }, [fullTree, query, statusFilter]);

  const flatRows = useMemo(() => flattenTree(visibleTree), [visibleTree]);

  const parentOptions = useMemo(() => {
    const banned = new Set<number>();
    if (form?.id != null) {
      banned.add(form.id);
      const current = findNode(fullTree, form.id);
      if (current) collectDescendantIds(current).forEach((id) => banned.add(id));
    }
    return flattenTree(fullTree).filter(({ node }) => !banned.has(node.id));
  }, [fullTree, form?.id]);

  const startCreate = () => {
    const maxOrder = rows.reduce(
      (max, row) => Math.max(max, Number(row.sort_order) || 0),
      -1
    );
    setError("");
    setSuccess("");
    setForm({
      name: "",
      slug: "",
      description: "",
      parent: "",
      is_active: true,
      sort_order: String(maxOrder + 1),
      imageFile: null,
      remove_image: false,
      existingImage: "",
    });
  };

  const startEdit = (row: AdminCategory) => {
    setError("");
    setSuccess("");
    setForm({
      id: row.id,
      name: row.name || "",
      slug: row.slug || "",
      description: row.description || "",
      parent: row.parent != null ? String(row.parent) : "",
      is_active: row.is_active,
      sort_order: String(row.sort_order ?? 0),
      imageFile: null,
      remove_image: false,
      existingImage: row.image || "",
    });
  };

  const save = async () => {
    if (!form) return;
    const name = form.name.trim();
    if (!name) {
      setError("نام دسته‌بندی الزامی است.");
      return;
    }
    const sortOrder = parseIntegerInput(form.sort_order as NumericValue);
    if (sortOrder === null || Number.isNaN(sortOrder)) {
      setError("ترتیب نمایش باید عدد صحیح باشد.");
      return;
    }
    if (sortOrder < 0) {
      setError("ترتیب نمایش نمی‌تواند منفی باشد.");
      return;
    }
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const payload = {
        name,
        slug: form.slug.trim(),
        description: form.description,
        parent: form.parent ? Number(form.parent) : null,
        is_active: form.is_active,
        sort_order: sortOrder,
        image: form.imageFile,
        remove_image: form.remove_image && !form.imageFile,
      };
      if (form.id != null) {
        await updateAdminCategory(form.id, payload);
        setSuccess("دسته‌بندی با موفقیت ویرایش شد.");
      } else {
        await createAdminCategory(payload);
        setSuccess("دسته‌بندی جدید با موفقیت ایجاد شد.");
      }
      setForm(null);
      await load();
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row: AdminCategory) => {
    setError("");
    setSuccess("");
    if ((row.product_count || 0) > 0) {
      setError(
        `دسته‌بندی «${row.name}» دارای ${row.product_count} محصول است و بدون تعیین تکلیف محصولات قابل حذف نیست.`
      );
      return;
    }
    if ((row.children_count || 0) > 0) {
      setError(
        `دسته‌بندی «${row.name}» دارای ${row.children_count} زیردسته است؛ ابتدا زیردسته‌ها را جابه‌جا یا حذف کنید.`
      );
      return;
    }
    if (!confirm(`دسته‌بندی «${row.name}» حذف شود؟ این عملیات قابل بازگشت نیست.`)) return;
    setBusy(true);
    try {
      await deleteAdminCategory(row.id);
      setSuccess("دسته‌بندی حذف شد.");
      if (form?.id === row.id) setForm(null);
      await load();
    } catch (e) {
      setError(formatError(e));
    } finally {
      setBusy(false);
    }
  };

  const persistOrder = async (ordered: AdminCategoryNode[]) => {
    if (busy) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const items = ordered.map((node, index) => ({ id: node.id, sort_order: index }));
      const updated = await reorderAdminCategories(items);
      setRows(updated);
      setSuccess("ترتیب نمایش ذخیره شد.");
    } catch (e) {
      setError(formatError(e));
      await load();
    } finally {
      setBusy(false);
    }
  };

  const moveNode = (node: AdminCategoryNode, delta: number) => {
    const siblings = siblingsMap.get(node.id);
    if (!siblings) return;
    const index = siblings.findIndex((item) => item.id === node.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= siblings.length) return;
    const next = [...siblings];
    [next[index], next[target]] = [next[target], next[index]];
    persistOrder(next);
  };

  const handleDrop = (target: AdminCategoryNode) => {
    if (!canDrag || dragId == null) return;
    const targetSiblings = siblingsMap.get(target.id);
    const dragSiblings = siblingsMap.get(dragId);
    if (!targetSiblings || !dragSiblings || targetSiblings !== dragSiblings) {
      setDragId(null);
      setDragOverId(null);
      return;
    }
    const from = targetSiblings.findIndex((item) => item.id === dragId);
    const to = targetSiblings.findIndex((item) => item.id === target.id);
    if (from < 0 || to < 0 || from === to) {
      setDragId(null);
      setDragOverId(null);
      return;
    }
    const next = [...targetSiblings];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setDragId(null);
    setDragOverId(null);
    persistOrder(next);
  };

  const stats = useMemo(
    () => ({
      total: rows.length,
      active: rows.filter((row) => row.is_active).length,
      inactive: rows.filter((row) => !row.is_active).length,
    }),
    [rows]
  );

  return (
    <div className="kp-admin-page">
      <div className="kp-admin-page-header">
        <div>
          <h1 className="kp-admin-title">دسته‌بندی‌ها</h1>
          <p className="kp-admin-subtitle">
            ایجاد، ویرایش، فعال/غیرفعال‌سازی، حذف ایمن و تغییر ترتیب نمایش دسته‌بندی‌ها.
            تغییرات بلافاصله در فروشگاه اعمال می‌شود.
          </p>
        </div>
        <button
          type="button"
          onClick={startCreate}
          className="kp-admin-btn kp-admin-btn-primary"
        >
          <Plus size={16} />
          دسته‌بندی جدید
        </button>
      </div>

      {error && (
        <div className="kp-admin-alert kp-admin-alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="kp-admin-alert kp-admin-alert-success" role="status">
          <span>{success}</span>
        </div>
      )}

      {form && (
        <div className="kp-admin-form">
          <div className="kp-admin-form-head">
            <h2 className="kp-admin-section-title">
              {form.id ? "ویرایش دسته‌بندی" : "ایجاد دسته‌بندی"}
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
            <label className="kp-admin-field">
              <span className="kp-admin-label">نام دسته‌بندی *</span>
              <input
                className={box}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="مثلاً کفش بسکتبال"
              />
            </label>
            <label className="kp-admin-field">
              <span className="kp-admin-label">نامک (Slug)</span>
              <input
                className={box}
                dir="ltr"
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                placeholder="در صورت خالی بودن خودکار ساخته می‌شود"
              />
            </label>
            <label className="kp-admin-field kp-admin-col-span-2">
              <span className="kp-admin-label">توضیحات</span>
              <textarea
                className={box}
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="توضیح کوتاه دسته‌بندی که در کارت و صفحه دسته نمایش داده می‌شود"
              />
            </label>
            <label className="kp-admin-field">
              <span className="kp-admin-label">دسته‌بندی والد</span>
              <select
                className={box}
                value={form.parent}
                onChange={(e) => setForm({ ...form, parent: e.target.value })}
              >
                <option value="">— بدون والد (سطح اصلی) —</option>
                {parentOptions.map(({ node, depth }) => (
                  <option key={node.id} value={String(node.id)}>
                    {`${"— ".repeat(depth)}${node.name}${node.is_active ? "" : " (غیرفعال)"}`}
                  </option>
                ))}
              </select>
            </label>
            <label className="kp-admin-field">
              <span className="kp-admin-label">ترتیب نمایش</span>
              <NumberInput
                value={form.sort_order}
                onValueChange={(value) => setForm({ ...form, sort_order: String(value ?? "") })}
                placeholder="۰"
              />
            </label>
            <div className="kp-admin-field">
              <span className="kp-admin-label">تصویر دسته‌بندی</span>
              <div className="kp-admin-cat-form-image">
                {form.existingImage && !form.imageFile && !form.remove_image && (
                  <Image
                    src={resolveMediaUrl(form.existingImage)}
                    alt=""
                    width={64}
                    height={64}
                    unoptimized
                  />
                )}
                <input
                  type="file"
                  accept="image/*"
                  className={box}
                  onChange={(e) =>
                    setForm({ ...form, imageFile: e.target.files?.[0] ?? null })
                  }
                />
                {form.imageFile && (
                  <span className="kp-admin-cat-hint">فایل انتخابی: {form.imageFile.name}</span>
                )}
              </div>
              {form.existingImage && !form.imageFile && (
                <label className="flex items-center gap-2 text-[12px] text-[#C8D2E1]">
                  <input
                    type="checkbox"
                    checked={form.remove_image}
                    onChange={(e) =>
                      setForm({ ...form, remove_image: e.target.checked })
                    }
                  />
                  حذف تصویر فعلی
                </label>
              )}
            </div>
            <div className="kp-admin-field">
              <span className="kp-admin-label">وضعیت</span>
              <span className="flex min-h-[42px] items-center gap-2">
                <input
                  type="checkbox"
                  className="kp-admin-input"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                />
                <span className="kp-admin-hint">
                  {form.is_active ? "فعال (نمایش در فروشگاه)" : "غیرفعال (مخفی در فروشگاه)"}
                </span>
              </span>
            </div>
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
        <div style={{ padding: "14px 16px" }}>
          <div className="kp-admin-cat-toolbar">
            <input
              className={box}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="جستجو بر اساس نام یا نامک..."
              aria-label="جستجوی دسته‌بندی"
            />
            <select
              className={box}
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | "active" | "inactive")
              }
              aria-label="فیلتر وضعیت"
            >
              <option value="all">همه ({stats.total.toLocaleString("fa-IR")})</option>
              <option value="active">فعال ({stats.active.toLocaleString("fa-IR")})</option>
              <option value="inactive">غیرفعال ({stats.inactive.toLocaleString("fa-IR")})</option>
            </select>
          </div>
          <p className="kp-admin-cat-hint" style={{ marginTop: 10 }}>
            برای تغییر ترتیب، ردیف‌ها را با دستهٔ نقطه‌چین بکشید و رها کنید یا از دکمه‌های
            بالا/پایین استفاده کنید. جابه‌جایی فقط میان دسته‌های هم‌سطح (والد یکسان) انجام
            می‌شود. هنگام جستجو یا فیلتر، تغییر ترتیب غیرفعال است.
          </p>
        </div>
        <div className="kp-admin-table-wrap">
          <table className="kp-admin-table kp-admin-cat-table">
            <thead>
              <tr>
                <th style={{ width: 44 }}>ترتیب</th>
                <th style={{ width: 64 }}>تصویر</th>
                <th>نام دسته‌بندی</th>
                <th>نامک</th>
                <th>محصولات</th>
                <th>وضعیت</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>
                    <div className="kp-admin-empty">در حال بارگذاری دسته‌بندی‌ها...</div>
                  </td>
                </tr>
              ) : flatRows.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="kp-admin-empty">
                      {rows.length === 0
                        ? "هنوز دسته‌بندی‌ای ثبت نشده است."
                        : "دسته‌بندی‌ای با این فیلتر پیدا نشد."}
                    </div>
                  </td>
                </tr>
              ) : (
                flatRows.map(({ node, depth }) => {
                  const image = resolveMediaUrl(node.image);
                  const siblings = siblingsMap.get(node.id) || [];
                  const index = siblings.findIndex((item) => item.id === node.id);
                  const canMove = canDrag && depth >= 0;
                  const rowClass = [
                    "kp-admin-cat-row",
                    dragId === node.id ? "is-dragging" : "",
                    dragOverId === node.id && dragId !== node.id ? "is-drag-over" : "",
                    node.is_active ? "" : "is-inactive",
                  ]
                    .filter(Boolean)
                    .join(" ");
                  return (
                    <tr
                      key={node.id}
                      className={rowClass}
                      draggable={canDrag}
                      onDragStart={(e) => {
                        if (!canDrag) {
                          e.preventDefault();
                          return;
                        }
                        setDragId(node.id);
                        e.dataTransfer.effectAllowed = "move";
                        try {
                          e.dataTransfer.setData("text/plain", String(node.id));
                        } catch {
                          /* ignore */
                        }
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setDragOverId(null);
                      }}
                      onDragOver={(e) => {
                        if (!canDrag || dragId == null) return;
                        if (siblingsMap.get(dragId) !== siblingsMap.get(node.id)) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragOverId !== node.id) setDragOverId(node.id);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDrop(node);
                      }}
                    >
                      <td>
                        <div className="kp-admin-cat-move">
                          <button
                            type="button"
                            className="kp-admin-cat-drag"
                            disabled={!canMove}
                            title="برای جابه‌جایی بکشید"
                            aria-label="جابه‌جایی با کشیدن"
                          >
                            <GripVertical size={15} />
                          </button>
                        </div>
                      </td>
                      <td>
                        {image ? (
                          <Image
                            src={image}
                            alt={node.name}
                            width={42}
                            height={42}
                            unoptimized
                            className="kp-admin-cat-thumb"
                          />
                        ) : (
                          <span className="kp-admin-cat-thumb-fallback" aria-hidden="true">
                            {String(node.name || "").trim().slice(0, 1) || "—"}
                          </span>
                        )}
                      </td>
                      <td>
                        <div
                          className="kp-admin-cat-indent"
                          style={{ paddingInlineStart: depth * 18 }}
                        >
                          {depth > 0 && <span aria-hidden="true">↳</span>}
                          <div className="kp-admin-cat-name">
                            <strong>{node.name}</strong>
                            {(node.children_count || 0) > 0 && (
                              <small>
                                {(node.children_count || 0).toLocaleString("fa-IR")} زیردسته
                              </small>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <span dir="ltr" style={{ fontSize: 12, color: "var(--kp-muted)" }}>
                          {node.slug}
                        </span>
                      </td>
                      <td>
                        <span className="kp-admin-badge is-info">
                          {(node.product_count || 0).toLocaleString("fa-IR")} محصول
                        </span>
                      </td>
                      <td>
                        <span
                          className={`kp-admin-badge ${
                            node.is_active ? "is-success" : "is-muted"
                          }`}
                        >
                          {node.is_active ? "فعال" : "غیرفعال"}
                        </span>
                      </td>
                      <td>
                        <div className="kp-admin-row-actions">
                          <button
                            type="button"
                            className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm kp-admin-btn-icon"
                            disabled={!canMove || index <= 0}
                            onClick={() => moveNode(node, -1)}
                            title="انتقال به بالا"
                            aria-label="انتقال به بالا"
                          >
                            <ArrowUp size={14} />
                          </button>
                          <button
                            type="button"
                            className="kp-admin-btn kp-admin-btn-ghost kp-admin-btn-sm kp-admin-btn-icon"
                            disabled={!canMove || index < 0 || index >= siblings.length - 1}
                            onClick={() => moveNode(node, 1)}
                            title="انتقال به پایین"
                            aria-label="انتقال به پایین"
                          >
                            <ArrowDown size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(node)}
                            className="kp-admin-btn kp-admin-btn-outline kp-admin-btn-sm"
                          >
                            <Pencil size={13} />
                            ویرایش
                          </button>
                          <button
                            type="button"
                            onClick={() => remove(node)}
                            disabled={busy}
                            className="kp-admin-btn kp-admin-btn-danger kp-admin-btn-sm"
                            title={
                              (node.product_count || 0) > 0
                                ? "این دسته‌بندی محصول دارد و قابل حذف نیست"
                                : "حذف دسته‌بندی"
                            }
                          >
                            <Trash2 size={13} />
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
