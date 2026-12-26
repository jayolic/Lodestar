import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // The default bottom-left DevTools badge sits on the Lodestar status line.
  devIndicators: false,
  cacheComponents: true,
  serverExternalPackages: ["@grpc/grpc-js", "@grpc/proto-loader"],
  partialPrefetching: true,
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
