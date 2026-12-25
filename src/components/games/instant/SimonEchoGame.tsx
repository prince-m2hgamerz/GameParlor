"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { useSettingsStore } from "@/stores/settingsStore";
import { saveLocalMatch } from "@/lib/local-archive";

interface PadDef {
  id: number;
  label: string;
  freq: number;
  idle: string;
  lit: string;
  corner: string;
}

const PADS: PadDef[] = [
  { id: 0, label: "Red", freq: 329.63, idle: "#b94a3e", lit: "#ef7f72", corner: "rounded-tl-[110px] rounded-tr-[14px] rounded-bl-[14px] rounded-br-[14px]" },
  { id: 1, label: "Green", freq: 392.0, idle: "#4d7c58", lit: "#7ec48c", corner: "rounded-tr-[110px] rounded-tl-[14px] rounded-bl-[14px] rounded-br-[14px]" },
  { id: 2, label: "Gold", freq: 261.63, idle: "#c9952f", lit: "#f3cc6d", corner: "rounded-bl-[110px] rounded-tl-[14px] rounded-tr-[14px] rounded-br-[14px]" },
  { id: 3, label: "Blue", freq: 440.0, idle: "#3d6b99", lit: "#7ab3e6", corner: "rounded-br-[110px] rounded-tl-[14px] rounded-tr-[14px] rounded-bl-[14px]" },
];

let padAudioCtx: AudioContext | null = null;
function playPadTone(freq: number, ms = 260) {
  if (typeof window === "undefined") return;
  if (useSettingsStore.getState().soundMuted) return;
  try {
    if (!padAudioCtx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      padAudioCtx = new AC();
    }
    if (padAudioCtx.state === "suspended") padAudioCtx.resume().catch(() => undefined);
    const now = padAudioCtx.currentTime;
    const osc = padAudioCtx.createOscillator();
    const gain = padAudioCtx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + ms / 1000);
    osc.connect(gain);
    gain.connect(padAudioCtx.destination);
    osc.start(now);
    osc.stop(now + ms / 1000 + 0.03);
  } catch {
    // Ignore Web Audio errors on restricted devices
  }
}

export function SimonEchoGame() {
  const [phase, setPhase] = useState<"idle" | "showing" | "input" | "gameover">("idle");
  const [sequence, setSequence] = useState<number[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [activePad, setActivePad] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("parlor-simon-best") || "0");
    if (saved) setBest(saved);
    return clearTimers;
  }, [clearTimers]);

  const playSequence = useCallback(
    (seq: number[]) => {
      clearTimers();
      setPhase("showing");
      setStepIdx(0);
      setActivePad(null);

      const gap = Math.max(320, 620 - seq.length * 22);
      const flash = Math.max(200, gap - 130);

      seq.forEach((padId, i) => {
        const t1 = window.setTimeout(() => {
          setActivePad(padId);
          playPadTone(PADS[padId].freq, flash);
        }, 380 + i * gap);
        const t2 = window.setTimeout(() => {
          setActivePad(null);
        }, 380 + i * gap + flash);
        timersRef.current.push(t1, t2);
      });

      const doneTimer = window.setTimeout(() => {
        setPhase("input");
      }, 380 + seq.length * gap + 60);
      timersRef.current.push(doneTimer);
    },
    [clearTimers]
  );

  function startGame() {
    clearTimers();
    const first = [Math.floor(Math.random() * 4)];
    setSequence(first);
    setScore(0);
    setStartedAt(Date.now());
    playSequence(first);
  }

  function handlePadPress(padId: number) {
    if (phase !== "input") return;
    setActivePad(padId);
    playPadTone(PADS[padId].freq, 220);
    const offTimer = window.setTimeout(() => setActivePad((cur) => (cur === padId ? null : cur)), 180);
    timersRef.current.push(offTimer);

    if (sequence[stepIdx] !== padId) {
      playPadTone(140, 380);
      setPhase("gameover");
      if (score > best) {
        setBest(score);
        window.localStorage.setItem("parlor-simon-best", String(score));
      }
      saveLocalMatch({
        gameId: "simon-echo",
        mode: "local",
        opponentLabel: `Streak ${score}`,
        result: score >= 5 ? "win" : "loss",
        durationMs: Date.now() - startedAt,
        movesCount: score,
        endedAt: Date.now(),
      });
      return;
    }

    const nextIdx = stepIdx + 1;
    if (nextIdx === sequence.length) {
      const nextScore = sequence.length;
      setScore(nextScore);
      if (nextScore > best) {
        setBest(nextScore);
        window.localStorage.setItem("parlor-simon-best", String(nextScore));
      }
      const nextSeq = [...sequence, Math.floor(Math.random() * 4)];
      setSequence(nextSeq);
      setPhase("showing");
      const nextRoundTimer = window.setTimeout(() => playSequence(nextSeq), 520);
      timersRef.current.push(nextRoundTimer);
    } else {
      setStepIdx(nextIdx);
    }
  }

  return (
    <div className="w-full max-w-[380px] mx-auto flex flex-col items-center gap-5">
      <div className="w-full flex items-center justify-between gap-2">
        <div className="flex gap-2">
          <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 py-1.5 text-center">
            <div className="type-mono-xs text-[var(--fg-subtle)]">STREAK</div>
            <div className="type-title-sm">{score}</div>
          </div>
          <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 py-1.5 text-center">
            <div className="type-mono-xs text-[var(--fg-subtle)]">BEST</div>
            <div className="type-title-sm">{best}</div>
          </div>
        </div>
        <span className="type-mono-xs text-[var(--fg-muted)]">
          {phase === "showing" ? "WATCH" : phase === "input" ? `TAP ${stepIdx + 1}/${sequence.length}` : phase === "gameover" ? "MISSED" : "READY"}
        </span>
      </div>

      {/* Four-pad console */}
      <div className="relative w-full aspect-square max-w-[320px] p-3.5 rounded-full bg-[#141413] border-4 border-[#30302e] grid grid-cols-2 gap-3 select-none">
        {PADS.map((pad) => {
          const isLit = activePad === pad.id;
          return (
            <button
              key={pad.id}
              type="button"
              disabled={phase !== "input"}
              onClick={() => handlePadPress(pad.id)}
              aria-label={`${pad.label} pad`}
              className={cx(
                "w-full h-full transition-all duration-100 cursor-pointer disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-[#faf9f5]",
                pad.corner,
                isLit ? "scale-[0.98]" : "hover:brightness-110 active:scale-[0.97]"
              )}
              style={{
                backgroundColor: isLit ? pad.lit : pad.idle,
                boxShadow: isLit ? `0 0 28px ${pad.lit}` : "none",
              }}
            />
          );
        })}

        {/* Center hub */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[92px] h-[92px] rounded-full bg-[#faf9f5] border-4 border-[#141413] flex flex-col items-center justify-center text-[#141413]">
          {phase === "idle" || phase === "gameover" ? (
            <button
              type="button"
              onClick={startGame}
              className="w-full h-full rounded-full flex flex-col items-center justify-center gap-0.5 cursor-pointer hover:bg-[#e8e6dc] transition-colors"
            >
              {phase === "gameover" ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span className="type-mono-xs font-semibold">{phase === "gameover" ? "RETRY" : "START"}</span>
            </button>
          ) : (
            <>
              <span className="type-mono-xs text-[#5e5d59]">ROUND</span>
              <span className="type-heading-sm leading-none">{sequence.length}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {(phase === "idle" || phase === "gameover") ? (
          <Button variant="primary" onClick={startGame}>
            {phase === "gameover" ? "Play again" : "Start Echo"}
          </Button>
        ) : (
          <Button variant="small" onClick={startGame}>
            <RotateCcw className="w-3.5 h-3.5" /> Restart
          </Button>
        )}
      </div>

      {phase === "gameover" && (
        <p className="type-caption text-[var(--fg-muted)] text-center">
          You remembered {score} {score === 1 ? "step" : "steps"}. Tap Play again to beat your best ({best}).
        </p>
      )}
    </div>
  );
}
