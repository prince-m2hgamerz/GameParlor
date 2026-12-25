"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const W = 520;
const H = 320;
const PH = 62;
const WIN_SCORE = 7;

export function PongDuelGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<"ai" | "local">("ai");
  const [score, setScore] = useState<[number, number]>([0, 0]);
  const [state, setState] = useState<"ready" | "playing" | "finished">("ready");

  const sim = useRef({
    p1y: H / 2 - PH / 2,
    p2y: H / 2 - PH / 2,
    bx: W / 2,
    by: H / 2,
    vx: 230,
    vy: 140,
    s1: 0,
    s2: 0,
    active: false,
    mode: "ai" as "ai" | "local",
    keys: new Set<string>(),
  });

  function start(nextMode: "ai" | "local" = mode) {
    setMode(nextMode);
    sim.current.mode = nextMode;
    sim.current.s1 = 0;
    sim.current.s2 = 0;
    sim.current.p1y = H / 2 - PH / 2;
    sim.current.p2y = H / 2 - PH / 2;
    sim.current.bx = W / 2;
    sim.current.by = H / 2;
    sim.current.vx = (Math.random() < 0.5 ? -1 : 1) * 230;
    sim.current.vy = (Math.random() - 0.5) * 220;
    sim.current.active = true;
    setScore([0, 0]);
    setState("playing");
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown"].includes(e.key)) e.preventDefault();
      sim.current.keys.add(e.key.toLowerCase());
    };
    const up = (e: KeyboardEvent) => sim.current.keys.delete(e.key.toLowerCase());
    window.addEventListener("keydown", down, { passive: false });
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();

    const resetBall = (dir: number) => {
      sim.current.bx = W / 2;
      sim.current.by = H / 2;
      sim.current.vx = dir * 230;
      sim.current.vy = (Math.random() - 0.5) * 200;
    };

    const loop = (ts: number) => {
      const dt = Math.min(0.04, (ts - last) / 1000);
      last = ts;
      const s = sim.current;

      if (s.active) {
        if (s.keys.has("w")) s.p1y = Math.max(0, s.p1y - 290 * dt);
        if (s.keys.has("s")) s.p1y = Math.min(H - PH, s.p1y + 290 * dt);

        if (s.mode === "local") {
          if (s.keys.has("arrowup")) s.p2y = Math.max(0, s.p2y - 290 * dt);
          if (s.keys.has("arrowdown")) s.p2y = Math.min(H - PH, s.p2y + 290 * dt);
        } else {
          const target = s.by - PH / 2;
          s.p2y += Math.max(-210 * dt, Math.min(210 * dt, target - s.p2y));
          s.p2y = Math.max(0, Math.min(H - PH, s.p2y));
        }

        s.bx += s.vx * dt;
        s.by += s.vy * dt;
        if (s.by < 8) { s.by = 8; s.vy = Math.abs(s.vy); }
        if (s.by > H - 8) { s.by = H - 8; s.vy = -Math.abs(s.vy); }

        if (s.vx < 0 && s.bx - 8 <= 28 && s.bx >= 14 && s.by >= s.p1y && s.by <= s.p1y + PH) {
          const rel = (s.by - (s.p1y + PH / 2)) / (PH / 2);
          s.vx = Math.min(390, Math.abs(s.vx) * 1.06);
          s.vy = rel * 240;
          sfx.move();
        }
        if (s.vx > 0 && s.bx + 8 >= W - 28 && s.bx <= W - 14 && s.by >= s.p2y && s.by <= s.p2y + PH) {
          const rel = (s.by - (s.p2y + PH / 2)) / (PH / 2);
          s.vx = -Math.min(390, Math.abs(s.vx) * 1.06);
          s.vy = rel * 240;
          sfx.move();
        }

        if (s.bx < 0) {
          s.s2 += 1;
          setScore([s.s1, s.s2]);
          sfx.check();
          if (s.s2 >= WIN_SCORE) { s.active = false; setState("finished"); } else resetBall(1);
        } else if (s.bx > W) {
          s.s1 += 1;
          setScore([s.s1, s.s2]);
          sfx.check();
          if (s.s1 >= WIN_SCORE) { s.active = false; setState("finished"); } else resetBall(-1);
        }
      }

      ctx.fillStyle = "#2e5e44";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(250,249,245,0.45)";
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#faf9f5";
      ctx.beginPath(); ctx.roundRect(16, s.p1y, 12, PH, 5); ctx.fill();
      ctx.fillStyle = "#c85a3a";
      ctx.beginPath(); ctx.roundRect(W - 28, s.p2y, 12, PH, 5); ctx.fill();
      ctx.fillStyle = "#e6c77a";
      ctx.beginPath(); ctx.arc(s.bx, s.by, 8, 0, Math.PI * 2); ctx.fill();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="w-full max-w-[540px] mx-auto flex flex-col gap-4 items-center">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(["ai", "local"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => start(m)}
              className={cx(
                "h-7 px-3 rounded-full type-caption cursor-pointer border",
                mode === m ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]"
              )}
            >
              {m === "ai" ? "vs AI" : "2P Local"}
            </button>
          ))}
        </div>
        <span className="type-heading-sm">{score[0]} – {score[1]}</span>
      </div>

      <div className="relative w-full aspect-[520/320] rounded-[12px] overflow-hidden border-2 border-[#141413]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={(e) => {
            if (e.buttons <= 0 && e.pointerType !== "mouse") return;
            const rect = e.currentTarget.getBoundingClientRect();
            const y = ((e.clientY - rect.top) / rect.height) * H;
            sim.current.p1y = Math.max(0, Math.min(H - PH, y - PH / 2));
          }}
          className="w-full h-full block touch-none"
        />
        {state !== "playing" && (
          <div className="absolute inset-0 bg-[#141413]/78 text-[#faf9f5] flex flex-col items-center justify-center gap-3">
            <h3 className="type-heading-lg">
              {state === "finished" ? (score[0] > score[1] ? "Player 1 Wins!" : mode === "ai" ? "AI Wins!" : "Player 2 Wins!") : "Pong Duel"}
            </h3>
            <Button variant="light" onClick={() => start(mode)}>
              <RotateCcw className="w-3.5 h-3.5" /> {state === "finished" ? "Rematch" : "Start"}
            </Button>
          </div>
        )}
      </div>
      <p className="type-mono-xs text-[var(--fg-subtle)]">P1: W/S OR DRAG · P2: ↑/↓ · FIRST TO 7</p>
    </div>
  );
}
