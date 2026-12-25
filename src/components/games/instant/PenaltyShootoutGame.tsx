"use client";

import React, { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const ZONES = ["Top Left", "Top Mid", "Top Right", "Low Left", "Low Mid", "Low Right"];

export function PenaltyShootoutGame() {
  const [role, setRole] = useState<"shoot" | "keep">("shoot");
  const [round, setRound] = useState(1);
  const [you, setYou] = useState(0);
  const [cpu, setCpu] = useState(0);
  const [ballZone, setBallZone] = useState<number | null>(null);
  const [keeperZone, setKeeperZone] = useState<number | null>(null);
  const [msg, setMsg] = useState("Pick a corner to shoot.");
  const [finished, setFinished] = useState(false);

  function reset() {
    setRole("shoot");
    setRound(1);
    setYou(0);
    setCpu(0);
    setBallZone(null);
    setKeeperZone(null);
    setMsg("Pick a corner to shoot.");
    setFinished(false);
  }

  function pickZone(z: number) {
    if (finished || ballZone !== null) return;
    const cpuPick = Math.floor(Math.random() * 6);
    if (role === "shoot") {
      setBallZone(z);
      setKeeperZone(cpuPick);
      const saved = z === cpuPick;
      const nextYou = saved ? you : you + 1;
      setYou(nextYou);
      setMsg(saved ? "Saved!" : "GOAL!");
      if (saved) sfx.hit(); else sfx.win();
      window.setTimeout(() => {
        setBallZone(null);
        setKeeperZone(null);
        setRole("keep");
        setMsg("Now dive to block the shot.");
      }, 950);
    } else {
      setBallZone(cpuPick);
      setKeeperZone(z);
      const saved = z === cpuPick;
      const nextCpu = saved ? cpu : cpu + 1;
      setCpu(nextCpu);
      setMsg(saved ? "GREAT SAVE!" : "Opponent scored.");
      if (saved) sfx.check(); else sfx.lose();
      window.setTimeout(() => {
        setBallZone(null);
        setKeeperZone(null);
        if (round >= 5 && you !== nextCpu) {
          setFinished(true);
          setMsg(you > nextCpu ? "You win the shootout!" : "AI wins the shootout.");
        } else {
          setRound((r) => r + 1);
          setRole("shoot");
          setMsg(round >= 5 ? "Sudden death — shoot!" : "Pick a corner to shoot.");
        }
      }, 950);
    }
  }

  return (
    <div className="w-full max-w-[520px] mx-auto flex flex-col gap-4 items-center">
      <div className="w-full flex items-center justify-between rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] px-4 py-3">
        <div>
          <span className="type-mono-xs text-[var(--fg-subtle)]">
            ROUND {round} {round > 5 ? "· SUDDEN DEATH" : "/ 5"} · {role === "shoot" ? "ATTACK" : "DEFEND"}
          </span>
          <div className="type-title-sm">{msg}</div>
        </div>
        <span className="type-heading-md">{you} – {cpu}</span>
      </div>

      {/* Interactive 6-zone goal */}
      <div className="w-full rounded-[12px] bg-[#4d7c58] border-2 border-[#141413] p-5 sm:p-7">
        <div className="border-[6px] border-b-0 border-[#faf9f5] grid grid-cols-3 grid-rows-2 gap-2 p-2 bg-[#3d6847]/60">
          {ZONES.map((label, idx) => {
            const hasBall = ballZone === idx;
            const hasKeeper = keeperZone === idx;
            return (
              <button
                key={label}
                type="button"
                disabled={finished || ballZone !== null}
                onClick={() => pickZone(idx)}
                className={cx(
                  "aspect-[4/3] rounded-[8px] border border-[#faf9f5]/40 flex flex-col items-center justify-center relative cursor-pointer transition-all hover:bg-[#faf9f5]/15",
                  hasKeeper && "bg-[#d4a63a]/65"
                )}
              >
                <span className="type-micro text-[#faf9f5]/80">{label}</span>
                {hasKeeper && <span className="absolute bottom-2 px-2 py-0.5 rounded-full bg-[#141413] text-[#faf9f5] type-micro">GK</span>}
                {hasBall && <span className="w-7 h-7 rounded-full bg-[#faf9f5] border-2 border-[#141413] animate-disc-pop absolute" />}
              </button>
            );
          })}
        </div>
        <div className="h-2 bg-[#faf9f5]/70" />
      </div>

      {finished && (
        <Button variant="primary" onClick={reset}>
          <RotateCcw className="w-4 h-4" /> Rematch
        </Button>
      )}
    </div>
  );
}
