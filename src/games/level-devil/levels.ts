export interface RectBlock {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: "solid" | "fall" | "crumble" | "false_wall" | "moving" | "crush" | "spring" | "ghost";
  /** Optional trigger X coordinate when trap activates */
  triggerX?: number;
  /** Optional movement delta */
  moveDx?: number;
  moveDy?: number;
  speed?: number;
  delay?: number;
}

export interface SpikeTrap {
  x: number;
  y: number;
  w: number;
  h: number;
  dir: "up" | "down";
  hidden?: boolean;
  triggerX?: number;
  triggerRange?: number;
}

export interface SawTrap {
  cx: number;
  cy: number;
  r: number;
  dx: number;
  dy: number;
  speed: number;
}

export interface TrickZone {
  x: number;
  y: number;
  w: number;
  h: number;
  effect: "flip_gravity" | "reverse_controls" | "normal_gravity";
}

export interface BaitCoin {
  x: number;
  y: number;
  triggerSpikeIdx?: number;
}

export interface Checkpoint {
  x: number;
  y: number;
}

export interface LevelDef {
  id: number;
  name: string;
  hint: string;
  spawn: { x: number; y: number };
  door: { x: number; y: number; w: number; h: number; shy?: boolean; shiftX?: number };
  blocks: RectBlock[];
  spikes: SpikeTrap[];
  saws: SawTrap[];
  zones?: TrickZone[];
  baitCoins?: BaitCoin[];
  checkpoint?: Checkpoint;
  seedTag?: string;
}

/**
 * 16 handcrafted original trap-platformer stages on a crisp 800x420 canvas.
 */
export const LEVEL_DEVIL_STAGES: LevelDef[] = [
  {
    id: 1,
    name: "Trust the Floor",
    hint: "Not every bridge stays put.",
    spawn: { x: 64, y: 270 },
    door: { x: 710, y: 264, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 280, h: 100, kind: "solid" },
      { x: xGap(280), y: 320, w: 120, h: 24, kind: "fall", triggerX: 258, delay: 0.05 },
      { x: 400, y: 320, w: 400, h: 100, kind: "solid" },
      { x: 520, y: 250, w: 80, h: 20, kind: "solid" },
    ],
    spikes: [
      { x: 540, y: 300, w: 48, h: 20, dir: "up", hidden: true, triggerX: 470 },
    ],
    saws: [],
  },
  {
    id: 2,
    name: "Shy Door",
    hint: "The exit gets nervous.",
    spawn: { x: 60, y: 270 },
    door: { x: 590, y: 264, w: 36, h: 56, shy: true, shiftX: 125 },
    blocks: [
      { x: 0, y: 320, w: 800, h: 100, kind: "solid" },
      { x: 240, y: 260, w: 90, h: 18, kind: "solid" },
    ],
    spikes: [
      { x: 265, y: 300, w: 48, h: 20, dir: "up", hidden: false },
      { x: 420, y: 300, w: 42, h: 20, dir: "up", hidden: true, triggerX: 370 },
      { x: 650, y: 300, w: 40, h: 20, dir: "up", hidden: true, triggerX: 605 },
    ],
    saws: [],
  },
  {
    id: 3,
    name: "Spike Waltz",
    hint: "Sprint, pause, leap.",
    spawn: { x: 54, y: 270 },
    door: { x: 720, y: 264, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 800, h: 100, kind: "solid" },
      { x: 350, y: 224, w: 100, h: 18, kind: "solid" },
      { x: 560, y: 244, w: 72, h: 18, kind: "solid" },
    ],
    spikes: [
      { x: 185, y: 300, w: 40, h: 20, dir: "up", hidden: true, triggerX: 135 },
      { x: 300, y: 300, w: 44, h: 20, dir: "up", hidden: true, triggerX: 255 },
      { x: 465, y: 300, w: 48, h: 20, dir: "up", hidden: false },
      { x: 625, y: 300, w: 42, h: 20, dir: "up", hidden: true, triggerX: 575 },
    ],
    saws: [],
  },
  {
    id: 4,
    name: "Crumble Run",
    hint: "Keep moving — stones break fast.",
    spawn: { x: 48, y: 270 },
    checkpoint: { x: 400, y: 272 },
    door: { x: 722, y: 214, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 120, h: 100, kind: "solid" },
      { x: 155, y: 300, w: 68, h: 20, kind: "crumble", delay: 0.24 },
      { x: 260, y: 280, w: 68, h: 20, kind: "crumble", delay: 0.24 },
      { x: 368, y: 300, w: 80, h: 120, kind: "solid" },
      { x: 488, y: 270, w: 66, h: 20, kind: "crumble", delay: 0.22 },
      { x: 590, y: 245, w: 66, h: 20, kind: "fall", triggerX: 560, delay: 0.14 },
      { x: 690, y: 270, w: 110, h: 150, kind: "solid" },
    ],
    spikes: [
      { x: 700, y: 250, w: 20, h: 20, dir: "up", hidden: true, triggerX: 660 },
    ],
    saws: [],
  },
  {
    id: 5,
    name: "Saw Corridor",
    hint: "Time the blades and ride the lift.",
    spawn: { x: 48, y: 270 },
    checkpoint: { x: 392, y: 292 },
    door: { x: 720, y: 124, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 460, h: 100, kind: "solid" },
      { x: 495, y: 285, w: 92, h: 20, kind: "moving", moveDx: 0, moveDy: -105, speed: 1.4 },
      { x: 640, y: 180, w: 160, h: 240, kind: "solid" },
      { x: 180, y: 225, w: 72, h: 18, kind: "solid" },
    ],
    spikes: [
      { x: 650, y: 160, w: 30, h: 20, dir: "up", hidden: true, triggerX: 580 },
    ],
    saws: [
      { cx: 160, cy: 280, r: 18, dx: 0, dy: -90, speed: 2.3 },
      { cx: 295, cy: 210, r: 18, dx: 0, dy: 82, speed: 2.5 },
      { cx: 612, cy: 230, r: 16, dx: 0, dy: -80, speed: 2.0 },
    ],
  },
  {
    id: 6,
    name: "False Wall",
    hint: "Solid things may lift away.",
    spawn: { x: 52, y: 270 },
    door: { x: 720, y: 264, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 250, h: 100, kind: "solid" },
      { x: 250, y: 320, w: 90, h: 24, kind: "fall", triggerX: 225, delay: 0.08 },
      { x: 340, y: 320, w: 460, h: 100, kind: "solid" },
      { x: 455, y: 180, w: 38, h: 140, kind: "false_wall", triggerX: 385, moveDy: -110 },
      { x: 580, y: 252, w: 68, h: 18, kind: "solid" },
    ],
    spikes: [
      { x: 500, y: 300, w: 46, h: 20, dir: "up", hidden: true, triggerX: 450 },
      { x: 660, y: 300, w: 38, h: 20, dir: "up", hidden: false },
    ],
    saws: [
      { cx: 190, cy: 195, r: 17, dx: 0, dy: 90, speed: 2.1 },
    ],
  },
  {
    id: 7,
    name: "Heavy Ceiling",
    hint: "Bait the slammer, then sprint.",
    spawn: { x: 48, y: 270 },
    checkpoint: { x: 440, y: 292 },
    door: { x: 724, y: 264, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 800, h: 100, kind: "solid" },
      { x: 185, y: 40, w: 96, h: 66, kind: "crush", triggerX: 162, moveDy: 214, speed: 1 },
      { x: 330, y: 250, w: 72, h: 18, kind: "solid" },
      { x: 530, y: 40, w: 104, h: 66, kind: "crush", triggerX: 505, moveDy: 214, speed: 1 },
    ],
    spikes: [
      { x: 345, y: 300, w: 42, h: 20, dir: "up", hidden: false },
      { x: 660, y: 300, w: 42, h: 20, dir: "up", hidden: true, triggerX: 615 },
    ],
    saws: [
      { cx: 485, cy: 170, r: 17, dx: 0, dy: 112, speed: 2.2 },
    ],
  },
  {
    id: 8,
    name: "Mirror Curse",
    hint: "Purple haze reverses Left & Right!",
    spawn: { x: 44, y: 270 },
    checkpoint: { x: 400, y: 292 },
    door: { x: 720, y: 264, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 320, h: 100, kind: "solid" },
      { x: 365, y: 320, w: 145, h: 100, kind: "solid" },
      { x: 560, y: 320, w: 240, h: 100, kind: "solid" },
    ],
    spikes: [
      { x: 245, y: 300, w: 36, h: 20, dir: "up", hidden: false },
      { x: 615, y: 300, w: 44, h: 20, dir: "up", hidden: true, triggerX: 575 },
    ],
    zones: [{ x: 340, y: 120, w: 240, h: 200, effect: "reverse_controls" }],
    saws: [],
  },
  {
    id: 9,
    name: "Greedy Bait",
    hint: "Gold coins aren't always worth touching.",
    spawn: { x: 48, y: 270 },
    door: { x: 718, y: 264, w: 36, h: 56, shy: true, shiftX: -90 },
    blocks: [
      { x: 0, y: 320, w: 800, h: 100, kind: "solid" },
      { x: 225, y: 248, w: 74, h: 18, kind: "solid" },
      { x: 455, y: 240, w: 84, h: 18, kind: "crumble", delay: 0.25 },
    ],
    spikes: [
      { x: 235, y: 300, w: 50, h: 20, dir: "up", hidden: true, triggerX: 9999 },
      { x: 475, y: 300, w: 44, h: 20, dir: "up", hidden: false },
      { x: 625, y: 300, w: 36, h: 20, dir: "up", hidden: true, triggerX: 605 },
    ],
    baitCoins: [{ x: 262, y: 215, triggerSpikeIdx: 0 }],
    saws: [],
  },
  {
    id: 10,
    name: "Skywalker",
    hint: "Purple rings flip gravity upside down!",
    spawn: { x: 48, y: 270 },
    checkpoint: { x: 410, y: 95 },
    door: { x: 718, y: 264, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 280, h: 100, kind: "solid" },
      { x: 180, y: 30, w: 390, h: 36, kind: "solid" },
      { x: 495, y: 320, w: 305, h: 100, kind: "solid" },
    ],
    spikes: [
      { x: 340, y: 66, w: 42, h: 20, dir: "down", hidden: false },
      { x: 615, y: 300, w: 38, h: 20, dir: "up", hidden: true, triggerX: 575 },
    ],
    zones: [
      { x: 200, y: 180, w: 68, h: 140, effect: "flip_gravity" },
      { x: 490, y: 66, w: 68, h: 160, effect: "normal_gravity" },
    ],
    saws: [],
  },
  {
    id: 11,
    name: "Phantom Bridge",
    hint: "Translucent stones vanish as you arrive!",
    spawn: { x: 48, y: 270 },
    checkpoint: { x: 420, y: 264 },
    door: { x: 722, y: 204, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 140, h: 100, kind: "solid" },
      { x: 180, y: 300, w: 68, h: 18, kind: "spring" },
      { x: 290, y: 260, w: 72, h: 18, kind: "ghost", triggerX: 220 },
      { x: 395, y: 285, w: 76, h: 135, kind: "solid" },
      { x: 515, y: 260, w: 76, h: 18, kind: "moving", moveDx: 60, moveDy: 0, speed: 1.9 },
      { x: 680, y: 260, w: 120, h: 160, kind: "solid" },
    ],
    spikes: [
      { x: 690, y: 240, w: 28, h: 20, dir: "up", hidden: true, triggerX: 650 },
    ],
    saws: [{ cx: 325, cy: 190, r: 17, dx: 0, dy: 55, speed: 2.3 }],
  },
  {
    id: 12,
    name: "Spring Loaded",
    hint: "Control your bounce away from ceiling teeth.",
    spawn: { x: 46, y: 270 },
    door: { x: 720, y: 264, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 220, h: 100, kind: "solid" },
      { x: 175, y: 304, w: 42, h: 16, kind: "spring" },
      { x: 220, y: 50, w: 280, h: 30, kind: "solid" },
      { x: 310, y: 260, w: 80, h: 20, kind: "crumble", delay: 0.25 },
      { x: 465, y: 304, w: 44, h: 16, kind: "spring" },
      { x: 440, y: 320, w: 360, h: 100, kind: "solid" },
    ],
    spikes: [
      { x: 240, y: 80, w: 96, h: 20, dir: "down", hidden: false },
      { x: 560, y: 300, w: 50, h: 20, dir: "up", hidden: true, triggerX: 520 },
    ],
    saws: [],
  },
  {
    id: 13,
    name: "Twin Slammers",
    hint: "Bait left slammer, sprint under the right.",
    spawn: { x: 42, y: 270 },
    checkpoint: { x: 410, y: 292 },
    door: { x: 726, y: 264, w: 36, h: 56, shy: true, shiftX: -82 },
    blocks: [
      { x: 0, y: 320, w: 800, h: 100, kind: "solid" },
      { x: 155, y: 40, w: 88, h: 66, kind: "crush", triggerX: 135, moveDy: 214, speed: 1 },
      { x: 290, y: 40, w: 88, h: 66, kind: "crush", triggerX: 275, moveDy: 214, speed: 1 },
      { x: 495, y: 246, w: 68, h: 18, kind: "fall", triggerX: 465, delay: 0.1 },
    ],
    spikes: [
      { x: 500, y: 300, w: 56, h: 20, dir: "up", hidden: false },
      { x: 645, y: 300, w: 36, h: 20, dir: "up", hidden: true, triggerX: 625 },
    ],
    saws: [{ cx: 445, cy: 175, r: 17, dx: 0, dy: 105, speed: 2.4 }],
  },
  {
    id: 14,
    name: "Upside Down",
    hint: "Gravity flips mid-gap — stick to the ceiling!",
    spawn: { x: 44, y: 270 },
    checkpoint: { x: 415, y: 80 },
    door: { x: 722, y: 66, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 230, h: 100, kind: "solid" },
      { x: 210, y: 30, w: 590, h: 36, kind: "solid" },
      { x: 530, y: 120, w: 34, h: 110, kind: "false_wall", triggerX: 455, moveDy: -95 },
    ],
    spikes: [
      { x: 340, y: 66, w: 46, h: 20, dir: "down", hidden: true, triggerX: 300 },
      { x: 625, y: 66, w: 46, h: 20, dir: "down", hidden: false },
    ],
    zones: [{ x: 155, y: 180, w: 72, h: 140, effect: "flip_gravity" }],
    saws: [{ cx: 475, cy: 165, r: 16, dx: 0, dy: -75, speed: 2.3 }],
  },
  {
    id: 15,
    name: "Backwards Chase",
    hint: "Reversed controls + sliding saws!",
    spawn: { x: 44, y: 270 },
    checkpoint: { x: 390, y: 292 },
    door: { x: 720, y: 224, w: 36, h: 56 },
    blocks: [
      { x: 0, y: 320, w: 210, h: 100, kind: "solid" },
      { x: 210, y: 320, w: 96, h: 22, kind: "fall", triggerX: 185, delay: 0.08 },
      { x: 340, y: 320, w: 120, h: 100, kind: "solid" },
      { x: 500, y: 280, w: 70, h: 18, kind: "crumble", delay: 0.25 },
      { x: 615, y: 280, w: 185, h: 140, kind: "solid" },
    ],
    spikes: [
      { x: 635, y: 260, w: 42, h: 20, dir: "up", hidden: true, triggerX: 590 },
    ],
    zones: [{ x: 315, y: 80, w: 310, h: 240, effect: "reverse_controls" }],
    saws: [
      { cx: 255, cy: 195, r: 17, dx: 0, dy: -85, speed: 2.4 },
      { cx: 565, cy: 180, r: 17, dx: 45, dy: 0, speed: 2.4 },
    ],
  },
  {
    id: 16,
    name: "The Devil's Gauntlet",
    hint: "Every dirty trick combined. Good luck.",
    spawn: { x: 42, y: 270 },
    checkpoint: { x: 392, y: 292 },
    door: { x: 615, y: 214, w: 36, h: 56, shy: true, shiftX: 112 },
    blocks: [
      { x: 0, y: 320, w: 175, h: 100, kind: "solid" },
      { x: 175, y: 320, w: 96, h: 22, kind: "fall", triggerX: 148, delay: 0.08 },
      { x: 271, y: 300, w: 66, h: 20, kind: "crumble", delay: 0.22 },
      { x: 362, y: 320, w: 80, h: 100, kind: "solid" },
      { x: 480, y: 290, w: 72, h: 20, kind: "moving", moveDx: 0, moveDy: -60, speed: 1.9 },
      { x: 585, y: 270, w: 215, h: 150, kind: "solid" },
      { x: 215, y: 40, w: 70, h: 58, kind: "crush", triggerX: 195, moveDy: 205, speed: 1 },
    ],
    spikes: [
      { x: 655, y: 250, w: 36, h: 20, dir: "up", hidden: true, triggerX: 612 },
    ],
    baitCoins: [{ x: 145, y: 235 }],
    saws: [
      { cx: 235, cy: 205, r: 17, dx: 0, dy: -85, speed: 2.5 },
      { cx: 515, cy: 170, r: 17, dx: 55, dy: 0, speed: 2.2 },
    ],
  },
];

function xGap(v: number) {
  return v;
}
