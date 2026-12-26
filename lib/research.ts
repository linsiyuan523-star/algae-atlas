import { constants } from "node:fs";
import { open, realpath } from "node:fs/promises";
import { isAbsolute, join, resolve } from "node:path";

const headers = {
  "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin", "X-Robots-Tag": "noindex",
};
const empty = { schema: 1, revision: 0, records: [], links: [] };
const record = { id: 71, title: 160, latin: 160, group: 160, region: 160, aliases: 500, summary: 1000, source: 500 };
const edge = { from: 128, to: 128, relation: 100, source: 500 };
const endpoint = /^(?:custom|uncultured|copepods|rotifers|cladocerans|strains):.+$/u;

function valid(row: unknown, fields: Record<string, number>): row is Record<string, string> {
  return !!row && typeof row === "object" && !Array.isArray(row)
    && Object.keys(row).length === Object.keys(fields).length
    && Object.entries(row).every(([key, value]) => Object.hasOwn(fields, key)
      && typeof value === "string" && value.length <= fields[key]);
}

// The sole mutable public resource is an approved snapshot. Public HTTP
// handlers never open the editor database, import files or history.
async function read() {
  const root = process.env.ALGAE_TOOLBOX_DIR ?? "/srv/algae-atlas/toolbox";
  if (process.env.TEAM_PREVIEW === "1" || !isAbsolute(root)) return empty;
  const file = join(/* turbopackIgnore: true */ resolve(/* turbopackIgnore: true */ root), "research", "live.json");
  if (await realpath(/* turbopackIgnore: true */ file) !== file) return empty;
  const fd = await open(/* turbopackIgnore: true */ file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const info = await fd.stat();
    if (!info.isFile() || info.nlink !== 1 || info.size > 8 * 1024 * 1024) return empty;
    const { schema, revision, records, links } = JSON.parse((await fd.readFile()).toString());
    if (schema !== 1 || !Number.isSafeInteger(revision) || revision < 1 ||
        !Array.isArray(records) || !Array.isArray(links) || records.length + links.length > 20000 ||
        !records.every(r => valid(r, record) && /^custom:[\w-]{1,64}$/.test(r.id) && r.title && r.source) ||
        !links.every(x => valid(x, edge) && endpoint.test(x.from) && endpoint.test(x.to)
          && x.from !== x.to && x.relation && x.source)) return empty;
    return { schema, revision, records, links };
  } finally {
    await fd.close();
  }
}

export async function liveResearch() {
  return Response.json(await read().catch(() => empty), { headers });
}
