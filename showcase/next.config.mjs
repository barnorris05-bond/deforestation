/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["three"],
  output: "standalone",
  poweredByHeader: false,
  experimental: { serverComponentsExternalPackages: ["@duckdb/node-api"] },
};

export default nextConfig;
