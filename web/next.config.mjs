import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: {
    // Admin image uploads run through Server Actions, which default to a 1MB
    // body limit. Raise it to match the 8MB upload cap in src/lib/upload.ts.
    serverActions: {
      bodySizeLimit: "10mb",
    },
    // Allow importing the shared Mongoose models package from ../shared.
    externalDir: true,
    // Keep mongoose as a runtime dependency instead of bundling it (native deps).
    serverComponentsExternalPackages: ["mongoose"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },
  webpack: (config) => {
    // The shared models package lives at ../shared (outside this app), and its
    // files `import mongoose`. Node module resolution from ../shared never
    // reaches web/node_modules, so webpack fails with "Can't resolve 'mongoose'".
    // Alias the bare specifier to this app's installed copy so the shared
    // sources resolve it no matter where they live.
    config.resolve.alias = {
      ...config.resolve.alias,
      mongoose: path.dirname(require.resolve("mongoose/package.json")),
    };
    // Also let any externalDir source resolve packages from web/node_modules.
    config.resolve.modules = [
      path.join(__dirname, "node_modules"),
      ...(config.resolve.modules ?? ["node_modules"]),
    ];
    return config;
  },
};

export default nextConfig;
