/** Browsers and crawlers ask for /favicon.ico even when the page names an SVG icon. */
export function GET(request: Request) {
  return Response.redirect(new URL("/brand/clinicturn-mark.svg", request.url), 308);
}
