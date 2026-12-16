/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/**",
      },
    ],
  },
  async redirects() {
    return [
      { source: "/guest", destination: "/", permanent: false },
      { source: "/guest/:path*", destination: "/", permanent: false },
      { source: "/auth/guest-callback", destination: "/", permanent: false },
    ];
  },
};

export default nextConfig;
