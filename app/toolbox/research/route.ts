import { liveResearch } from "@/lib/research";

export const dynamic = "force-dynamic";

export async function GET() {
  return liveResearch();
}
