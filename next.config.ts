import type { NextConfig } from "next";

// The app pages (index.html of the clinic and owner apps) must always be checked for a newer version, otherwise a
// browser keeps an old page that points to JS files a new deploy has replaced. Hashed files never change, so they can
// be cached for a year.
const NO_CACHE = [{ key: "Cache-Control", value: "no-cache, must-revalidate" }];
const IMMUTABLE = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];

const nextConfig: NextConfig = {
  async headers() {
    return [
      { source: "/clinic-app/index.html", headers: NO_CACHE },
      { source: "/clinic", headers: NO_CACHE },
      { source: "/clinic/:path*", headers: NO_CACHE },
      { source: "/share/:token", headers: NO_CACHE },
      { source: "/clinic-app/assets/:path*", headers: IMMUTABLE },
      { source: "/owner/index.html", headers: NO_CACHE },
      { source: "/owner", headers: NO_CACHE },
      // Owner app screens, but not its hashed bundle files under /owner/_expo/.
      { source: "/owner/:path((?!_expo/).*)", headers: NO_CACHE },
      { source: "/owner/_expo/static/:path*", headers: IMMUTABLE },
    ];
  },
  async rewrites() {
    return [
      // The owner app (built from ./mobile into public/owner) is a single-page app. Real files such as
      // /owner/_expo/... are served as they are; any other /owner path opens the app, which then shows the right screen.
      { source: "/owner", destination: "/owner/index.html" },
      { source: "/owner/:path*", destination: "/owner/index.html" },
      // The clinic app (built from ./clinic-app into public/clinic-app) is also a single-page app: /clinic/... and shared links.
      { source: "/clinic", destination: "/clinic-app/index.html" },
      { source: "/clinic/:path*", destination: "/clinic-app/index.html" },
      { source: "/share/:token", destination: "/clinic-app/index.html" },
    ];
  },
};

export default nextConfig;
