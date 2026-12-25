"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const W = 480;
const H = 360;
const BRICK_COLS = 8;
const BRICK_ROWS = 4;
const ROW_COLORS = ["#b84339", "#c98b44", "#d4a63a", "#355e8a"];

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
  color: string;
}

function makeBricks(stage: number): Brick[] {
  const pad = 8;
  const bw = (W - pad * (BRICK_COLS + 1)) / BRICK_COLS;
  const rows = Math.min(5, BRICK_ROWS + Math.floor((stage - 1) / 2));
  const list: Brick[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < BRICK_COLS; c++) {
      list.push({
        x: pad + c * (bw + pad),
        y: 36 + r * 24,
        w: bw,
        h: 16,
        alive: true,
        color: ROW_COLORS[r % ROW_COLORS.length],
      });
    }
  }
  return list;
}

export function BrickBreakerGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [stage, setStage] = useState(1);
  const [status, setStatus] = useState<"ready" | "playing" | "over">("ready");

  const sim = useRef({
    paddleX: W / 2 - 42,
    paddleW: 84,
    bx: W / 2,
    by: H - 56,
    vx: 190,
    vy: -230,
    bricks: makeBricks(1),
    left: false,
    right: false,
    lives: 3,
    score: 0,
    stage: 1,
    active: false,
  });

  function startOrRestart(full = false) {
    if (full) {
      sim.current.lives = 3;
      sim.current.score = 0;
      sim.current.stage = 1;
      sim.current.bricks = makeBricks(1);
      setLives(3);
      setScore(0);
      setStage(1);
    }
    sim.current.paddleX = W / 2 - 42;
    sim.current.bx = W / 2;
    sim.current.by = H - 56;
    sim.current.vx = (Math.random() < 0.5 ? -1 : 1) * (180 + sim.current.stage * 18);
    sim.current.vy = -(220 + sim.current.stage * 18);
    sim.current.active = true;
    setStatus("playing");
  }

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a") sim.current.left = true;
      if (e.key === "ArrowRight" || e.key === "d") sim.current.right = true;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a") sim.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d") sim.current.right = false;
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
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
      const dt = Math.min(0.04, (ts - last) / 1000);
      last = ts;
      const s = sim.current;

      if (s.active) {
        const move = (s.right ? 1 : 0) - (s.left ? 1 : 0);
        s.paddleX = Math.max(0, Math.min(W - s.paddleW, s.paddleX + move * 340 * dt));

        s.bx += s.vx * dt;
        s.by += s.vy * dt;

        if (s.bx < 8) { s.bx = 8; s.vx = Math.abs(s.vx); }
        if (s.bx > W - 8) { s.bx = W - 8; s.vx = -Math.abs(s.vx); }
        if (s.by < 8) { s.by = 8; s.vy = Math.abs(s.vy); }

        // Paddle bounce
        if (s.vy > 0 && s.by + 8 >= H - 28 && s.by - 8 <= H - 14 && s.bx >= s.paddleX - 4 && s.bx <= s.paddleX + s.paddleW + 4) {
          const hitNorm = (s.bx - (s.paddleX + s.paddleW / 2)) / (s.paddleW / 2);
          s.vx = hitNorm * 280;
          s.vy = -Math.abs(s.vy);
          sfx.move();
        }

        // Brick hits
        for (const b of s.bricks) {
          if (!b.alive) continue;
          if (s.bx + 8 > b.x && s.bx - 8 < b.x + b.w && s.by + 8 > b.y && s.by - 8 < b.y + b.h) {
            b.alive = false;
            s.vy = -s.vy;
            s.score += 10;
            setScore(s.score);
            sfx.flip();
            break;
          }
        }

        // Stage clear
        if (s.bricks.every((b) => !b.alive)) {
          s.stage += 1;
          s.bricks = makeBricks(s.stage);
          s.bx = W / 2;
          s.by = H - 56;
          s.vy = -(220 + s.stage * 20);
          setStage(s.stage);
          sfx.win();
        }

        // Miss ball
        if (s.by > H + 10) {
          s.lives -= 1;
          setLives(s.lives);
          sfx.hit();
          if (s.lives <= 0) {
            s.active = false;
            setStatus("over");
          } else {
            s.bx = W / 2;
            s.by = H - 56;
            s.vy = -230;
          }
        }
      }

      // Draw
      ctx.fillStyle = "#141413";
      ctx.fillRect(0, 0, W, H);
      for (const b of s.bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        ctx.fillRect(b.x, b.y, b.w, b.h);
      }
      ctx.fillStyle = "#faf9f5";
      ctx.beginPath();
      ctx.roundRect(s.paddleX, H - 28, s.paddleW, 12, 6);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s.bx, s.by, 8, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  function movePaddlePointer(clientX: number) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((clientX - rect.left) / rect.width) * W;
    sim.current.paddleX = Math.max(0, Math.min(W - sim.current.paddleW, x - sim.current.paddleW / 2));
  }

  return (
    <div className="w-full max-w-[500px] mx-auto flex flex-col gap-4 items-center">
      <div className="w-full flex items-center justify-between type-mono-xs text-[var(--fg-muted)]">
        <span>STAGE {stage} · SCORE {score}</span>
        <span>LIVES: {lives}</span>
      </div>

      <div className="relative w-full aspect-[4/3] rounded-[12px] overflow-hidden border-2 border-[#141413] bg-[#141413]">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === "mouse") movePaddlePointer(e.clientX);
          }}
          onPointerDown={(e) => movePaddlePointer(e.clientX)}
          className="w-full h-full block touch-none"
        />
        {status !== "playing" && (
          <div className="absolute inset-0 bg-[#141413]/78 text-[#faf9f5] flex flex-col items-center justify-center gap-3">
            <h3 className="type-heading-lg">{status === "over" ? `Game Over · ${score}` : "Brick Breaker"}</h3>
            <Button variant="light" onClick={() => startOrRestart(true)}>
              <RotateCcw className="w-3.5 h-3.5" /> {status === "over" ? "Play again" : "Start"}
            </Button>
          </div>
        )}
      </div>
      <p className="type-mono-xs text-[var(--fg-subtle)]">DRAG / TOUCH PADDLE OR USE ← / → KEYS</p>
    </div>
  );
}
