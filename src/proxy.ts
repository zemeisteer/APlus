import { NextResponse, type NextRequest } from "next/server";

const LOCALES = ["uz", "en", "ru"];

function preferred(req: NextRequest): string {
  const c = req.cookies.get("lang")?.value;
  if (c && LOCALES.includes(c)) return c;
  const al = (req.headers.get("accept-language") || "").toLowerCase();
  for (const part of al.split(",")) {
    const code = part.trim().slice(0, 2);
    if (LOCALES.includes(code)) return code;
  }
  return "uz";
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const seg = pathname.split("/")[1];
  if (LOCALES.includes(seg)) {
    // Pass the path on so server layouts can see which page is being rendered.
    const h = new Headers(req.headers);
    h.set("x-pathname", pathname);
    const res = NextResponse.next({ request: { headers: h } });
    if (req.cookies.get("lang")?.value !== seg) res.cookies.set("lang", seg, { path: "/", maxAge: 365 * 864e5 / 1000, sameSite: "lax" });
    return res;
  }
  const url = req.nextUrl.clone();
  url.pathname = `/${preferred(req)}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next|api|favicon.ico|robots.txt|.*\\.[a-z0-9]+$).*)"],
};
