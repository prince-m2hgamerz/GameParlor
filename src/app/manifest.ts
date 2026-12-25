import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Parlor — Multi-Game Web Platform",
    short_name: "Parlor",
    description:
      "Play 37 classic board, strategy, troll & ragebait, puzzle, arcade, platformer, card, and word games with live multiplayer and player-hosted tournaments.",
    start_url: "/",
    display: "standalone",
    background_color: "#faf9f5",
    theme_color: "#faf9f5",
    orientation: "any",
    icons: [],
  };
}
