import { toolAsset } from "@/lib/toolbox";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ slug: string; version: string; name: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { slug, version, name } = await params;
  return toolAsset(slug, version, name);
}
