import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mongodb"],
  // Keep the dev-only Next.js badge out of the sidebar footer.
  devIndicators: { position: "bottom-right" },
  // Lets a second dev server (e.g. a preview on a test database) run alongside the main one.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
