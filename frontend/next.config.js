/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  skipTrailingSlashRedirect: true,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "http", hostname: "localhost" },
    ],
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*/",
        destination: `${process.env.BACKEND_URL || "http://localhost:8000"}/api/:path*/`,
      },
      {
        source: "/api/:path*",
        destination: `${process.env.BACKEND_URL || "http://localhost:8000"}/api/:path*`,
      },
      {
        source: "/media/:path*",
        destination: `${process.env.BACKEND_URL || "http://localhost:8000"}/media/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
