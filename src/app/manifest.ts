import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Finora — AI expense tracker",
    short_name: "Finora",
    description: "Speak your expenses in Bangla, Banglish or English.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f7f7f5",
    theme_color: "#f7f7f5",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/pwa-icons/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icons/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icons/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/pwa-icons/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{
      name: "Add expense",
      short_name: "Add",
      url: "/add",
      icons: [{ src: "/pwa-icons/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    }],
  };
}
