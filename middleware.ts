import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

// Next.js 16.2 requires this internal identifier for the deprecated middleware
// convention. It is the Edge runtime; proxy.ts is always Node.js in Next 16.
export const runtime = "experimental-edge";

export async function middleware(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
