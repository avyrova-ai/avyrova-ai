import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow local-loopback access to dev resources (e.g. previewing via 127.0.0.1).
  allowedDevOrigins: ["127.0.0.1"],
};

export default nextConfig;
