import { handleIntakePost } from "@/lib/intake/handler";

export async function POST(request: Request): Promise<Response> {
  return handleIntakePost(request);
}
