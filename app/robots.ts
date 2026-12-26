import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
    },
    sitemap: ["https://sycszy.icu/sitemap.xml", "https://sycszy.icu/toolbox/sitemap.xml"],
    host: "https://sycszy.icu",
  };
}
