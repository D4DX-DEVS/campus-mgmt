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
    // Trim the serverless function bundle. These packages are heavy (native
    // binaries / large libs) but are ONLY used by build-time scripts in
    // `scripts/`, never by the app in `src/`. Without excluding them, Next's
    // file tracing bundles them into the server handler, pushing it past
    // Netlify's function upload size limit ("request body too large").
    outputFileTracingExcludes: {
      "*": [
        // 342MB of build-time poster background images live in scripts/.
        // The file tracer otherwise pulls these into the server function,
        // blowing past Netlify's function upload limit.
        "scripts/**",
        "node_modules/sharp/**",
        "node_modules/@img/**",
        "node_modules/@google/genai/**",
        "node_modules/xlsx/**",
        "node_modules/codepage/**",
        "node_modules/web-streams-polyfill/**",
        "node_modules/typescript/**",
        "node_modules/@typescript-eslint/**",
        "node_modules/@esbuild/**",
        "node_modules/esbuild/**",
        "node_modules/caniuse-lite/**",
      ],
    },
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
