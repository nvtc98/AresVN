import mdx from "@next/mdx";

const withMDX = mdx({
  extension: /\.mdx?$/,
  options: {},
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  pageExtensions: ["ts", "tsx", "md", "mdx"],
  transpilePackages: ["next-mdx-remote"],
  sassOptions: {
    silenceDeprecations: ["legacy-js-api"],
  },
  // Trang vote tinh (public/vote.html) dung link ngan khong co .html:
  // /vote, /vote/<dot>, /vote/<dot>/ketqua ; trang quan ly: /vote/admin
  async rewrites() {
    return [
      { source: "/vote/admin", destination: "/vote-admin.html" },
      { source: "/vote", destination: "/vote.html" },
      { source: "/vote/:path*", destination: "/vote.html" },
    ];
  },
};

export default withMDX(nextConfig);
