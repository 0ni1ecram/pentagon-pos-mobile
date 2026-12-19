/** @type {import('next').NextConfig} */
const isGhPages = process.env.GITHUB_PAGES === "true";

const nextConfig = {
  ...(isGhPages
    ? {
        output: "export",
        basePath: "/pentagon-pos-mobile",
        assetPrefix: "/pentagon-pos-mobile/",
        trailingSlash: true,
        images: { unoptimized: true },
      }
    : {}),
};

export default nextConfig;
