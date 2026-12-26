import { livePages } from "@/lib/editions";

export const dynamic = "force-dynamic";

export async function GET() {
  return livePages();
}
