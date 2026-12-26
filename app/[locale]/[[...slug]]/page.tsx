import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/SiteShell";
import { StructuredContentPage } from "@/components/StructuredContentPage";
import { CollaborationPage } from "@/components/CollaborationPages";
import { LiveFeedDetail, LiveFeedsPage } from "@/components/LiveFeedsPages";
import { AlgalBloomsPage } from "@/components/ResearchCapabilityPages";
import {
  AboutPage,
  AlgaeDetail,
  AlgaeLibrary,
  ContactPage,
  HomePage,
  LegacyDetail,
  LegacyIndex,
  NewsPage,
  OutputsPage,
  PrivacyPage,
  ResearchDetail,
  ResearchPage,
  TeamPage,
  TutorialDetail,
  TutorialsPage,
} from "@/components/SitePages";
import { websiteContentRepository } from "@/lib/content-repository/default-repository";
import {
  contentLanguageSwitchHref,
  contentRouteAlternates,
  contentRouteStaticParams,
  findContentRoute,
  getContentRouteRecord,
} from "@/lib/content-repository/routes";
import type { PublicRecord } from "@/lib/content-repository/types";
import type { LiveFeedEntry } from "@/lib/live-feeds-data";
import {
  applications,
  projects,
  text,
  type AlgaeEntry,
  type ArticleEntry,
  type FeatureEntry,
  type Locale,
  type LocalizedText,
} from "@/lib/site-data";
import type { ResearchArea, TutorialEntry } from "@/lib/team-data";

type PageProps = {
  params: Promise<{ locale: string; slug?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type RouteMeta = {
  title: string | LocalizedText;
  description: string | LocalizedText;
};

const homeMeta: RouteMeta = {
  title: {
    zh: "广东海洋大学藻类团队｜微藻、大型海藻与实验教学",
    en: "Algae Research Team | Guangdong Ocean University",
  },
  description: {
    zh: "广东海洋大学藻类团队围绕微藻培养调控、大型海藻资源利用、活性物质开发、水产养殖应用及本科生实验训练开展研究与教学。",
    en: "Research on microalgae, macroalgae, algal biotechnology, aquaculture applications, and undergraduate laboratory training at Guangdong Ocean University.",
  },
};

const routeMeta: Record<string, RouteMeta> = {
  team: {
    title: { zh: "团队概况｜广东海洋大学藻类团队", en: "Team | Algae Research Team" },
    description: { zh: "了解广东海洋大学藻类团队的研究定位、科研训练理念与信息更新状态。", en: "Learn about the team’s research positioning, training principles, and content status." },
  },
  research: {
    title: { zh: "研究方向｜微藻与大型海藻", en: "Research | Microalgae and Macroalgae" },
    description: { zh: "了解微藻培养调控、大型海藻资源、活性物质与水产养殖应用等研究方向。", en: "Explore research interests in microalgae, macroalgae, bioactive compounds, and aquaculture applications." },
  },
  "live-feeds": {
    title: { zh: "生物饵料与浮游动物｜广东海洋大学藻类团队", en: "Live Feeds & Zooplankton | Algae Research Team" },
    description: {
      zh: "介绍团队在轮虫、桡足类、枝角类、微藻饵料、浮游动物培养及水产苗种应用方面的研究与实验教学。",
      en: "Research and laboratory training on rotifers, copepods, cladocerans, microalgal diets, zooplankton culture, and aquaculture live-feed applications.",
    },
  },
  collaboration: {
    title: { zh: "合作与交流｜广东海洋大学藻类团队", en: "Collaboration | Algae Research Team" },
    description: {
      zh: "了解微藻、大型海藻、生物饵料、近岸藻华、水产养殖及自动化与培训等潜在合作方向与沟通准备要求。",
      en: "Explore potential collaboration in microalgae, macroalgae, live feeds, coastal algal blooms, aquaculture, automation, and training, with enquiry preparation guidance.",
    },
  },
  outputs: {
    title: { zh: "科研成果｜广东海洋大学藻类团队", en: "Outputs | Algae Research Team" },
    description: { zh: "论文、专利、科研项目与学生科研信息将在团队核实后更新。", en: "Publications, patents, research projects, and student research will be added after team verification." },
  },
  tutorials: {
    title: { zh: "仪器教程｜实验学习资源", en: "Tutorials | Laboratory Learning Resources" },
    description: { zh: "面向本科生的仪器认知和实验学习入口，具体流程经实验室审核后发布。", en: "Instrument literacy and laboratory learning resources for undergraduates, with procedures published after review." },
  },
  algae: {
    title: { zh: "藻类图鉴｜藻境 Algae Atlas", en: "Algae Atlas | Research Organisms" },
    description: { zh: "认识代表性微藻、大型海藻及其环境、形态与研究关注。", en: "Meet representative microalgae and macroalgae through habitat, form, and research interest." },
  },
  news: {
    title: { zh: "团队动态｜广东海洋大学藻类团队", en: "Team News | Algae Research Team" },
    description: { zh: "团队动态将在内部确认后更新，并提供公共联系信息入口。", en: "Team-confirmed news and access to public contact information." },
  },
  contact: {
    title: { zh: "联系｜广东海洋大学藻类团队", en: "Contact | Algae Research Team" },
    description: { zh: "广东海洋大学藻类团队公共联系信息与更新状态。", en: "Public contact information and availability status for the Algae Research Team." },
  },
  about: {
    title: { zh: "关于网站｜广东海洋大学藻类团队", en: "About | Algae Research Team" },
    description: { zh: "了解团队网站、藻境公众图鉴、内容审核原则与图片来源。", en: "About the team website, public Algae Atlas, review principles, and image credits." },
  },
  privacy: {
    title: { zh: "隐私说明｜广东海洋大学藻类团队", en: "Privacy | Algae Research Team" },
    description: { zh: "网站基础访问数据、外部链接与敏感信息处理说明。", en: "Information about basic access data, external links, and handling of secrets." },
  },
  insights: {
    title: { zh: "科普与观察｜藻境 Algae Atlas", en: "Public Insights | Algae Atlas" },
    description: { zh: "面向公众的藻类基础阅读与示例观察框架。", en: "Public introductions to algae and sample observation frameworks." },
  },
  applications: {
    title: { zh: "公众背景资料｜藻类技术", en: "Public Background | Algal Technologies" },
    description: { zh: "面向公众的藻类培养与应用背景资料。", en: "Public background material on algal cultivation and applications." },
  },
  projects: {
    title: { zh: "示例观察框架｜藻境", en: "Sample Observation Frameworks | Algae Atlas" },
    description: { zh: "不代表团队项目或成果的公众示例观察框架。", en: "Public sample observation frameworks that are not team projects or outputs." },
  },
};

function validLocale(value: string): value is Locale {
  return value === "zh" || value === "en";
}

function localized(value: string | LocalizedText, locale: Locale) {
  return typeof value === "string" ? value : text(value, locale);
}

function legacyDetailMeta(
  section: string | undefined,
  id: string | undefined,
  locale: Locale,
): RouteMeta | null {
  if (!section || !id || (section !== "applications" && section !== "projects")) {
    return null;
  }
  const entries = section === "applications" ? applications : projects;
  const entry = entries.find((item) => item.id === id);
  return entry ? { title: text(entry.title, locale), description: text(entry.summary, locale) } : null;
}

function legacyPayload<T>(record: PublicRecord): T | null {
  return record.source === "legacy" && record.legacyData
    ? (record.legacyData as T)
    : null;
}

function renderContentDetail(record: PublicRecord, locale: Locale): React.ReactNode {
  if (record.source === "records") return <StructuredContentPage record={record} />;
  if (record.type === "research-profile" && record.id === "algal-blooms") {
    return <AlgalBloomsPage locale={locale} />;
  }
  if (record.type === "research-profile") {
    const area = legacyPayload<ResearchArea>(record);
    return area ? <ResearchDetail locale={locale} area={area} /> : null;
  }
  if (record.type === "live-feed-profile") {
    const entry = legacyPayload<LiveFeedEntry>(record);
    return entry ? <LiveFeedDetail locale={locale} entry={entry} /> : null;
  }
  if (record.type === "learning-resource") {
    const entry = legacyPayload<TutorialEntry>(record);
    return entry ? <TutorialDetail locale={locale} entry={entry} /> : null;
  }
  if (record.type === "algae-profile") {
    const entry = legacyPayload<AlgaeEntry>(record);
    return entry ? <AlgaeDetail locale={locale} entry={entry} /> : null;
  }
  if (record.type === "science-article") {
    const entry = legacyPayload<FeatureEntry | ArticleEntry>(record);
    return entry ? <LegacyDetail locale={locale} entry={entry} /> : null;
  }
  return null;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  if (process.env.TEAM_WEBSITE === "1") return {};
  const { locale: rawLocale, slug = [] } = await params;
  if (!validLocale(rawLocale)) return {};
  const locale = rawLocale;
  const [section, id] = slug;
  const contentRoute = findContentRoute(websiteContentRepository, section, id);
  const contentRecord = contentRoute
    ? getContentRouteRecord(websiteContentRepository, section, id, locale)
    : null;
  if (contentRoute && !contentRecord) return {};
  const meta = contentRecord
    ? {
        title: contentRecord.content.seoTitle ?? contentRecord.content.title,
        description: contentRecord.content.summary,
      }
    : legacyDetailMeta(section, id, locale) ??
      (section ? routeMeta[section] : homeMeta) ??
      homeMeta;
  const title = localized(meta.title, locale);
  const description = localized(meta.description, locale);
  const suffix = slug.length ? `/${slug.join("/")}` : "";
  const url = `/${locale}${suffix}`;
  const useAlgaeSocialImage = section !== "live-feeds";
  const contentAlternates = contentRoute
    ? contentRouteAlternates(contentRoute, locale)
    : null;

  return {
    title: { absolute: title },
    description,
    alternates: contentAlternates ?? {
        canonical: url,
        languages: { "zh-CN": `/zh${suffix}`, en: `/en${suffix}`, "x-default": `/zh${suffix}` },
      },
    openGraph: {
      type: "website",
      siteName: locale === "zh" ? "广东海洋大学藻类团队" : "Algae Research Team, Guangdong Ocean University",
      title,
      description,
      url,
      locale: locale === "zh" ? "zh_CN" : "en_US",
      ...(useAlgaeSocialImage
        ? { images: [{ url: "/images/zhutu.png", alt: locale === "zh" ? "多种藻类显微形态主题图" : "A microscopy-themed image of diverse algal forms" }] }
        : {}),
    },
    twitter: useAlgaeSocialImage
      ? { card: "summary_large_image", title, description, images: ["/images/zhutu.png"] }
      : { card: "summary", title, description },
  };
}

export function generateStaticParams() {
  if (process.env.TEAM_WEBSITE === "1") return [];
  const base = ["team", "research", "live-feeds", "collaboration", "outputs", "tutorials", "algae", "news", "contact", "about", "privacy", "insights", "applications", "projects"];
  const legacyDetails = [
    ...projects.map((entry) => ["projects", entry.id]),
    ...applications.map((entry) => ["applications", entry.id]),
  ];
  return [
    ...(["zh", "en"] as const).flatMap((locale) => [
      { locale, slug: undefined },
      ...base.map((section) => ({ locale, slug: [section] })),
      ...legacyDetails.map((slug) => ({ locale, slug })),
    ]),
    ...contentRouteStaticParams(websiteContentRepository),
  ];
}

export default async function LocalizedPage({ params, searchParams }: PageProps) {
  if (process.env.TEAM_WEBSITE === "1") notFound();
  const { locale: rawLocale, slug = [] } = await params;
  const query = await searchParams;
  if (!validLocale(rawLocale) || slug.length > 2) notFound();
  const locale = rawLocale;
  const [section, id] = slug;
  const contentRoute = findContentRoute(websiteContentRepository, section, id);
  const contentRecord = contentRoute
    ? getContentRouteRecord(websiteContentRepository, section, id, locale)
    : null;
  let page: React.ReactNode;

  if (!section) page = <HomePage locale={locale} />;
  else if (section === "team" && !id) page = <TeamPage locale={locale} />;
  else if (section === "collaboration" && !id) page = <CollaborationPage locale={locale} />;
  else if (section === "research" && !id) page = <ResearchPage locale={locale} />;
  else if (section === "live-feeds" && !id) page = <LiveFeedsPage locale={locale} />;
  else if (section === "outputs" && !id) {
    page = <OutputsPage locale={locale} category={typeof query.category === "string" ? query.category : undefined} />;
  } else if (section === "tutorials" && !id) page = <TutorialsPage locale={locale} />;
  else if (section === "algae" && !id) {
    page = <AlgaeLibrary locale={locale} typeFilter={typeof query.type === "string" ? query.type : undefined} />;
  } else if (section === "news" && !id) page = <NewsPage locale={locale} />;
  else if (section === "about" && !id) page = <AboutPage locale={locale} />;
  else if (section === "contact" && !id) page = <ContactPage locale={locale} />;
  else if (section === "privacy" && !id) page = <PrivacyPage locale={locale} />;
  else if ((section === "insights" || section === "applications" || section === "projects") && !id) {
    page = <LegacyIndex locale={locale} section={section} />;
  } else if (contentRoute) {
    if (!contentRecord) notFound();
    page = renderContentDetail(contentRecord, locale);
    if (!page) notFound();
  } else if ((section === "applications" || section === "projects") && id) {
    const entries = section === "applications" ? applications : projects;
    const entry = entries.find((item) => item.id === id);
    if (!entry) notFound();
    page = <LegacyDetail locale={locale} entry={entry} />;
  } else notFound();

  const languageSwitchHref = contentRecord
    ? contentLanguageSwitchHref(
        websiteContentRepository,
        locale,
        section,
        id,
      ) ?? undefined
    : undefined;
  return (
    <SiteShell locale={locale} pathParts={slug} languageSwitchHref={languageSwitchHref}>
      {page}
    </SiteShell>
  );
}
