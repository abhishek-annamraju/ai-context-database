/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    // Domain packs, documents and the eval set are read from disk at runtime.
    outputFileTracingIncludes: { "/**/*": ["./content/**/*"] },
    serverComponentsExternalPackages: ["pg"],
  },
};
export default nextConfig;
