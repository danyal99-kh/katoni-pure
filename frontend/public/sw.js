/**
 * Service Worker امن KATONI PURE
 *
 * فقط فایل‌های استاتیک تغییرناپذیر (build assets / فونت / آیکون) کش می‌شوند.
 * HTML، RSC payload، API، صفحات حساب/سبد/پرداخت و درخواست‌های دارای query هرگز
 * از کش پاسخ داده نمی‌شوند تا پس از هر Deploy نسخه قدیمی صفحه/چانک به کاربر
 * تحویل داده نشود (ریشه خطای «Failed to find Server Action» و چانک‌های قدیمی).
 */
const CACHE_VERSION = "katoni-pure-static-v2";
const STATIC_PREFIXES = [
  "/_next/static/",
  "/static/",
  "/fonts/",
  "/icons/",
  "/assets/",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_VERSION)
          .map((key) => caches.delete(key))
      )
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheableStaticRequest(request, url) {
  if (request.method !== "GET") return false;
  if (url.origin !== self.location.origin) return false;
  if (url.search) return false;
  if (
    url.pathname === "/manifest.json" ||
    url.pathname === "/favicon.svg" ||
    url.pathname.startsWith("/assets/logo")
  ) {
    return true;
  }
  return STATIC_PREFIXES.some(
    (prefix) =>
      url.pathname.startsWith(prefix) && url.pathname !== "/assets/"
  );
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // همه درخواست‌های ناوبری، RSC و API به‌صورت پیش‌فرض از شبکه می‌آیند.
  if (!isCacheableStaticRequest(request, url)) return;

  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response && response.status === 200 && response.type === "basic") {
        try {
          const cache = await caches.open(CACHE_VERSION);
          await cache.put(request, response.clone());
        } catch {
          // خطای ذخیره‌سازی کش نباید پاسخ شبکه را خراب کند.
        }
      }
      return response;
    })()
  );
});
