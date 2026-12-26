import { pageEvent } from "@/lib/editions";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ id: string; locale: string; key: string }> };

export async function GET(request: Request, { params }: Params) {
  const { id, locale, key } = await params;
  return pageEvent(new URL(request.url).search ? "" : id, locale, key);
}
