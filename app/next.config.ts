import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page depends on the session or live alerts, so render per request.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
