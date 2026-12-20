import { MetadataRoute } from "next";

const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://213.176.21.199";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: ["/"],
      disallow: [
        "/cart",
        "/checkout",
        "/account",
        "/wishlist",
        "/compare",
        "/payment/",
        "/api/",
        "/admin/",
        "/django-admin/",
      ],
    },
    sitemap: `${baseUrl.replace(/\/+$/, "")}/sitemap.xml`,
  };
}
