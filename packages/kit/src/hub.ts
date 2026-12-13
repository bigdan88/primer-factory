/**
 * The central page that lists every demo. Primers and CAD Lab link back to it from
 * their header. Update it if the hub's Vercel project or domain changes.
 */
declare const __PRIMER_HUB__: string | undefined;
export const inSuite = typeof __PRIMER_HUB__ === "string";
export const HUB_URL =
  typeof __PRIMER_HUB__ === "string"
    ? __PRIMER_HUB__
    : typeof location !== "undefined" && /\/(circuit|motor|battery|power-electronics)-lab\/index\.html$/.test(location.pathname)
      ? "../index.html"
      : "https://primer-hub-wine.vercel.app";
