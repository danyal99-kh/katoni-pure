import Link from "next/link";

export default function NotFound() {
  return (
    <main className="inner-page">
      <div className="empty-cart" style={{ marginTop: 80 }}>
        <h1>۴۰۴ — صفحه مورد نظر پیدا نشد</h1>
        <p>
          ممکن است آدرس صفحه تغییر کرده یا محصول مورد نظر دیگر در دسترس نباشد. از لینک‌های زیر
          می‌توانید ادامه خرید را دنبال کنید.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <Link href="/" className="primary-btn">
            صفحه اصلی
          </Link>
          <Link href="/shop" className="primary-btn">
            فروشگاه
          </Link>
          <Link href="/categories" className="primary-btn">
            دسته‌بندی‌ها
          </Link>
        </div>
      </div>
    </main>
  );
}
