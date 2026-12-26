import { handleReportsPost } from "@/lib/reports";

export async function POST(request: Request): Promise<Response> {
  return handleReportsPost(request);
}
