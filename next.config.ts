import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    // The owner app (built from ./mobile into public/owner) is a single-page app. Real files such as
    // /owner/_expo/... are served as they are; any other /owner path opens the app, which then shows the right screen.
    return [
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
