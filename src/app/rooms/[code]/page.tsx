import React from "react";
import { RoomClient } from "@/components/multiplayer/RoomClient";

export default async function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  return <RoomClient roomCode={code} />;
}
