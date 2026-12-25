import React from "react";
import { notFound } from "next/navigation";
import { getGameMeta, GAMES_LIST } from "@/games/registry";
import type { GameSlug, InstantGameSlug } from "@/games/types";
import { GameStage } from "@/components/games/GameStage";
import { InstantGameStage } from "@/components/games/InstantGameStage";

export function generateStaticParams() {
  return GAMES_LIST.map((g) => ({ slug: g.slug }));
}

export default async function PlayGamePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const meta = getGameMeta(slug);
  if (!meta) notFound();
  if (meta.engineKind === "instant") {
    return <InstantGameStage slug={slug as InstantGameSlug} />;
  }
  return <GameStage slug={slug as GameSlug} />;
}
