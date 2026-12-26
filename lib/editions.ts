import { createHash } from "node:crypto";
import { open, realpath } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";
import routes from "@/team-web/routes.json";

// Only the atomic public snapshot and explicitly referenced, immutable images
// are readable. The operator's draft history and media store stay private.
const headers = {
  "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex",
  "Cross-Origin-Resource-Policy": "same-origin", "Cache-Control": "no-store",
};
const missing = () => new Response(null, { status: 404, headers });
const keyOf = (locale: string, key: string) =>
  (locale === "zh" || locale === "en") && Object.hasOwn(routes, key);
const imageId = (id: unknown): id is string => typeof id === "string" && /^[a-f0-9]{64}$/.test(id);
const tags = new Set(["h1", "h2", "h3", "h4", "p", "li"]);
type RecordValue = Record<string, unknown>;
type Edit = { tag: string; before: string; after: string };
type Note = { title: string; body: string; image: string; alt: string; credit: string };
type Page = { edits: Edit[]; note: Note | null };
type Asset = { image: string; title: string; credit: string };
type Snapshot = { pages: Record<string, Page>; assets: Record<string, Asset> };
const slots = new Set([
  "oocystis-mark", "oocystis", "hero", "diatoms", "weed", "micro", "macro",
  "feeds", "bloom", "chl", "culture", "marina", "tem",
].map(name => `team-assets/${name}.webp`));

function isObject(value: unknown): value is RecordValue {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown) {
  if (typeof value !== "string" || value.length > 65536) throw Error("Invalid text");
  return value;
}

function sanitize(value: unknown): Page {
  if (!isObject(value) || !Array.isArray(value.edits)) throw Error("Invalid page");
  const edits = value.edits.map((row: unknown) => {
    if (!isObject(row)) throw Error("Invalid edit");
    const tag = text(row.tag);
    if (!tags.has(tag)) throw Error("Invalid selector");
    return { tag, before: text(row.before), after: text(row.after) };
  });
  const note = value.note;
  if (note === null) return { edits, note: null };
  if (!isObject(note)) throw Error("Invalid note");
  const image = text(note.image);
  if (image !== "" && !imageId(image)) throw Error("Invalid image");
  return {
    edits,
    note: { title: text(note.title), body: text(note.body), image, alt: text(note.alt), credit: text(note.credit) },
  };
}

async function read(limitMB: number, ...parts: string[]) {
  const root = process.env.ALGAE_TOOLBOX_DIR ?? "/srv/algae-atlas/toolbox";
  if (process.env.TEAM_PREVIEW === "1" || !isAbsolute(root)) throw Error("No public store");
  const path = join(/* turbopackIgnore: true */ resolve(/* turbopackIgnore: true */ root), "pages", ...parts);
  if (await realpath(/* turbopackIgnore: true */ path) !== path) throw Error("Linked path");
  const file = await open(/* turbopackIgnore: true */ path, "r");
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > limitMB * 1024 * 1024) throw Error("Invalid file");
    return await file.readFile();
  } finally {
    await file.close();
  }
}

async function snapshot(): Promise<Snapshot> {
  const data: unknown = JSON.parse((await read(8, "live.json")).toString());
  if (!isObject(data) || data.schema !== 1 || !isObject(data.pages)) throw Error("Invalid snapshot");
  const out: Snapshot = { pages: {}, assets: {} };
  for (const [path, value] of Object.entries(data.pages)) {
    const parts = path.split("/");
    if (parts.length !== 2 || !keyOf(parts[0], parts[1])) continue;
    try {
      out.pages[path] = sanitize(value);
    } catch {
      // Ignore only the malformed entry. The original static page still renders.
    }
  }
  if (isObject(data.assets)) {
    for (const [path, entry] of Object.entries(data.assets)) {
      if (!slots.has(path) || !isObject(entry)) continue;
      const { image, title, credit } = entry;
      if (imageId(image) && typeof title === "string" && title.trim() && title.length <= 240
          && typeof credit === "string" && credit.trim() && credit.length <= 720) {
        out.assets[path] = { image, title, credit };
      }
    }
  }
  return out;
}

export async function livePages() {
  const { pages, assets } = await snapshot().catch(() => ({ pages: {}, assets: {} }));
  return Response.json({ schema: 1, pages, ...(Object.keys(assets).length ? { assets } : {}) }, { headers });
}

function imageType(bytes: Buffer) {
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "image/webp";
  if (bytes.toString("hex", 0, 8) === "89504e470d0a1a0a") return "image/png";
  if (bytes.toString("hex", 0, 3) === "ffd8ff") return "image/jpeg";
  return null;
}

export async function liveImage(id: string) {
  if (!imageId(id)) return missing();
  try {
    const { pages, assets } = await snapshot();
    if (!Object.values(pages).some(page => page.note?.image === id) &&
        !Object.values(assets).some(asset => asset.image === id)) return missing();
    const bytes = await read(16, "images", id);
    const mime = imageType(bytes);
    if (!mime || createHash("sha256").update(bytes).digest("hex") !== id) return missing();
    return new Response(new Uint8Array(bytes), {
      headers: { ...headers, "Content-Type": mime, "Content-Security-Policy": "default-src 'none'; sandbox" },
    });
  } catch {
    return missing();
  }
}

// The existing access log counts these requests. No event body, search term,
// cookie, or extra analytics database is used by this handler.
export function pageEvent(event: string, locale: string, key: string) {
  if ((event !== "visit" && event !== "search") || !keyOf(locale, key)) return missing();
  return new Response(null, { status: 204, headers });
}
