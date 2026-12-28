import type { NextConfig } from "next";

const config: NextConfig = {
  // PGlite loads its WebAssembly and data files by path, so it must not be bundled.
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Photos are shrunk in the browser first; this leaves headroom under Vercel's request limit.
  experimental: { serverActions: { bodySizeLimit: "4mb" } },
};

export default config;
