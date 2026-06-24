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
};

export default nextConfig;
