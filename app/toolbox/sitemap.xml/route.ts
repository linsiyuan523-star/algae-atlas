import { publicTools } from "@/lib/toolbox";

export const dynamic = "force-dynamic";

export async function GET() {
  const entries = (await publicTools()).map(({ slug }) =>
    "<url><loc>https://sycszy.icu/zh/tools/" + slug + "</loc></url>");
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    entries.join("\n") + "\n</urlset>\n";
  return new Response(xml, { headers: {
    "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store",
  } });
}
