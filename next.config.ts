import type { NextConfig } from "next";

import routes from "./team-web/routes.json";

// Leave existing phone/tablet entry points in the App Router. Only
// the exact desktop routes below are eligible, never article slugs.
const legacyPages = new Set(["home", "team", "overview", "learning", "collab", "feeds"]);
const mobileAgent = ".*(?:Android|android|Mobile|mobile|iPhone|iPad|iPod|IEMobile|Windows Phone).*";
const desktopPages = Object.entries(routes).map(([key, slug]) => ({
  source: "/:locale(zh|en)" + (slug ? "/" + slug : ""),
  destination: "/team-web/:locale/" + key + ".html",
  ...(legacyPages.has(key) ? {
    has: [{ type: "header" as const, key: "user-agent", value: ".+" }],
    missing: [{ type: "header" as const, key: "user-agent", value: mobileAgent }],
  } : {}),
}));

const nextConfig: NextConfig = {
  typescript: {
    tsconfigPath: "./tsconfig.next.json",
  },
  poweredByHeader: false,
  async rewrites() {
    return {
      beforeFiles: desktopPages,
      afterFiles: [
        {
          source: "/:indexNowKey([A-Za-z0-9-]{8,128}).txt",
          destination: "/indexnow-key/:indexNowKey",
        },
      ],
      fallback: [],
    };
  },
  async headers() {
    return [
      ...desktopPages.filter(rule => rule.missing).map(({ source }) => ({
        source,
        headers: [{ key: "Vary", value: "User-Agent" }],
      })),
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
