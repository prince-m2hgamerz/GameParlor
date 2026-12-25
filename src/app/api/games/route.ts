import { NextRequest, NextResponse } from "next/server";
import { CATEGORY_LIST, GAMES_LIST, UPCOMING_GAMES } from "@/games/registry";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const category = searchParams.get("category");
  const subcategory = searchParams.get("subcategory");
  const mode = searchParams.get("mode");
  const sort = searchParams.get("sort") || "featured";
  const q = searchParams.get("q")?.toLowerCase();
  const players = searchParams.get("players");

  const filtered = GAMES_LIST.filter((g) => {
    if (category && category !== "all" && g.category !== category) return false;
    if (subcategory && subcategory !== "all" && g.subcategory !== subcategory) return false;
    if (mode && mode !== "all" && !g.modes.includes(mode as never)) return false;
    if (players && !g.playerCounts.includes(Number(players))) return false;
    if (q) {
      const hay = `${g.name} ${g.tagline} ${g.description} ${g.categoryLabel} ${g.subcategory} ${(g.tags || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const games = [...filtered];
  if (sort === "popular") games.sort((a, b) => Number(b.popular) - Number(a.popular) || a.name.localeCompare(b.name));
  else if (sort === "newest") games.sort((a, b) => Number(b.recentlyAdded) - Number(a.recentlyAdded) || a.name.localeCompare(b.name));
  else if (sort === "quickest") games.sort((a, b) => a.durationSortMinutes - b.durationSortMinutes);
  else if (sort === "az") games.sort((a, b) => a.name.localeCompare(b.name));

  return NextResponse.json({
    count: games.length,
    categories: CATEGORY_LIST,
    games,
    upcoming: UPCOMING_GAMES,
  });
}
