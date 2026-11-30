import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/";
  let destination = new URL("/", url.origin);
  if (next.startsWith("/") && !next.startsWith("//") && !/[\\\x00-\x1f\x7f]/.test(next)) {
    const candidate = new URL(next, url.origin);
    if (candidate.origin === url.origin) destination = candidate;
  }
  const supabase = await createClient();
  if (code && supabase) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(destination);
  }
  return NextResponse.redirect(new URL("/login?error=callback", url.origin));
}
