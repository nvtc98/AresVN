import mdx from "@next/mdx";

const withMDX = mdx({
  extension: /\.mdx?$/,
  options: {},
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  transpilePackages: ["next-mdx-remote"],
  // DB nhung, chi dung khi chay tren may (trang Community)
  serverExternalPackages: ["@electric-sql/pglite"],
  // 90 cho anh lon o trang bien nien su va about
  images: { qualities: [75, 90] },
  outputFileTracingExcludes: { "/*": ["node_modules/@electric-sql/**"] },
  sassOptions: {
    silenceDeprecations: ["legacy-js-api"],
  },
  // Link cu da chia se: URL trang phai la tieng Anh (xem AGENTS.md)
  async redirects() {
    return [{ source: "/bien-nien-su", destination: "/chronicle", permanent: true }];
  },
  // Trang vote tinh (public/vote.html) dung link ngan khong co .html:
  // /vote, /vote/<dot>, /vote/<dot>/results ; trang quan ly: /vote/admin
  async rewrites() {
    return [
      { source: "/vote/admin", destination: "/vote-admin.html" },
      { source: "/vote", destination: "/vote.html" },
      { source: "/vote/:path*", destination: "/vote.html" },
      // Trang tra cuu stream (public/search.html)
      { source: "/search", destination: "/search.html" },
    ];
  },
};

export default withMDX(nextConfig);
