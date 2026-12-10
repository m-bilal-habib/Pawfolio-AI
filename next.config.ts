import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    // The owner app (built from ./mobile into public/owner) is a single-page app. Real files such as
    // /owner/_expo/... are served as they are; any other /owner path opens the app, which then shows the right screen.
    return [
      { source: "/owner", destination: "/owner/index.html" },
      { source: "/owner/:path*", destination: "/owner/index.html" },
    ];
  },
};

export default nextConfig;
