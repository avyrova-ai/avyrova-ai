import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

const authRoutes = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
];

const publicRoutes = [
  ...authRoutes,
  "/auth/callback",
  "/api/webhooks/whatsapp",
  // Public Ava website widget: the embed script and its visitor endpoints are
  // secured by opaque business IDs + signed visitor tokens, not user sessions.
  "/widget.js",
  "/api/widget/",
];

export async function updateSession(request: NextRequest) {
  const response = NextResponse.next({
    request,
  });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    return response;
  }

  const supabase = createServerClient<Database>(
    url,
    key,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            response.cookies.set(name, value);
          });
        },
      },
    }
  );

  const { data: decoded } = await supabase.auth.getClaims();
  const claims = decoded?.claims;

  const authenticated = Boolean(claims?.sub);
  const path = request.nextUrl.pathname;

  const isPublic = publicRoutes.some((route) =>
    path.startsWith(route)
  );

  if (!authenticated && !isPublic) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set(
      "next",
      `${path}${request.nextUrl.search}`
    );

    return NextResponse.redirect(loginUrl);
  }

  if (
    authenticated &&
    authRoutes.some((route) => path.startsWith(route))
  ) {
    const dashboardUrl = request.nextUrl.clone();
    dashboardUrl.pathname = "/dashboard";
    dashboardUrl.search = "";

    return NextResponse.redirect(dashboardUrl);
  }

  response.headers.set(
    "Cache-Control",
    "private, no-store"
  );

  return response;
}
