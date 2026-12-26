import { liveImage } from "@/lib/editions";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  return liveImage((await params).id);
}
