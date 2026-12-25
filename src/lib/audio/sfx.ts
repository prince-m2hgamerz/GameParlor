"use client";

import { useSettingsStore } from "@/stores/settingsStore";

let sharedCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (useSettingsStore.getState().soundMuted) return null;
  if (!sharedCtx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => undefined);
  }
  return sharedCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = "triangle",
  gainPeak = 0.08,
  endFreq?: number
) {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export const sfx = {
  move() {
    playTone(320, 0.06, "triangle", 0.06, 220);
  },
  place() {
    playTone(240, 0.07, "sine", 0.07, 160);
  },
  capture() {
    playTone(480, 0.08, "triangle", 0.09, 180);
    setTimeout(() => playTone(260, 0.09, "sine", 0.06, 120), 40);
  },
  dice() {
    [0, 55, 115, 185].forEach((delay, idx) => {
      setTimeout(() => playTone(280 + idx * 70, 0.045, "square", 0.035, 190), delay);
    });
  },
  flip() {
    playTone(420, 0.055, "sine", 0.05, 580);
  },
  hit() {
    playTone(170, 0.22, "sawtooth", 0.08, 65);
  },
  miss() {
    playTone(340, 0.14, "sine", 0.04, 150);
  },
  check() {
    playTone(540, 0.12, "triangle", 0.08);
    setTimeout(() => playTone(680, 0.14, "triangle", 0.07), 90);
  },
  win() {
    [392, 493.88, 587.33, 783.99].forEach((f, idx) => {
      setTimeout(() => playTone(f, 0.24, "triangle", 0.07), idx * 90);
    });
  },
  lose() {
    [349.23, 311.13, 261.63].forEach((f, idx) => {
      setTimeout(() => playTone(f, 0.22, "sine", 0.06), idx * 110);
    });
  },
  invalid() {
    playTone(140, 0.12, "sawtooth", 0.045, 110);
  },
};
