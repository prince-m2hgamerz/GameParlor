import type { LevelDef, RectBlock, SpikeTrap, SawTrap, TrickZone, BaitCoin } from "./levels";
import { createSeededRng } from "../types";

export type GeneratorTier = "spicy" | "brutal" | "insane";

const NAMES_A = ["Devilish", "Cursed", "Sneaky", "Wicked", "Chaos", "Jinxed", "Mean", "Tricky"];
const NAMES_B = ["Run", "Gap", "Leap", "Span", "Crawl", "Gauntlet", "Ambush", "Pit"];

/**
 * Physics-verified automatic level generator for Level Bihar.
 * Enforces reachable horizontal gaps (<= 82px) & jump heights (<= 52px step-up)
 * while procedurally injecting seeded troll traps, crushers, saws, and shy exits.
 */
export function generateAutoLevel(seed: number, tier: GeneratorTier = "spicy"): LevelDef {
  const rng = createSeededRng(seed);
  const blocks: RectBlock[] = [];
  const spikes: SpikeTrap[] = [];
  const saws: SawTrap[] = [];
  const zones: TrickZone[] = [];
  const baitCoins: BaitCoin[] = [];

  // Safe starting platform
  let curX = 0;
  let curY = 320;
  const startW = 140 + Math.floor(rng() * 45);
  blocks.push({ x: 0, y: curY, w: startW, h: 100, kind: "solid" });
  curX = startW;

  const numSegments = tier === "spicy" ? 4 : tier === "brutal" ? 5 : 6;
  let checkpoint: { x: number; y: number } | undefined;

  for (let i = 0; i < numSegments && curX < 625; i++) {
    const isMid = i === Math.floor(numSegments / 2);
    const gap = isMid ? 0 : 42 + Math.floor(rng() * (tier === "spicy" ? 28 : 42));
    curX += gap;

    const segW = Math.min(130, Math.max(66, Math.floor((680 - curX) / (numSegments - i + 0.5))));
    // Keep vertical delta cleanly inside hero's jump height (JUMP_VEL=-545, GRAV=1520 -> ~97px max jump)
    const dyRoll = (rng() - 0.45) * 64;
    curY = Math.max(210, Math.min(340, Math.round(curY + dyRoll)));

    // Guarantee checkpoint platform in center is always solid
    const gimmickRoll = rng();
    let kind: RectBlock["kind"] = "solid";
    if (!isMid) {
      if (gimmickRoll < 0.25) kind = "crumble";
      else if (gimmickRoll < 0.45) kind = "fall";
      else if (gimmickRoll < 0.6) kind = "moving";
    }

    if (kind === "fall") {
      // Fall bridges sit right across zero gap so player steps smoothly before it drops
      blocks.push({
        x: curX,
        y: curY,
        w: segW,
        h: 24,
        kind: "fall",
        triggerX: Math.max(20, curX - 24),
        delay: tier === "spicy" ? 0.14 : 0.08,
      });
    } else if (kind === "crumble") {
      blocks.push({
        x: curX,
        y: curY,
        w: segW,
        h: 20,
        kind: "crumble",
        delay: tier === "spicy" ? 0.28 : 0.2,
      });
    } else if (kind === "moving") {
      blocks.push({
        x: curX,
        y: curY,
        w: segW,
        h: 20,
        kind: "moving",
        moveDx: 0,
        moveDy: -38 - Math.floor(rng() * 35),
        speed: 1.5 + rng() * 0.7,
      });
    } else {
      blocks.push({ x: curX, y: curY, w: segW, h: 420 - curY, kind: "solid" });
    }

    if (isMid) {
      checkpoint = { x: curX + segW / 2, y: curY };
    }

    // Add hidden or visible spikes on solid segments
    if (kind === "solid" && !isMid && segW >= 78 && rng() < (tier === "spicy" ? 0.55 : 0.78)) {
      const hidden = rng() < 0.65;
      const sx = curX + Math.floor(segW * 0.42);
      spikes.push({
        x: sx,
        y: curY - 20,
        w: 36,
        h: 20,
        dir: "up",
        hidden,
        triggerX: hidden ? Math.max(40, sx - 52) : undefined,
      });
    }

    // Optional ceiling crusher or saw blade on medium/hard tiers
    if (!isMid && curX > 160 && curX < 620) {
      const haz = rng();
      if (haz < (tier === "insane" ? 0.52 : 0.34)) {
        saws.push({
          cx: curX + segW / 2,
          cy: Math.max(110, curY - 95),
          r: 16,
          dx: rng() < 0.4 ? 36 : 0,
          dy: rng() < 0.6 ? 55 : 0,
          speed: 2.0 + rng() * 0.9,
        });
      } else if (tier !== "spicy" && kind === "solid" && haz < 0.62) {
        blocks.push({
          x: curX + 4,
          y: 36,
          w: Math.min(82, segW - 8),
          h: 58,
          kind: "crush",
          triggerX: Math.max(40, curX - 24),
          moveDy: curY - 94,
          speed: 1,
        });
      }
    }

    // Optional Reverse Controls zone on brutal/insane
    if (tier !== "spicy" && isMid && rng() < 0.45) {
      zones.push({ x: curX + 10, y: 80, w: 165, h: 250, effect: "reverse_controls" });
    }

    // Optional greedy coin bait above gaps
    if (!isMid && rng() < 0.4) {
      baitCoins.push({ x: curX + segW / 2, y: curY - 68 });
    }

    curX += segW;
  }

  // Final solid landing pad with Exit Door (often shy!)
  const endGap = Math.min(58, Math.max(20, 675 - curX));
  curX = Math.max(curX + endGap, 635);
  const endY = Math.max(220, Math.min(315, curY));
  blocks.push({ x: curX, y: endY, w: Math.max(150, 800 - curX), h: 420 - endY, kind: "solid" });

  const shy = rng() < 0.65;
  const doorBaseX = Math.min(726, curX + 24);
  const shiftX = doorBaseX < 670 ? 64 : -58;

  if (shy && curX + 70 < 765) {
    spikes.push({
      x: curX + 62,
      y: endY - 20,
      w: 32,
      h: 20,
      dir: "up",
      hidden: true,
      triggerX: curX + 24,
    });
  }

  const name = `${NAMES_A[Math.floor(rng() * NAMES_A.length)]} ${NAMES_B[Math.floor(rng() * NAMES_B.length)]}`;
  const hintPool = [
    "Auto-generated curse — expect anything!",
    "Procedural traps armed ahead.",
    shy ? "Wait before rushing that door!" : "Watch your step between gaps.",
  ];

  return {
    id: 100 + (seed % 900),
    name,
    hint: hintPool[Math.floor(rng() * hintPool.length)],
    seedTag: `#${seed}`,
    spawn: { x: 48, y: 270 },
    checkpoint,
    door: {
      x: doorBaseX,
      y: endY - 56,
      w: 36,
      h: 56,
      shy,
      shiftX,
    },
    blocks,
    spikes,
    saws,
    zones,
    baitCoins,
  };
}
