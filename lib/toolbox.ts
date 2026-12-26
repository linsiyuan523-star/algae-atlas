// Only the operator's offline publisher writes these files. No scanning of staged
// releases: one atomic registry snapshot determines what an HTTP request may see.
import { createHash } from "node:crypto";
import { open, realpath } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";

const id = /^[a-z][a-z0-9-]{0,47}$/;
const semver = /^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/;
const file = /^[a-z0-9][a-z0-9._-]*\.(js|css|json|png|jpg|webp|woff2)$/;
const formats: Record<string, string> = {
  js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
  json: "application/json; charset=utf-8", png: "image/png", jpg: "image/jpeg",
  webp: "image/webp", woff2: "font/woff2",
};
const noCache = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const missing = () => new Response("Not Found", { status: 404, headers: noCache });
type Label = { zh: string; en: string };
type Tool = { slug: string; version: string; section: string; title: Label; description: Label };
type Registry = { tools: Tool[]; published: Record<string, string[]> };
const mb = 1024 * 1024;

async function read(limit: number, ...parts: string[]) {
  const root = process.env.ALGAE_TOOLBOX_DIR ?? "/srv/algae-atlas/toolbox";
  if (!isAbsolute(root) || process.env.TEAM_PREVIEW === "1") throw Error("No tool store");
  const path = join(/* turbopackIgnore: true */ resolve(/* turbopackIgnore: true */ root), ...parts);
  if ((await realpath(/* turbopackIgnore: true */ path)) !== path) throw Error("Linked tool resource");
  const handle = await open(/* turbopackIgnore: true */ path, "r");
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit) throw Error("Invalid resource");
    return await handle.readFile();
  } finally {
    await handle.close();
  }
}

function label(pair: Label, limit: number) {
  const valid = (x: string) => typeof x === "string" && x.trim() && x.length <= limit && !/[<>]/.test(x);
  if (!valid(pair.zh) || !valid(pair.en)) throw Error("Unexpected label");
  return { zh: pair.zh, en: pair.en };
}

async function registry(): Promise<Registry> {
  const data = JSON.parse((await read(8 * mb, "registry.json")).toString());
  if (data.schema !== 1 || !Array.isArray(data.tools)) throw Error("Invalid tool registry");
  const published = data.published;
  const seen = new Set<string>();
  const tools = data.tools.map(({ slug, version, section, title, description }: Tool) => {
    if (typeof slug !== "string" || !id.test(slug) || seen.has(slug) ||
        typeof version !== "string" || !semver.test(version) ||
        !["feeds", "resources", "learning"].includes(section) ||
        !Array.isArray(published[slug]) || !published[slug].includes(version)) {
      throw Error("Invalid tool entry");
    }
    seen.add(slug);
    return { slug, version, section, title: label(title, 80), description: label(description, 240) };
  });
  return { tools, published };
}

export async function publicTools(): Promise<Tool[]> {
  try {
    return (await registry()).tools;
  } catch {
    // Missing, not initialized, or unreadable. Do not affect existing pages.
    return [];
  }
}

async function resource(slug: string, version: string, name: string) {
  const meta = JSON.parse((await read(mb, "releases", slug, version, "manifest.json")).toString());
  const entry = meta.files[name];
  if (meta.slug !== slug || meta.version !== version || !/^[0-9a-f]{64}$/.test(entry?.sha256)) {
    throw Error("Not in manifest");
  }
  const body = await read(name === "index.html" ? mb : 16 * mb, "objects", entry.sha256);
  if (body.length !== entry.size || createHash("sha256").update(body).digest("hex") !== entry.sha256) {
    throw Error("Damaged tool file");
  }
  return body;
}

export async function toolPage(locale: string, slug: string) {
  if ((locale !== "zh" && locale !== "en") || !id.test(slug)) return missing();
  try {
    const tool = (await registry()).tools.find((t) => t.slug === slug);
    if (!tool) return missing();
    const folder = "/toolbox/assets/" + slug + "/" + tool.version + "/";
    const input = (await resource(slug, tool.version, "index.html")).toString();
    const html = input.replace(/<head(?:\s[^>]*)?>/i, '$&<base href="' + folder + '">')
      .replaceAll('href="/zh/live-feeds"', 'href="/' + locale + '/live-feeds"');
    return new Response(html, { headers: {
      ...noCache, "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; base-uri 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; form-action 'none'; frame-ancestors 'none'",
      "Referrer-Policy": "no-referrer", "X-Tool-Version": tool.version,
    } });
  } catch {
    return missing();
  }
}

export async function toolAsset(slug: string, version: string, name: string) {
  const match = file.exec(name);
  if (!id.test(slug) || !semver.test(version) || name.length > 96 || name.includes("..") || !match) return missing();
  try {
    const { published, tools } = await registry();
    // Old tabs can still finish loading after a version switch. Staged-only files
    // and resources of disabled tools are never served by this endpoint.
    if (!tools.some((t) => t.slug === slug) || !published[slug].includes(version)) return missing();
    const bytes = await resource(slug, version, name);
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": formats[match[1]], "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400, immutable",
      "Cross-Origin-Resource-Policy": "same-origin", "X-Robots-Tag": "noindex",
    } });
  } catch {
    return missing();
  }
}
