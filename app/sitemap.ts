import type { MetadataRoute } from "next";
import { websiteContentRepository } from "@/lib/content-repository/default-repository";
import { contentSitemapRoutes } from "@/lib/content-repository/routes";

import siteRoutes from "../team-web/routes.json";

const baseUrl = "https://sycszy.icu";
const locales = ["zh", "en"] as const;
const legacySections = ["team", "research", "live-feeds", "collaboration", "outputs", "tutorials", "algae", "news", "about", "contact", "privacy", "insights"];
const previewSections = [...new Set([...legacySections, ...Object.values(siteRoutes).filter(Boolean)])];
const legacyLastModified = new Date("2026-07-12");

export default function sitemap(): MetadataRoute.Sitemap {
  const published = process.env.TEAM_WEBSITE === "1";
  const sections = published ? Object.values(siteRoutes).filter(Boolean) : previewSections;
  const sectionEntries: MetadataRoute.Sitemap = locales.flatMap((locale) =>
    ["", ...sections].map((path) => ({
      url: `${baseUrl}/${locale}${path ? `/${path}` : ""}`,
      lastModified: Object.values(siteRoutes).includes(path) ? new Date("2026-12-26") : legacyLastModified,
      changeFrequency: path === "" ? "weekly" : "monthly",
      priority: path === "" ? 1 : 0.8,
      alternates: {
        languages: {
          "zh-CN": `${baseUrl}/zh${path ? `/${path}` : ""}`,
          en: `${baseUrl}/en${path ? `/${path}` : ""}`,
          "x-default": `${baseUrl}/zh${path ? `/${path}` : ""}`,
        },
      },
    })),
  );
  if (published) return sectionEntries;
  const detailEntries: MetadataRoute.Sitemap = contentSitemapRoutes(
    websiteContentRepository,
  ).map((route) => ({
    url: `${baseUrl}/${route.path}`,
    lastModified:
      route.source === "legacy" ? legacyLastModified : new Date(route.updatedAt),
    changeFrequency: "monthly",
    priority: 0.65,
    alternates: {
      languages: Object.fromEntries(
        Object.entries(route.alternates).map(([key, path]) => [
          key,
          `${baseUrl}${path}`,
        ]),
      ),
    },
  }));

  return [...sectionEntries, ...detailEntries];
}
