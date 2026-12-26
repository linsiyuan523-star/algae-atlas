import { toolPage } from "@/lib/toolbox";

export const dynamic = "force-dynamic";
type Params = { params: Promise<{ locale: string; slug: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { locale, slug } = await params;
  return toolPage(locale, slug);
}
