"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { RotateCcw, ArrowLeft, ArrowRight, ArrowUp, Sparkles, Trophy, Shuffle } from "lucide-react";
import { LEVEL_DEVIL_STAGES, type LevelDef } from "@/games/level-devil/levels";
import { generateAutoLevel, type GeneratorTier } from "@/games/level-devil/generator";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

const W = 800;
const H = 420;
const GRAVITY = 1520;
const MOVE_SPEED = 248;
const JUMP_VEL = -545;
const PW = 24;
const PH = 30;

interface RuntimeBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  origX: number;
  origY: number;
  kind: LevelDef["blocks"][number]["kind"];
  triggerX?: number;
  moveDx: number;
  moveDy: number;
  speed: number;
  delay: number;
  triggered: boolean;
  timer: number;
  vy: number;
  gone: boolean;
  crushState?: "wait" | "down" | "hold" | "up";
}

interface RuntimeSpike {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: "up" | "down";
  hidden: boolean;
  triggerX?: number;
  rise: number;
}

interface RuntimeCoin {
  x: number;
  y: number;
  taken: boolean;
  triggerSpikeIdx?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
}

function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number
) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function buildRuntime(level: LevelDef) {
  const blocks: RuntimeBlock[] = level.blocks.map((b) => ({
    x: b.x,
    y: b.y,
    w: b.w,
    h: b.h,
    origX: b.x,
    origY: b.y,
    kind: b.kind,
    triggerX: b.triggerX,
    moveDx: b.moveDx ?? 0,
    moveDy: b.moveDy ?? 0,
    speed: b.speed ?? 1,
    delay: b.delay ?? 0.1,
    triggered: false,
    timer: 0,
    vy: 0,
    gone: false,
    crushState: "wait",
  }));
  const spikes: RuntimeSpike[] = level.spikes.map((s) => ({
    x: s.x,
    y: s.y,
    w: s.w,
    h: s.h,
    dir: s.dir,
    hidden: Boolean(s.hidden),
    triggerX: s.triggerX,
    rise: s.hidden ? 0 : 1,
  }));
  const coins: RuntimeCoin[] = (level.baitCoins || []).map((c) => ({
    x: c.x,
    y: c.y,
    taken: false,
    triggerSpikeIdx: c.triggerSpikeIdx,
  }));
  return {
    blocks,
    spikes,
    coins,
    doorX: level.door.x,
    doorY: level.door.y,
    doorMoved: false,
  };
}

export function LevelDevilGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [playMode, setPlayMode] = useState<"campaign" | "auto">("campaign");
  const [autoTier, setAutoTier] = useState<GeneratorTier>("spicy");
  const [autoSeed, setAutoSeed] = useState<number>(() => Math.floor(1000 + Math.random() * 8999));
  const [autoCleared, setAutoCleared] = useState(0);
  const [activeAutoLevel, setActiveAutoLevel] = useState<LevelDef>(() =>
    generateAutoLevel(4821, "spicy")
  );

  const [stageIdx, setStageIdx] = useState(0);
  const [deaths, setDeaths] = useState(0);
  const [completedAll, setCompletedAll] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const stageRef = useRef(0);
  const playModeRef = useRef<"campaign" | "auto">("campaign");
  const activeLevelRef = useRef<LevelDef>(LEVEL_DEVIL_STAGES[0]);
  const checkpointReachedRef = useRef(false);
  const deathsRef = useRef(0);
  const autoStreakRef = useRef(0);
  const startTimeRef = useRef(Date.now());
  const keysRef = useRef({ left: false, right: false, jumpHeld: false });
  const touchPtrsRef = useRef({
    left: new Set<number>(),
    right: new Set<number>(),
    jump: new Set<number>(),
  });
  const jumpBufRef = useRef(0);
  const completedRef = useRef(false);
  const particlesRef = useRef<Particle[]>([]);
  const shakeRef = useRef(0);

  const simRef = useRef({
    px: LEVEL_DEVIL_STAGES[0].spawn.x,
    py: LEVEL_DEVIL_STAGES[0].spawn.y,
    vx: 0,
    vy: 0,
    grounded: false,
    coyote: 0,
    gravDir: 1 as 1 | -1,
    reversed: false,
    facing: 1 as 1 | -1,
    squash: 1,
    walkPhase: 0,
    deadTimer: 0,
    winTimer: 0,
    time: 0,
    runtime: buildRuntime(LEVEL_DEVIL_STAGES[0]),
  });

  const loadLevelDef = useCallback((level: LevelDef, keepCheckpoint = false) => {
    activeLevelRef.current = level;
    if (!keepCheckpoint) checkpointReachedRef.current = false;
    const spawn =
      keepCheckpoint && checkpointReachedRef.current && level.checkpoint
        ? { x: level.checkpoint.x - PW / 2, y: level.checkpoint.y - PH }
        : level.spawn;

    simRef.current = {
      px: spawn.x,
      py: spawn.y,
      vx: 0,
      vy: 0,
      grounded: false,
      coyote: 0,
      gravDir: 1,
      reversed: false,
      facing: 1,
      squash: 1,
      walkPhase: 0,
      deadTimer: 0,
      winTimer: 0,
      time: 0,
      runtime: buildRuntime(level),
    };
  }, []);

  const loadCampaignStage = useCallback(
    (idx: number, keepCheckpoint = false) => {
      playModeRef.current = "campaign";
      stageRef.current = idx;
      setStageIdx(idx);
      setCompletedAll(false);
      completedRef.current = false;
      loadLevelDef(LEVEL_DEVIL_STAGES[idx], keepCheckpoint);
    },
    [loadLevelDef]
  );

  const startNewAutoLevel = useCallback(
    (seed: number, tier: GeneratorTier, keepDeaths = false) => {
      const lvl = generateAutoLevel(seed, tier);
      playModeRef.current = "auto";
      setPlayMode("auto");
      setAutoSeed(seed);
      setAutoTier(tier);
      setActiveAutoLevel(lvl);
      setCompletedAll(false);
      completedRef.current = false;
      if (!keepDeaths) {
        deathsRef.current = 0;
        setDeaths(0);
      }
      loadLevelDef(lvl, false);
    },
    [loadLevelDef]
  );

  const triggerRestartAll = useCallback(() => {
    deathsRef.current = 0;
    setDeaths(0);
    completedRef.current = false;
    setCompletedAll(false);
    startTimeRef.current = Date.now();
    setElapsedSec(0);
    if (playModeRef.current === "auto") {
      startNewAutoLevel(autoSeed, autoTier, false);
    } else {
      loadCampaignStage(0, false);
    }
  }, [loadCampaignStage, startNewAutoLevel, autoSeed, autoTier]);

  const retryCurrent = useCallback(() => {
    loadLevelDef(activeLevelRef.current, true);
  }, [loadLevelDef]);

  // Keyboard controls
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keysRef.current.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keysRef.current.right = true;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") {
        if (!keysRef.current.jumpHeld) jumpBufRef.current = 0.14;
        keysRef.current.jumpHeld = true;
      }
      if (e.key === "r" || e.key === "R") retryCurrent();
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keysRef.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keysRef.current.right = false;
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") {
        keysRef.current.jumpHeld = false;
      }
    };
    window.addEventListener("keydown", onDown, { passive: false });
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [retryCurrent]);

  // Elapsed timer display
  useEffect(() => {
    if (completedAll) return;
    const t = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startTimeRef.current) / 1000));
    }, 500);
    return () => clearInterval(t);
  }, [completedAll]);

  // 60fps Fixed-Timestep Simulation & Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    function spawnBurst(x: number, y: number, color: string, count = 14) {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 80 + Math.random() * 190;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 70,
          life: 0.45 + Math.random() * 0.2,
          color,
          size: 3 + Math.random() * 4,
        });
      }
    }

    function killPlayer() {
      const s = simRef.current;
      if (s.deadTimer > 0 || s.winTimer > 0) return;
      s.deadTimer = 0.46;
      shakeRef.current = 8;
      deathsRef.current += 1;
      setDeaths(deathsRef.current);
      sfx.hit();
      spawnBurst(s.px + PW / 2, s.py + PH / 2, "#b84339", 18);
    }

    function step(dt: number) {
      const s = simRef.current;
      const level = activeLevelRef.current;
      s.time += dt;
      shakeRef.current = Math.max(0, shakeRef.current - dt * 28);

      for (const p of particlesRef.current) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 600 * dt;
        p.life -= dt;
      }
      particlesRef.current = particlesRef.current.filter((p) => p.life > 0);

      if (completedRef.current) return;

      if (s.deadTimer > 0) {
        s.deadTimer -= dt;
        if (s.deadTimer <= 0) {
          loadLevelDef(level, true);
        }
        return;
      }

      if (s.winTimer > 0) {
        s.winTimer -= dt;
        if (s.winTimer <= 0) {
          if (playModeRef.current === "auto") {
            autoStreakRef.current += 1;
            setAutoCleared(autoStreakRef.current);
            const nextSeed = Math.floor(1000 + Math.random() * 8999);
            const autoLvl = generateAutoLevel(nextSeed, autoTier);
            setAutoSeed(nextSeed);
            setActiveAutoLevel(autoLvl);
            loadLevelDef(autoLvl, false);
            return;
          }
          const nextIdx = stageRef.current + 1;
          if (nextIdx >= LEVEL_DEVIL_STAGES.length) {
            completedRef.current = true;
            setCompletedAll(true);
            sfx.win();
            saveLocalMatch({
              gameId: "level-devil",
              mode: "local",
              opponentLabel: `${LEVEL_DEVIL_STAGES.length} stages (${deathsRef.current} deaths)`,
              result: "win",
              durationMs: Date.now() - startTimeRef.current,
              movesCount: deathsRef.current,
              endedAt: Date.now(),
            });
          } else {
            loadCampaignStage(nextIdx, false);
          }
        }
        return;
      }

      // Check Trick Zones (flip gravity / reverse controls)
      s.reversed = false;
      for (const z of level.zones || []) {
        if (rectsOverlap(s.px, s.py, PW, PH, z.x, z.y, z.w, z.h)) {
          if (z.effect === "reverse_controls") s.reversed = true;
          else if (z.effect === "flip_gravity" && s.gravDir !== -1) {
            s.gravDir = -1;
            s.vy = -120;
            sfx.check();
          } else if (z.effect === "normal_gravity" && s.gravDir !== 1) {
            s.gravDir = 1;
            s.vy = 120;
            sfx.check();
          }
        }
      }

      // Bait Coins
      for (const coin of s.runtime.coins) {
        if (!coin.taken && Math.hypot(s.px + PW / 2 - coin.x, s.py + PH / 2 - coin.y) < 18) {
          coin.taken = true;
          sfx.flip();
          spawnBurst(coin.x, coin.y, "#e6c77a", 10);
          if (coin.triggerSpikeIdx !== undefined && s.runtime.spikes[coin.triggerSpikeIdx]) {
            s.runtime.spikes[coin.triggerSpikeIdx].rise = 1;
          } else {
            killPlayer();
            return;
          }
        }
      }

      // Moving/trap blocks
      const prevPlayerBottom = s.py + PH;
      for (const b of s.runtime.blocks) {
        if (b.gone) continue;
        if (b.kind === "ghost" && !b.triggered && b.triggerX !== undefined && s.px + PW >= b.triggerX) {
          b.triggered = true;
          b.timer = 0;
        }
        if (b.kind === "ghost" && b.triggered) {
          b.timer += dt;
          if (b.timer > 0.42) b.gone = true;
        } else if (b.kind === "moving") {
          const ox = b.x;
          const oy = b.y;
          const wave = (Math.sin(s.time * b.speed) + 1) * 0.5;
          b.x = b.origX + b.moveDx * wave;
          b.y = b.origY + b.moveDy * wave;
          if (
            s.grounded &&
            s.gravDir === 1 &&
            Math.abs(prevPlayerBottom - oy) <= 6 &&
            s.px + PW > ox &&
            s.px < ox + b.w
          ) {
            s.px += b.x - ox;
            s.py += b.y - oy;
          }
        } else if (b.kind === "fall") {
          if (!b.triggered && b.triggerX !== undefined && s.px + PW >= b.triggerX) {
            b.triggered = true;
          }
          if (b.triggered) {
            b.timer += dt;
            if (b.timer >= b.delay) {
              b.vy += 1200 * dt;
              b.y += b.vy * dt;
              if (b.y > H + 120) b.gone = true;
            }
          }
        } else if (b.kind === "crumble") {
          if (b.triggered) {
            b.timer += dt;
            if (b.timer >= b.delay) {
              b.vy += 900 * dt;
              b.y += b.vy * dt;
              if (b.y > H + 120) b.gone = true;
            }
          }
        } else if (b.kind === "false_wall") {
          if (!b.triggered && b.triggerX !== undefined && s.px + PW >= b.triggerX) {
            b.triggered = true;
          }
          if (b.triggered) {
            const targetY = b.origY + b.moveDy;
            b.y += (targetY - b.y) * Math.min(1, dt * 8);
          }
        } else if (b.kind === "crush") {
          if (b.crushState === "wait" && b.triggerX !== undefined && s.px + PW >= b.triggerX) {
            b.crushState = "down";
          }
          const bottomY = b.origY + b.moveDy;
          if (b.crushState === "down") {
            b.y += 620 * dt;
            if (b.y >= bottomY) {
              b.y = bottomY;
              b.crushState = "hold";
              b.timer = 0;
              shakeRef.current = 5;
              sfx.place();
            }
          } else if (b.crushState === "hold") {
            b.timer += dt;
            if (b.timer > 0.65) b.crushState = "up";
          } else if (b.crushState === "up") {
            b.y -= 130 * dt;
            if (b.y <= b.origY) {
              b.y = b.origY;
              b.crushState = "wait";
            }
          }
        }
      }

      // Shy door trap!
      if (level.door.shy && !s.runtime.doorMoved) {
        if (Math.abs(s.px + PW / 2 - (s.runtime.doorX + level.door.w / 2)) < 92) {
          s.runtime.doorMoved = true;
          sfx.flip();
        }
      }
      if (s.runtime.doorMoved) {
        const targetDoorX = level.door.x + (level.door.shiftX ?? 110);
        s.runtime.doorX += (targetDoorX - s.runtime.doorX) * Math.min(1, dt * 11);
      }

      // Hidden spike activation
      for (const sp of s.runtime.spikes) {
        if (sp.hidden && sp.triggerX !== undefined && s.px + PW >= sp.triggerX) {
          if (sp.rise === 0) sfx.invalid();
          sp.rise = Math.min(1, sp.rise + dt * 9);
        }
      }

      // Horizontal movement (supports multi-touch pointer sets + keyboard + reverse curse!)
      const rawLeft = keysRef.current.left || touchPtrsRef.current.left.size > 0;
      const rawRight = keysRef.current.right || touchPtrsRef.current.right.size > 0;
      const rawJumpHeld = keysRef.current.jumpHeld || touchPtrsRef.current.jump.size > 0;

      let dir = (rawRight ? 1 : 0) - (rawLeft ? 1 : 0);
      if (s.reversed) dir = -dir;
      if (dir !== 0) {
        s.facing = dir > 0 ? 1 : -1;
        s.walkPhase += dt * 16;
      }
      const targetVx = dir * MOVE_SPEED;
      s.vx += (targetVx - s.vx) * Math.min(1, dt * (s.grounded ? 18 : 11));

      // Move X & resolve collision
      s.px += s.vx * dt;
      s.px = Math.max(0, Math.min(W - PW, s.px));
      for (const b of s.runtime.blocks) {
        if (b.gone) continue;
        if (rectsOverlap(s.px, s.py, PW, PH, b.x, b.y, b.w, b.h)) {
          if (b.kind === "crush" && b.crushState === "down") {
            killPlayer();
            return;
          }
          if (s.vx > 0) s.px = b.x - PW;
          else if (s.vx < 0) s.px = b.x + b.w;
          s.vx = 0;
        }
      }

      // Gravity + jump buffering + coyote time (handles inverted gravity cleanly!)
      if (s.grounded) s.coyote = 0.11;
      else s.coyote = Math.max(0, s.coyote - dt);
      jumpBufRef.current = Math.max(0, jumpBufRef.current - dt);

      if (jumpBufRef.current > 0 && s.coyote > 0) {
        s.vy = JUMP_VEL * s.gravDir;
        s.grounded = false;
        s.coyote = 0;
        jumpBufRef.current = 0;
        s.squash = 1.24;
        sfx.move();
        spawnBurst(s.px + PW / 2, s.gravDir === 1 ? s.py + PH : s.py, "#faf9f5", 6);
      }

      if (!rawJumpHeld && s.vy * s.gravDir < -180) {
        s.vy *= 0.85;
      }

      s.vy = Math.max(-820, Math.min(820, s.vy + GRAVITY * s.gravDir * dt));
      s.py += s.vy * dt;

      const wasGrounded = s.grounded;
      s.grounded = false;
      for (const b of s.runtime.blocks) {
        if (b.gone) continue;
        if (rectsOverlap(s.px, s.py, PW, PH, b.x, b.y, b.w, b.h)) {
          const fallingTowardGround = s.vy * s.gravDir >= 0;
          if (fallingTowardGround) {
            if (b.kind === "crush" && b.crushState === "down") {
              killPlayer();
              return;
            }
            s.py = s.gravDir === 1 ? b.y - PH : b.y + b.h;
            if (b.kind === "spring") {
              s.vy = -700 * s.gravDir;
              s.grounded = false;
              sfx.flip();
              spawnBurst(b.x + b.w / 2, b.y, "#4d7c58", 8);
            } else {
              s.vy = 0;
              s.grounded = true;
              if (!wasGrounded) {
                s.squash = 0.78;
                spawnBurst(s.px + PW / 2, s.gravDir === 1 ? s.py + PH : s.py, "#d8c49a", 5);
              }
              if (b.kind === "crumble") b.triggered = true;
            }
          } else {
            s.py = s.gravDir === 1 ? b.y + b.h : b.y - PH;
            s.vy = 0;
            if (b.kind === "crush" && b.crushState === "down") {
              killPlayer();
              return;
            }
          }
        }
      }

      s.squash += (1 - s.squash) * Math.min(1, dt * 14);

      if (s.py > H + 35 || s.py < -55) {
        killPlayer();
        return;
      }

      // Spikes (supports both upward & downward ceiling spikes!)
      for (const sp of s.runtime.spikes) {
        if (sp.rise < 0.35) continue;
        const effH = sp.h * sp.rise;
        const topY = sp.dir === "up" ? sp.y + (sp.h - effH) : sp.y;
        if (rectsOverlap(s.px + 4, s.py + 4, PW - 8, PH - 6, sp.x + 3, topY + 2, sp.w - 6, effH - 2)) {
          killPlayer();
          return;
        }
      }

      // Saws
      for (const saw of level.saws) {
        const wave = Math.sin(s.time * saw.speed);
        const sx = saw.cx + saw.dx * wave;
        const sy = saw.cy + saw.dy * wave;
        const nearX = Math.max(s.px + 3, Math.min(sx, s.px + PW - 3));
        const nearY = Math.max(s.py + 3, Math.min(sy, s.py + PH - 3));
        if (Math.hypot(sx - nearX, sy - nearY) < saw.r - 3) {
          killPlayer();
          return;
        }
      }

      // Checkpoint capture
      if (level.checkpoint && !checkpointReachedRef.current) {
        if (rectsOverlap(s.px, s.py, PW, PH, level.checkpoint.x - 14, level.checkpoint.y - 36, 28, 36)) {
          checkpointReachedRef.current = true;
          sfx.check();
          spawnBurst(level.checkpoint.x, level.checkpoint.y - 20, "#4d7c58", 10);
        }
      }

      // Exit Door victory!
      if (rectsOverlap(s.px, s.py, PW, PH, s.runtime.doorX + 4, s.runtime.doorY + 4, level.door.w - 8, level.door.h - 4)) {
        s.winTimer = 0.38;
        sfx.flip();
        spawnBurst(s.runtime.doorX + level.door.w / 2, s.runtime.doorY + level.door.h / 2, "#faf9f5", 16);
      }
    }

    function draw() {
      if (!ctx) return;
      const s = simRef.current;
      const level = activeLevelRef.current;

      ctx.save();
      if (shakeRef.current > 0.2) {
        ctx.translate(
          (Math.random() - 0.5) * shakeRef.current,
          (Math.random() - 0.5) * shakeRef.current
        );
      }

      // Backdrop shifts tint subtly when reversed curse or inverted gravity is active!
      ctx.fillStyle = s.gravDir === -1 ? "#dfd0ec" : s.reversed ? "#ecd2d0" : "#e8cf8a";
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = "rgba(20,20,19,0.06)";
      ctx.lineWidth = 1;
      for (let x = 0; x < W; x += 40) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let y = 0; y < H; y += 40) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }

      // Trick zones overlay
      for (const z of level.zones || []) {
        ctx.fillStyle =
          z.effect === "reverse_controls"
            ? "rgba(185, 74, 62, 0.14)"
            : "rgba(110, 92, 130, 0.22)";
        ctx.fillRect(z.x, z.y, z.w, z.h);
        ctx.fillStyle = "#141413";
        ctx.font = "bold 10px monospace";
        ctx.fillText(z.effect === "reverse_controls" ? "⇄ CURSED" : z.effect === "flip_gravity" ? "↑ FLIP" : "↓ NORM", z.x + 6, z.y + 16);
      }

      // Checkpoint flag
      if (level.checkpoint) {
        const cxPos = level.checkpoint.x;
        const cyPos = level.checkpoint.y;
        ctx.strokeStyle = "#141413";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cxPos, cyPos);
        ctx.lineTo(cxPos, cyPos - 34);
        ctx.stroke();
        ctx.fillStyle = checkpointReachedRef.current ? "#4d7c58" : "#87867f";
        ctx.beginPath();
        ctx.moveTo(cxPos, cyPos - 34);
        ctx.lineTo(cxPos + 20, cyPos - 26);
        ctx.lineTo(cxPos, cyPos - 18);
        ctx.closePath();
        ctx.fill();
      }

      // Exit Door
      ctx.fillStyle = "#faf9f5";
      ctx.strokeStyle = "#141413";
      ctx.lineWidth = 3;
      ctx.fillRect(s.runtime.doorX, s.runtime.doorY, level.door.w, level.door.h);
      ctx.strokeRect(s.runtime.doorX, s.runtime.doorY, level.door.w, level.door.h);
      ctx.fillStyle = "#141413";
      ctx.beginPath();
      ctx.arc(s.runtime.doorX + level.door.w - 9, s.runtime.doorY + level.door.h / 2, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Bait Coins
      for (const coin of s.runtime.coins) {
        if (coin.taken) continue;
        ctx.fillStyle = "#f1cf6d";
        ctx.strokeStyle = "#141413";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(coin.x, coin.y + Math.sin(s.time * 5) * 3, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Blocks
      for (const b of s.runtime.blocks) {
        if (b.gone) continue;
        let ox = 0;
        if ((b.kind === "crumble" || b.kind === "ghost") && b.triggered && b.timer < (b.delay || 0.3)) {
          ox = Math.sin(s.time * 70) * 2.5;
        }
        ctx.globalAlpha = b.kind === "ghost" ? 0.55 : 1;
        ctx.fillStyle =
          b.kind === "fall" || b.kind === "crumble"
            ? "#8f3d2e"
            : b.kind === "crush"
              ? "#30302e"
              : b.kind === "spring"
                ? "#4d7c58"
                : b.kind === "false_wall"
                  ? "#5e5d59"
                  : "#141413";
        ctx.fillRect(b.x + ox, b.y, b.w, b.h);
        ctx.globalAlpha = 1;
        if (b.kind === "moving") {
          ctx.fillStyle = "#faf9f5";
          ctx.fillRect(b.x + 12, b.y + 7, b.w - 24, 4);
        }
        if (b.kind === "spring") {
          ctx.fillStyle = "#e6c77a";
          ctx.fillRect(b.x, b.y, b.w, 4);
        }
        if (b.kind === "crush") {
          ctx.fillStyle = "#b84339";
          ctx.fillRect(b.x, b.y + b.h - 6, b.w, 6);
        }
      }

      // Spikes (Up & Down)
      for (const sp of s.runtime.spikes) {
        if (sp.rise <= 0.02) continue;
        const count = Math.max(1, Math.floor(sp.w / 14));
        const sw = sp.w / count;
        const effH = sp.h * sp.rise;
        ctx.fillStyle = "#b84339";
        ctx.strokeStyle = "#141413";
        ctx.lineWidth = 1.2;
        for (let i = 0; i < count; i++) {
          ctx.beginPath();
          if (sp.dir === "up") {
            ctx.moveTo(sp.x + i * sw, sp.y + sp.h);
            ctx.lineTo(sp.x + i * sw + sw / 2, sp.y + sp.h - effH);
            ctx.lineTo(sp.x + (i + 1) * sw, sp.y + sp.h);
          } else {
            ctx.moveTo(sp.x + i * sw, sp.y);
            ctx.lineTo(sp.x + i * sw + sw / 2, sp.y + effH);
            ctx.lineTo(sp.x + (i + 1) * sw, sp.y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Saws
      for (const saw of level.saws) {
        const wave = Math.sin(s.time * saw.speed);
        const sx = saw.cx + saw.dx * wave;
        const sy = saw.cy + saw.dy * wave;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(s.time * 8);
        ctx.fillStyle = "#b84339";
        ctx.strokeStyle = "#141413";
        ctx.lineWidth = 2;
        ctx.beginPath();
        const teeth = 10;
        for (let i = 0; i < teeth * 2; i++) {
          const rad = i % 2 === 0 ? saw.r : saw.r * 0.72;
          const a = (Math.PI * i) / teeth;
          const px = Math.cos(a) * rad;
          const py = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#faf9f5";
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Player Hero
      if (s.deadTimer <= 0) {
        ctx.save();
        const cx = s.px + PW / 2;
        const anchorY = s.gravDir === 1 ? s.py + PH : s.py;
        ctx.translate(cx, anchorY);
        ctx.scale(1 / s.squash, s.squash * s.gravDir);
        const bob = s.grounded && Math.abs(s.vx) > 20 ? Math.sin(s.walkPhase) * 2 : 0;

        ctx.fillStyle = "#141413";
        ctx.beginPath();
        ctx.roundRect(-PW / 2, -PH + bob, PW, PH - 4, 5);
        ctx.fill();

        const eyeShift = s.facing * 2.5;
        ctx.fillStyle = s.reversed ? "#f1cf6d" : "#faf9f5";
        ctx.beginPath();
        ctx.arc(-4.5 + eyeShift, -PH + 11 + bob, 3, 0, Math.PI * 2);
        ctx.arc(4.5 + eyeShift, -PH + 11 + bob, 3, 0, Math.PI * 2);
        ctx.fill();

        const stride = s.grounded && Math.abs(s.vx) > 20 ? Math.sin(s.walkPhase) * 3 : 0;
        ctx.fillStyle = "#141413";
        ctx.fillRect(-9 + stride, -5, 6, 5);
        ctx.fillRect(3 - stride, -5, 6, 5);
        ctx.restore();
      }

      for (const p of particlesRef.current) {
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    const loop = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      step(dt);
      draw();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [loadLevelDef, loadCampaignStage, autoTier]);

  const currentLevel = playMode === "auto" ? activeAutoLevel : LEVEL_DEVIL_STAGES[stageIdx];

  const bindTouch = (btn: "left" | "right" | "jump") => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      touchPtrsRef.current[btn].add(e.pointerId);
      if (btn === "jump") jumpBufRef.current = 0.14;
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      touchPtrsRef.current[btn].delete(e.pointerId);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      touchPtrsRef.current[btn].delete(e.pointerId);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      touchPtrsRef.current[btn].delete(e.pointerId);
    },
  });

  return (
    <div className="w-full max-w-[820px] mx-auto flex flex-col gap-3.5 board-lock touch-game">
      {/* Mode & Auto-Generator Bar */}
      <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            variant={playMode === "campaign" ? "primary" : "small"}
            onClick={() => {
              setPlayMode("campaign");
              loadCampaignStage(stageIdx, false);
            }}
          >
            Campaign ({LEVEL_DEVIL_STAGES.length})
          </Button>
          <Button
            variant={playMode === "auto" ? "primary" : "small"}
            onClick={() => startNewAutoLevel(autoSeed, autoTier, false)}
          >
            <Sparkles className="w-3.5 h-3.5" /> Auto Generator
          </Button>
        </div>

        {playMode === "auto" && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(["spicy", "brutal", "insane"] as GeneratorTier[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => startNewAutoLevel(autoSeed, t, true)}
                className={cx(
                  "h-7 px-2.5 rounded-full type-mono-xs capitalize border cursor-pointer",
                  autoTier === t
                    ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                    : "bg-[var(--bg-canvas)] border-[var(--line)]"
                )}
              >
                {t}
              </button>
            ))}
            <Button
              variant="small"
              onClick={() => startNewAutoLevel(Math.floor(1000 + Math.random() * 8999), autoTier, true)}
            >
              <Shuffle className="w-3.5 h-3.5" /> Randomize
            </Button>
          </div>
        )}
      </div>

      {/* Fixed-height Stage Header */}
      <div className="rounded-[12px] bg-[var(--bg-card)] border border-[var(--line)] px-4 py-2.5 min-h-[64px] flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="type-mono-xs text-[var(--fg-subtle)]">
            {playMode === "auto"
              ? `AUTO ${currentLevel.seedTag || ""} · CLEARED ${autoCleared}`
              : `STAGE ${currentLevel.id} / ${LEVEL_DEVIL_STAGES.length}`}
          </span>
          <h2 className="type-title-sm truncate">{currentLevel.name}</h2>
          <p className="type-caption text-[var(--fg-muted)] truncate">{currentLevel.hint}</p>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <span className="type-mono-xs text-[var(--fg-muted)]">DEATHS: {deaths}</span>
          <span className="type-mono-xs text-[var(--fg-muted)]">{elapsedSec}S</span>
          <Button variant="small" onClick={retryCurrent}>
            <RotateCcw className="w-3.5 h-3.5" /> Retry
          </Button>
        </div>
      </div>

      {/* Responsive Stage Canvas */}
      <div className="relative w-full aspect-[800/420] rounded-[12px] overflow-hidden border-2 border-[#141413] bg-[#e8cf8a]">
        <canvas ref={canvasRef} width={W} height={H} className="w-full h-full block touch-none" />

        {completedAll && playMode === "campaign" && (
          <div className="absolute inset-0 bg-[#141413]/88 text-[#faf9f5] flex flex-col items-center justify-center p-6 text-center animate-fade-in">
            <Trophy className="w-8 h-8 text-[#e6c77a] mb-2" />
            <h3 className="type-heading-lg">All {LEVEL_DEVIL_STAGES.length} Stages Cleared!</h3>
            <p className="type-mono-xs text-[#b0aea5] mt-2">
              {deaths} DEATHS · {elapsedSec} SECONDS
            </p>
            <div className="mt-5 flex flex-wrap gap-2 justify-center">
              <Button variant="light" onClick={triggerRestartAll}>Replay Campaign</Button>
              <Button variant="graphite" onClick={() => startNewAutoLevel(Math.floor(1000 + Math.random() * 8999), "brutal", false)}>
                Try Auto Endless
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Ergonomic Multi-Touch Thumb Controls (mobile & desktop friendly) */}
      <div className="flex items-center justify-between gap-3 select-none">
        <div className="flex gap-2.5">
          <button
            type="button"
            aria-label="Move left"
            {...bindTouch("left")}
            className="w-[70px] h-[58px] sm:w-16 sm:h-12 rounded-[14px] bg-[var(--bg-card)] border-2 border-[var(--line-strong)] active:bg-[#141413] active:text-[#faf9f5] flex items-center justify-center touch-none cursor-pointer"
          >
            <ArrowLeft className="w-6 h-6" />
          </button>
          <button
            type="button"
            aria-label="Move right"
            {...bindTouch("right")}
            className="w-[70px] h-[58px] sm:w-16 sm:h-12 rounded-[14px] bg-[var(--bg-card)] border-2 border-[var(--line-strong)] active:bg-[#141413] active:text-[#faf9f5] flex items-center justify-center touch-none cursor-pointer"
          >
            <ArrowRight className="w-6 h-6" />
          </button>
        </div>

        <button
          type="button"
          onClick={retryCurrent}
          aria-label="Quick retry stage"
          className="h-12 px-3.5 rounded-[12px] bg-[var(--bg-strong)] border border-[var(--line-strong)] type-mono-xs inline-flex items-center gap-1 cursor-pointer sm:hidden"
        >
          <RotateCcw className="w-3.5 h-3.5" /> R
        </button>

        <span className="hidden md:inline-flex items-center gap-1.5 type-mono-xs text-[var(--fg-subtle)]">
          A/D OR ARROWS · SPACE TO JUMP · R RETRY
        </span>

        <button
          type="button"
          aria-label="Jump"
          {...bindTouch("jump")}
          className="w-[104px] h-[58px] sm:w-24 sm:h-12 rounded-[14px] bg-[#141413] text-[#faf9f5] active:scale-95 flex items-center justify-center gap-1.5 type-title-sm touch-none cursor-pointer"
        >
          <ArrowUp className="w-5 h-5" /> Jump
        </button>
      </div>

      {/* Campaign Stage Picker */}
      {playMode === "campaign" && (
        <div className="flex items-center gap-1.5 pt-2 border-t border-[var(--line)] overflow-x-auto no-scrollbar">
          <span className="type-mono-xs text-[var(--fg-subtle)] shrink-0">STAGE</span>
          <div className="flex items-center gap-1">
            {LEVEL_DEVIL_STAGES.map((st, idx) => (
              <button
                key={st.id}
                type="button"
                onClick={() => loadCampaignStage(idx, false)}
                className={cx(
                  "w-7 h-7 sm:w-8 sm:h-8 rounded-[7px] type-mono-xs cursor-pointer border transition-colors shrink-0",
                  idx === stageIdx
                    ? "bg-[#141413] text-[#faf9f5] border-[#141413]"
                    : "bg-[var(--bg-card)] border-[var(--line)] hover:bg-[var(--bg-strong)]"
                )}
              >
                {st.id}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
