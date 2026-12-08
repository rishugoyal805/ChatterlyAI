export default function manifest() {
  return {
    name: "ChatterlyAI — Chat Together, Think Smarter",
    short_name: "ChatterlyAI",
    description:
      "Collaborative AI doubt solver and real-time friend & group chat workspace.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#F3EDE1",
    theme_color: "#3A4A3A",
    icons: [
      {
        src: "/chatterly_logo.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/chatterly_logo.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}
