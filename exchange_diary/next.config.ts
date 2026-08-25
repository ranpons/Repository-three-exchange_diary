import type { NextConfig } from "next";

const supabaseImageHost = process.env.SUPABASE_URL
  ? new URL(process.env.SUPABASE_URL).hostname
  : undefined;

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      // The diary accepts one image up to 5 MB. Leave room for multipart data.
      bodySizeLimit: "6mb",
    },
  },
  images: {
    // Received images use short-lived Supabase signed URLs. They cannot pass
    // through Next's optimizer because it does not forward authentication.
    remotePatterns: supabaseImageHost
      ? [
          {
            protocol: "https",
            hostname: supabaseImageHost,
            pathname: "/storage/v1/object/sign/diary-images/**",
          },
        ]
      : [],
  },
};

export default nextConfig;

