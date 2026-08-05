import { NextRequest, NextResponse } from "next/server";
import { getNeonAuth } from "@/lib/auth/server";

export default function proxy(request: NextRequest) {
  const isLocalDemo = process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  if (isLocalDemo) return NextResponse.next();
  const auth = getNeonAuth();
  if (!auth) return NextResponse.redirect(new URL("/auth/sign-in?error=auth-not-configured", request.url));
  return auth.middleware({ loginUrl: "/auth/sign-in" })(request);
}

export const config = { matcher: ["/studio/:path*", "/library/:path*"] };
