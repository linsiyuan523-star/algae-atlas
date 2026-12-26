import { publicTools } from "@/lib/toolbox";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ schema: 1, tools: await publicTools() }, {
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}
