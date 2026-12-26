import { existsSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

import routes from "./team-web/routes.json";

// Only the Next release includes the generated site. The content workbench
// and its vinext preview can still render the underlying editorial records.
const publish = process.env.TEAM_PREVIEW !== "1" &&
  existsSync(join(process.cwd(), "public/team-web/zh/home.html"));
const sitePages = Object.entries(routes).map(([key, slug]) => ({
  source: "/:locale(zh|en)" + (slug ? "/" + slug : ""),
  destination: "/team-web/:locale/" + key + ".html",
}));
const retired: Record<string, string> = {
  "news/:path*": routes.team,
  "outputs/:path*": routes.overview,
  "algae/:path*": routes.collection,
  "contact/:path*": routes.collab,
  "about/:path*": routes.credits,
  "privacy/:path*": routes.privacy,
  "insights/:path*": routes.overview,
  "applications/:path*": routes.overview,
  "projects/:path*": routes.overview,
  "observations/:path*": routes.bloom,
  "team/:path+": routes.team,
  "live-feeds/:path+": routes.feeds,
  "collaboration/:path+": routes.collab,
  "tutorials/:path+": routes.learning,
  "research/microalgae": routes.micro,
  "research/macroalgae": routes.macro,
  "research/algal-blooms": routes.bloom,
  "research/live-feeds": routes.feeds,
};

const nextConfig: NextConfig = {
  typescript: {
    tsconfigPath: "./tsconfig.next.json",
  },
  env: { TEAM_WEBSITE: publish ? "1" : "0" },
  poweredByHeader: false,
  async redirects() {
    return publish ? Object.entries(retired).map(([from, to]) => ({
      source: "/:locale(zh|en)/" + from,
      destination: "/:locale/" + to,
      permanent: false,
    })) : [];
  },
  async rewrites() {
    return {
      beforeFiles: publish ? sitePages : [],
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
