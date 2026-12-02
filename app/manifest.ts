import type { MetadataRoute } from "next";

/** Lets admins "Add to Home Screen" with the logo as the app icon. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GPC Opic Choir",
    short_name: "GPC Opic Choir",
    description: "Manage choir members, care calls and event attendance lists.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#111111",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
