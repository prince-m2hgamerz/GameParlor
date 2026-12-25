"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, ArrowUp } from "lucide-react";
import { Button } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

const W = 540;
const H = 360;

interface Pipe {
  x: number;
  gapY: number;
  gapH: number;
  passed: boolean;
  trollSlide: number; // slides up/down smoothly when player approaches!
  trollTriggered: boolean;
  isGravityGate: boolean;
  coinTaken: boolean;
}

export function RageFlappyGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [status, setStatus] = useState<"ready" | "playing" | "dead">("ready");
  const [reason, setReason] = useState("Tap, click, or press Space to flap.");

  const sim = useRef({
    y: H / 2,
    vy: 0,
    gravDir: 1 as 1 | -1,
    pipes: [] as Pipe[],
    score: 0,
    active: false,
    startedAt: 0,
    trollLabel: "",
    trollTimer: 0,
  });

  useEffect(() => {
    setBest(Number(window.localStorage.getItem("parlor-rageflappy-best") || "0"));
  }, []);

  const makePipe = (x: number, idx: number): Pipe => ({
    x,
    gapY: 95 + Math.random() * (H - 220),
    gapH: Math.max(94, 122 - idx * 1.4),
    passed: false,
    trollSlide: (idx % 3 === 1 ? (Math.random() < 0.5 ? -44 : 44) : 0),
    trollTriggered: false,
    isGravityGate: idx > 0 && idx % 5 === 0,
    coinTaken: false,
  });

  const flap = useCallback(() => {
    const s = sim.current;
    if (!s.active) {
      if (status !== "playing") return;
      s.active = true;
    }
    s.vy = -310 * s.gravDir;
    sfx.move();
  }, [status]);

  const start = useCallback(() => {
    sim.current = {
      y: H / 2,
      vy: -210,
      gravDir: 1,
      pipes: [makePipe(W + 60, 0), makePipe(W + 250, 1), makePipe(W + 440, 2)],
      score: 0,
      active: true,
      startedAt: Date.now(),
      trollLabel: "",
      trollTimer: 0,
    };
    setScore(0);
    setReason("Watch out — pipes slide and gravity flips!");
    setStatus("playing");
    sfx.move();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.key === "ArrowUp" || e.key === "w") {
        e.preventDefault();
        if (status === "playing") flap();
        else start();
      }
    };
    window.addEventListener("keydown", onKey, { passive: false });
    return () => window.removeEventListener("keydown", onKey);
  }, [flap, start, status]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();

    const die = (why: string) => {
      const s = sim.current;
      s.active = false;
      setStatus("dead");
      setReason(why);
      sfx.hit();
      const prev = Number(window.localStorage.getItem("parlor-rageflappy-best") || "0");
      if (s.score > prev) {
        window.localStorage.setItem("parlor-rageflappy-best", String(s.score));
        setBest(s.score);
      }
      saveLocalMatch({
        gameId: "rage-flappy",
        mode: "local",
        opponentLabel: `Score ${s.score}`,
        result: s.score >= 5 ? "win" : "loss",
        durationMs: Date.now() - s.startedAt,
        movesCount: s.score,
        endedAt: Date.now(),
      });
    };

    const loop = (ts: number) => {
      const dt = Math.min(0.04, (ts - last) / 1000);
      last = ts;
      const s = sim.current;

      if (s.active) {
        s.vy += 880 * s.gravDir * dt;
        s.y += s.vy * dt;
        s.trollTimer = Math.max(0, s.trollTimer - dt);

        for (const p of s.pipes) {
          p.x -= 155 * dt;
          // Troll slide ambush right before arrival!
          if (!p.trollTriggered && p.x < 245 && p.trollSlide !== 0) {
            p.trollTriggered = true;
            s.trollLabel = "PIPE SHIFT!";
            s.trollTimer = 0.85;
            sfx.flip();
          }
          if (p.trollTriggered && p.trollSlide !== 0) {
            const delta = Math.sign(p.trollSlide) * Math.min(Math.abs(p.trollSlide), 140 * dt);
            p.gapY = Math.max(60, Math.min(H - p.gapH - 30, p.gapY + delta));
            p.trollSlide -= delta;
          }

          // Bird circle collision at x=120, r=12
          const birdX = 120;
          const birdR = 11;
          if (birdX + birdR > p.x && birdX - birdR < p.x + 48) {
            if (s.y - birdR < p.gapY || s.y + birdR > p.gapY + p.gapH) {
              die("Bonked into a sneaky pipe!");
              break;
            }
          }

          if (!p.passed && p.x + 48 < birdX) {
            p.passed = true;
            s.score += 1;
            setScore(s.score);
            sfx.place();
            if (p.isGravityGate) {
              s.gravDir = s.gravDir === 1 ? -1 : 1;
              s.trollLabel = s.gravDir === -1 ? "GRAVITY INVERTED!" : "GRAVITY NORMAL!";
              s.trollTimer = 1.1;
              sfx.check();
            }
          }
        }

        if (s.pipes.length && s.pipes[0].x < -70) {
          s.pipes.shift();
          const lastX = s.pipes[s.pipes.length - 1].x;
          s.pipes.push(makePipe(lastX + 195, s.score + 3));
        }

        if (s.active && (s.y < 10 || s.y > H - 10)) {
          die(s.y < 10 ? "Hit the ceiling spikes!" : "Fell into the pit!");
        }
      }

      // Draw sky backdrop
      ctx.fillStyle = s.gravDir === -1 ? "#e6d8f2" : "#e8cf8a";
      ctx.fillRect(0, 0, W, H);

      // Ceiling & Floor spike bands
      ctx.fillStyle = "#b94a3e";
      for (let x = 0; x < W; x += 18) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 9, 10); ctx.lineTo(x + 18, 0); ctx.fill();
        ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + 9, H - 10); ctx.lineTo(x + 18, H); ctx.fill();
      }

      // Pipes
      for (const p of s.pipes) {
        ctx.fillStyle = p.isGravityGate ? "#6e5c82" : "#2e5e44";
        ctx.strokeStyle = "#141413";
        ctx.lineWidth = 2;
        ctx.fillRect(p.x, 0, 48, p.gapY);
        ctx.strokeRect(p.x, 0, 48, p.gapY);
        ctx.fillRect(p.x, p.gapY + p.gapH, 48, H - (p.gapY + p.gapH));
        ctx.strokeRect(p.x, p.gapY + p.gapH, 48, H - (p.gapY + p.gapH));

        if (p.isGravityGate) {
          ctx.fillStyle = "#e6c77a";
          ctx.font = "bold 11px monospace";
          ctx.fillText("FLIP", p.x + 10, p.gapY + p.gapH / 2);
        }
      }

      // Bird Hero
      ctx.save();
      ctx.translate(120, s.y);
      if (s.gravDir === -1) ctx.scale(1, -1);
      ctx.fillStyle = "#141413";
      ctx.beginPath(); ctx.arc(0, 0, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#faf9f5";
      ctx.beginPath(); ctx.arc(4, -3, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#c85a3a";
      ctx.beginPath(); ctx.moveTo(10, -2); ctx.lineTo(18, 1); ctx.lineTo(10, 4); ctx.fill();
      ctx.restore();

      if (s.trollTimer > 0 && s.trollLabel) {
        ctx.fillStyle = "#141413";
        ctx.font = "bold 13px monospace";
        ctx.textAlign = "center";
        ctx.fillText(s.trollLabel, W / 2, 34);
        ctx.textAlign = "left";
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="w-full max-w-[580px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <span className="type-caption truncate">{reason}</span>
        <span className="type-mono-xs text-[var(--fg-muted)] shrink-0">
          SCORE {score} · BEST {best}
        </span>
      </div>

      <div
        className="relative w-full aspect-[540/360] rounded-[14px] overflow-hidden border-[3px] border-[#141413] cursor-pointer"
        onPointerDown={(e) => {
          e.preventDefault();
          if (status === "playing") flap();
        }}
      >
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block touch-none" />
        {status !== "playing" && (
          <div className="absolute inset-0 bg-[#141413]/78 text-[#faf9f5] flex flex-col items-center justify-center p-6 text-center gap-3">
            <h3 className="type-heading-lg">{status === "dead" ? `Crashed! Score: ${score}` : "Rage Flappy"}</h3>
            <p className="type-caption text-[#b0aea5]">Shifting pipes, ceiling spikes & purple gravity-flip gates.</p>
            <Button variant="light" onClick={start}>
              <RotateCcw className="w-3.5 h-3.5" /> {status === "dead" ? "Retry" : "Start Flying"}
            </Button>
          </div>
        )}
      </div>

      <button
        type="button"
        onPointerDown={(e) => {
          e.preventDefault();
          if (status === "playing") flap();
          else start();
        }}
        className="w-full h-14 rounded-[12px] bg-[#141413] text-[#faf9f5] type-title-sm flex items-center justify-center gap-2 touch-none cursor-pointer active:scale-[0.99]"
      >
        <ArrowUp className="w-5 h-5" /> {status === "playing" ? "FLAP!" : "START"}
      </button>
    </div>
  );
}
