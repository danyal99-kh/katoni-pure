import type { Metadata } from "next";
import Storefront from "@/components/Storefront";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  let name = "جزئیات محصول";
  let description = "مشاهده مشخصات، رنگ‌ها، سایزها و قیمت محصول در فروشگاه کفش ورزشی KATONI PURE.";
  const backend = process.env.BACKEND_URL || "http://localhost:8000";
  try {
    let rawSlug = params.slug || "";
    try {
      rawSlug = decodeURIComponent(rawSlug);
    } catch {
      // اگر اسلاگ از قبل کدگذاری نشده باشد
    }
    const slug = encodeURIComponent(rawSlug);
    const res = await fetch(`${backend}/api/catalog/products/${slug}/`, {
      next: { revalidate: 60 },
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.name) name = data.name;
      if (data?.short_description) description = data.short_description;
      else if (data?.description) description = String(data.description).slice(0, 150);
    }
  } catch {
    // از عنوان پیش‌فرض استفاده می‌شود
  }
  let canonicalSlug = params.slug || "";
  try {
    canonicalSlug = decodeURIComponent(canonicalSlug);
  } catch {
    // ignore malformed encoding
  }
  return {
    title: `${name}`,
    description,
    alternates: { canonical: `/products/${encodeURIComponent(canonicalSlug)}` },
  };
}

export default function ProductPage() {
  return <Storefront />;
}
