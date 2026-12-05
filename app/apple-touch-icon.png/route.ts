import AppleIcon from "../apple-icon";

/*
 * /apple-touch-icon.png: the conventional path that older iOS versions and
 * some crawlers ask for without reading the page's <link rel="apple-touch-icon">
 * (which points at Next's generated /apple-icon). Same 180×180 PNG.
 */
export function GET() {
  return AppleIcon();
}
