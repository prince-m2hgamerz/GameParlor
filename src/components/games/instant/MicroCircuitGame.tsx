"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, RotateCcw, Gauge, Flag } from "lucide-react";
import { Button } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

const W = 720;
const H = 440;
const TOTAL_LAPS = 3;

const CHECKPOINTS = [
  { x: 560, y: 120, r: 58 },
  { x: 540, y: 330, r: 58 },
  { x: 165, y: 330, r: 58 },
  { x: 220, y: 105, r: 56 }, // finish gate
];

function isOnTrack(x: number, y: number): boolean {
  // Stadium loop path centered around track ring
  const inOuter =
    x >= 70 &&
    x <= 650 &&
    y >= 54 &&
    y <= 386 &&
    !(x < 130 && y < 114 && Math.hypot(130 - x, 114 - y) > 60) &&
    !(x > 590 && y < 114 && Math.hypot(x - 590, 114 - y) > 60) &&
    !(x < 130 && y > 326 && Math.hypot(130 - x, y - 326) > 60) &&
    !(x > 590 && y > 326 && Math.hypot(x - 590, y - 326) > 60);
  const inInnerIsland = x >= 175 && x <= 545 && y >= 156 && y <= 284;
  return inOuter && !inInnerIsland;
}

export function MicroCircuitGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [lap, setLap] = useState(1);
  const [timeMs, setTimeMs] = useState(0);
  const [bestMs, setBestMs] = useState<number | null>(null);
  const [status, setStatus] = useState<"ready" | "racing" | "finished">("ready");

  const ctrl = useRef({ left: false, right: false, gas: false, brake: false });
  const sim = useRef({
    x: 190,
    y: 105,
    angle: 0,
    speed: 0,
    lap: 1,
    cp: 0,
    startedAt: 0,
    active: false,
  });

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("parlor-circuit-best") || "0");
    if (saved > 0) setBestMs(saved);
  }, []);

  function startRace() {
    sim.current = {
      x: 185,
      y: 105,
      angle: 0,
      speed: 0,
      lap: 1,
      cp: 0,
      startedAt: performance.now(),
      active: true,
    };
    setLap(1);
    setTimeMs(0);
    setStatus("racing");
    sfx.check();
  }

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) e.preventDefault();
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") ctrl.current.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") ctrl.current.right = true;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") ctrl.current.gas = true;
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") ctrl.current.brake = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") ctrl.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") ctrl.current.right = false;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") ctrl.current.gas = false;
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") ctrl.current.brake = false;
    };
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

    const loop = (ts: number) => {
      const dt = Math.min(0.05, (ts - last) / 1000);
      last = ts;
      const s = sim.current;

      if (s.active) {
        const onRoad = isOnTrack(s.x, s.y);
        const accel = ctrl.current.gas ? 320 : ctrl.current.brake ? -260 : 0;
        const maxSpd = onRoad ? 285 : 125;
        s.speed += accel * dt;
        s.speed *= onRoad ? 0.982 : 0.91;
        s.speed = Math.max(-95, Math.min(maxSpd, s.speed));

        const steerFactor = Math.min(1, Math.abs(s.speed) / 90) * (s.speed >= 0 ? 1 : -1);
        if (ctrl.current.left) s.angle -= 3.1 * steerFactor * dt;
        if (ctrl.current.right) s.angle += 3.1 * steerFactor * dt;

        s.x = Math.max(24, Math.min(W - 24, s.x + Math.cos(s.angle) * s.speed * dt));
        s.y = Math.max(24, Math.min(H - 24, s.y + Math.sin(s.angle) * s.speed * dt));

        const targetCp = CHECKPOINTS[s.cp];
        if (Math.hypot(s.x - targetCp.x, s.y - targetCp.y) < targetCp.r) {
          if (s.cp < CHECKPOINTS.length - 1) {
            s.cp += 1;
            sfx.move();
          } else {
            // Completed lap!
            s.cp = 0;
            if (s.lap >= TOTAL_LAPS) {
              s.active = false;
              const finalTime = Math.round(ts - s.startedAt);
              setTimeMs(finalTime);
              setStatus("finished");
              sfx.win();
              const prevBest = Number(window.localStorage.getItem("parlor-circuit-best") || "0");
              if (!prevBest || finalTime < prevBest) {
                window.localStorage.setItem("parlor-circuit-best", String(finalTime));
                setBestMs(finalTime);
              }
              saveLocalMatch({
                gameId: "micro-circuit",
                mode: "local",
                opponentLabel: `${TOTAL_LAPS} Laps · ${(finalTime / 1000).toFixed(2)}s`,
                result: "win",
                durationMs: finalTime,
                movesCount: TOTAL_LAPS,
                endedAt: Date.now(),
              });
            } else {
              s.lap += 1;
              setLap(s.lap);
              sfx.check();
            }
          }
        }
        setTimeMs(Math.round(ts - s.startedAt));
      }

      // Grass backdrop
      ctx.fillStyle = "#4d7c58";
      ctx.fillRect(0, 0, W, H);

      // Asphalt Circuit Loop
      ctx.fillStyle = "#2b2b29";
      ctx.beginPath();
      ctx.roundRect(70, 54, 580, 332, 60);
      ctx.fill();

      // Inner infield grass island
      ctx.fillStyle = "#3f6948";
      ctx.strokeStyle = "#faf9f5";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(175, 156, 370, 128, 22);
      ctx.fill();
      ctx.stroke();

      // Racing apex curbs (red/white stripes on corners)
      ctx.strokeStyle = "#c85a3a";
      ctx.lineWidth = 5;
      ctx.setLineDash([12, 12]);
      ctx.beginPath();
      ctx.roundRect(73, 57, 574, 326, 58);
      ctx.stroke();
      ctx.setLineDash([]);

      // Start / Finish Checker Line at (220, 54..156)
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? "#faf9f5" : "#141413";
        ctx.fillRect(216, 56 + i * 12, 10, 12);
      }

      // Next checkpoint directional beacon
      const nextGate = CHECKPOINTS[s.cp];
      ctx.strokeStyle = "rgba(230,199,122,0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(nextGate.x, nextGate.y, 16, 0, Math.PI * 2);
      ctx.stroke();

      // Car sprite
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(-13, -7, 28, 16);
      ctx.fillStyle = "#c85a3a";
      ctx.strokeStyle = "#faf9f5";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-14, -8, 28, 16, 4);
      ctx.fill();
      ctx.stroke();
      // Windshield
      ctx.fillStyle = "#141413";
      ctx.fillRect(2, -5, 7, 10);
      ctx.restore();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="w-full max-w-[740px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 flex items-center justify-between gap-2">
        <span className="type-mono-xs text-[var(--fg-ink)] truncate">
          LAP {lap}/{TOTAL_LAPS} · {(timeMs / 1000).toFixed(2)}S
        </span>
        <div className="flex items-center gap-2 shrink-0">
          <span className="type-mono-xs text-[var(--fg-muted)]">
            {bestMs ? `BEST ${(bestMs / 1000).toFixed(2)}S` : "CIRCUIT"}
          </span>
          <Button variant="small" onClick={startRace} className="h-7 px-2.5">
            <RotateCcw className="w-3 h-3" /> Reset
          </Button>
        </div>
      </div>

      <div className="relative w-full aspect-[720/440] rounded-[14px] overflow-hidden border-[3px] border-[#141413]">
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block touch-none" />
        {status !== "racing" && (
          <div className="absolute inset-0 bg-[#141413]/78 text-[#faf9f5] flex flex-col items-center justify-center p-6 text-center gap-3">
            <Flag className="w-7 h-7 text-[#e6c77a]" />
            <h3 className="type-heading-lg">
              {status === "finished" ? `Finished in ${(timeMs / 1000).toFixed(2)}s!` : "Micro Circuit"}
            </h3>
            <p className="type-caption text-[#b0aea5]">Complete 3 laps around the oval circuit as fast as possible.</p>
            <Button variant="light" onClick={startRace}>
              <RotateCcw className="w-3.5 h-3.5" /> {status === "finished" ? "Race again" : "Start race"}
            </Button>
          </div>
        )}
      </div>

      {/* Ergonomic Multi-Touch Thumb Controls — fits cleanly at 320px–375px+ */}
      <div className="flex items-center justify-between gap-2 select-none w-full">
        <div className="flex gap-1.5 sm:gap-2">
          <button
            type="button"
            aria-label="Steer left"
            onPointerDown={(e) => { e.preventDefault(); ctrl.current.left = true; }}
            onPointerUp={() => { ctrl.current.left = false; }}
            onPointerLeave={() => { ctrl.current.left = false; }}
            onPointerCancel={() => { ctrl.current.left = false; }}
            className="w-14 h-14 sm:w-16 sm:h-12 rounded-[12px] bg-[var(--bg-card)] border border-[var(--line-strong)] active:bg-[#141413] active:text-[#faf9f5] flex items-center justify-center touch-none cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="Steer right"
            onPointerDown={(e) => { e.preventDefault(); ctrl.current.right = true; }}
            onPointerUp={() => { ctrl.current.right = false; }}
            onPointerLeave={() => { ctrl.current.right = false; }}
            onPointerCancel={() => { ctrl.current.right = false; }}
            className="w-14 h-14 sm:w-16 sm:h-12 rounded-[12px] bg-[var(--bg-card)] border border-[var(--line-strong)] active:bg-[#141413] active:text-[#faf9f5] flex items-center justify-center touch-none cursor-pointer"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <span className="hidden md:inline type-mono-xs text-[var(--fg-subtle)]">
          W/A/S/D OR ARROWS
        </span>

        <div className="flex gap-1.5 sm:gap-2">
          <button
            type="button"
            aria-label="Brake"
            onPointerDown={(e) => { e.preventDefault(); ctrl.current.brake = true; }}
            onPointerUp={() => { ctrl.current.brake = false; }}
            onPointerLeave={() => { ctrl.current.brake = false; }}
            onPointerCancel={() => { ctrl.current.brake = false; }}
            className="w-14 h-14 sm:w-16 sm:h-12 rounded-[12px] bg-[var(--bg-strong)] border border-[var(--line-strong)] type-caption-strong touch-none cursor-pointer"
          >
            Brake
          </button>
          <button
            type="button"
            aria-label="Accelerate"
            onPointerDown={(e) => { e.preventDefault(); ctrl.current.gas = true; }}
            onPointerUp={() => { ctrl.current.gas = false; }}
            onPointerLeave={() => { ctrl.current.gas = false; }}
            onPointerCancel={() => { ctrl.current.gas = false; }}
            className="w-[74px] h-14 sm:w-20 sm:h-12 rounded-[12px] bg-[#141413] text-[#faf9f5] flex items-center justify-center gap-1 type-caption-strong touch-none cursor-pointer"
          >
            <Gauge className="w-4 h-4" /> Gas
          </button>
        </div>
      </div>
    </div>
  );
}
