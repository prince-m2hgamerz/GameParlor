"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Delete, RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

const WORDS = [
  "APPLE", "BOARD", "BRICK", "CHAIR", "CHESS", "CLEAN", "CLOCK", "CLOUD", "CRAFT", "CRANE",
  "DANCE", "DREAM", "DRIVE", "EARTH", "EMBER", "FIELD", "FLAME", "FLOOR", "FRAME", "FRESH",
  "GLASS", "GRAIN", "GRAND", "GREEN", "GUARD", "GUIDE", "HAPPY", "HEART", "HOUSE", "INDEX",
  "JUDGE", "KNIGHT".slice(0, 5), "LASER", "LIGHT", "LOGIC", "LUCKY", "MAGIC", "MAPLE", "MARCH", "MATCH",
  "METAL", "MIGHT", "MODEL", "MONEY", "MOUNT", "MUSIC", "NIGHT", "NORTH", "OCEAN", "ORDER",
  "PAINT", "PAPER", "PEARL", "PIECE", "PILOT", "PLANT", "PLATE", "POINT", "POWER", "PRIZE",
  "QUEEN", "QUICK", "QUIET", "RADIO", "RANGE", "RIVER", "ROUND", "ROUTE", "SCALE", "SCORE",
  "SHAPE", "SHARE", "SHARK", "SHELF", "SHIFT", "SHINE", "SHORE", "SIGHT", "SKILL", "SMART",
  "SMILE", "SNAKE", "SOLAR", "SOUND", "SOUTH", "SPACE", "SPARK", "SPEED", "STAGE", "STAMP",
  "STAND", "START", "STEAM", "STONE", "STORE", "STORM", "STORY", "STUDY", "STYLE", "SUGAR",
  "SWEET", "TABLE", "THINK", "TIGER", "TIMER", "TITLE", "TOAST", "TOKEN", "TOWER", "TRACE",
  "TRACK", "TRAIN", "TREND", "TRICK", "TRUST", "UNION", "UNITY", "VALUE", "VOICE", "WATCH",
  "WATER", "WHEEL", "WORLD", "WORTH", "WRITE", "YIELD", "ZEBRA",
].filter((w) => w.length === 5 && /^[A-Z]+$/.test(w));

const UNIQUE_WORDS = Array.from(new Set(WORDS));

type Mark = "correct" | "present" | "absent";

function scoreGuess(guess: string, target: string): Mark[] {
  const result: Mark[] = Array(5).fill("absent");
  const remaining: Record<string, number> = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === target[i]) {
      result[i] = "correct";
    } else {
      remaining[target[i]] = (remaining[target[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (result[i] === "correct") continue;
    const ch = guess[i];
    if ((remaining[ch] || 0) > 0) {
      result[i] = "present";
      remaining[ch] -= 1;
    }
  }
  return result;
}

const KB_ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "DEL"],
];

function pickWord(): string {
  return UNIQUE_WORDS[Math.floor(Math.random() * UNIQUE_WORDS.length)];
}

export function WordGuessGame() {
  const [target, setTarget] = useState<string>(() => pickWord());
  const [guesses, setGuesses] = useState<string[]>([]);
  const [current, setCurrent] = useState("");
  const [status, setStatus] = useState<"playing" | "won" | "lost">("playing");
  const [notice, setNotice] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [startedAt, setStartedAt] = useState(Date.now());

  useEffect(() => {
    const saved = Number(window.localStorage.getItem("parlor-wordguess-streak") || "0");
    if (saved) setStreak(saved);
  }, []);

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? null : prev)), 1400);
  }, []);

  const reset = useCallback(() => {
    setTarget(pickWord());
    setGuesses([]);
    setCurrent("");
    setStatus("playing");
    setNotice(null);
    setStartedAt(Date.now());
  }, []);

  const pressKey = useCallback(
    (key: string) => {
      if (status !== "playing") return;
      if (key === "DEL" || key === "BACKSPACE") {
        setCurrent((c) => c.slice(0, -1));
        return;
      }
      if (key === "ENTER") {
        if (current.length !== 5) {
          flashNotice("Type 5 letters");
          sfx.invalid();
          return;
        }
        const nextGuesses = [...guesses, current];
        setGuesses(nextGuesses);
        setCurrent("");
        if (current === target) {
          setStatus("won");
          const nextStreak = streak + 1;
          setStreak(nextStreak);
          window.localStorage.setItem("parlor-wordguess-streak", String(nextStreak));
          sfx.win();
          saveLocalMatch({
            gameId: "word-guess",
            mode: "local",
            opponentLabel: `${nextGuesses.length}/6`,
            result: "win",
            durationMs: Date.now() - startedAt,
            movesCount: nextGuesses.length,
            endedAt: Date.now(),
          });
        } else if (nextGuesses.length >= 6) {
          setStatus("lost");
          setStreak(0);
          window.localStorage.setItem("parlor-wordguess-streak", "0");
          sfx.lose();
          saveLocalMatch({
            gameId: "word-guess",
            mode: "local",
            opponentLabel: target,
            result: "loss",
            durationMs: Date.now() - startedAt,
            movesCount: 6,
            endedAt: Date.now(),
          });
        } else {
          sfx.flip();
        }
        return;
      }
      if (/^[A-Z]$/.test(key) && current.length < 5) {
        setCurrent((c) => c + key);
        sfx.place();
      }
    },
    [status, current, guesses, target, streak, startedAt, flashNotice]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toUpperCase();
      if (k === "ENTER" || k === "BACKSPACE" || /^[A-Z]$/.test(k)) {
        pressKey(k);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pressKey]);

  // Aggregate best known mark per keyboard letter
  const keyMarks: Record<string, Mark> = {};
  const priority: Record<Mark, number> = { absent: 1, present: 2, correct: 3 };
  guesses.forEach((g) => {
    const marks = scoreGuess(g, target);
    for (let i = 0; i < 5; i++) {
      const ch = g[i];
      if (!keyMarks[ch] || priority[marks[i]] > priority[keyMarks[ch]]) {
        keyMarks[ch] = marks[i];
      }
    }
  });

  const markClass = (m?: Mark) =>
    m === "correct"
      ? "bg-[#4d7c58] text-[#faf9f5] border-[#4d7c58]"
      : m === "present"
        ? "bg-[#d4a63a] text-[#141413] border-[#d4a63a]"
        : m === "absent"
          ? "bg-[#5e5d59] text-[#faf9f5] border-[#5e5d59]"
          : "bg-[var(--bg-card)] text-[var(--fg-ink)] border-[var(--line)]";

  return (
    <div className="w-full max-w-[460px] mx-auto flex flex-col items-center gap-4">
      <div className="w-full flex items-center justify-between gap-2">
        <div className="flex items-center gap-3 type-mono-xs text-[var(--fg-muted)]">
          <span>TRY {Math.min(6, guesses.length + (status === "playing" ? 1 : 0))}/6</span>
          <span>STREAK {streak}</span>
        </div>
        <Button variant="small" onClick={reset}>
          <RotateCcw className="w-3.5 h-3.5" /> New word
        </Button>
      </div>

      {/* Fixed height notice slot */}
      <div className="h-6 flex items-center justify-center">
        {notice && (
          <span className="px-3 py-0.5 rounded-full bg-[#141413] text-[#faf9f5] type-mono-xs">{notice}</span>
        )}
        {!notice && status === "won" && (
          <span className="px-3 py-0.5 rounded-full bg-[#4d7c58] text-[#faf9f5] type-mono-xs">SOLVED: {target}</span>
        )}
        {!notice && status === "lost" && (
          <span className="px-3 py-0.5 rounded-full bg-[#b94a3e] text-[#faf9f5] type-mono-xs">WORD WAS: {target}</span>
        )}
      </div>

      {/* 6 × 5 letter grid */}
      <div className="grid grid-rows-6 gap-1.5 w-full max-w-[300px]">
        {Array.from({ length: 6 }).map((_, r) => {
          const submitted = guesses[r];
          const isCurrent = r === guesses.length && status === "playing";
          const rowText = submitted ?? (isCurrent ? current : "");
          const marks = submitted ? scoreGuess(submitted, target) : null;
          return (
            <div key={r} className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: 5 }).map((__, c) => {
                const ch = rowText[c] || "";
                return (
                  <div
                    key={c}
                    className={cx(
                      "aspect-square rounded-[8px] border-2 flex items-center justify-center font-sans font-bold text-xl uppercase transition-colors",
                      marks ? markClass(marks[c]) : ch ? "bg-[var(--bg-card)] border-[#141413] animate-disc-pop" : "bg-[var(--bg-card)] border-[var(--line)]"
                    )}
                  >
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {/* Clue legend */}
      <div className="flex items-center gap-3 type-mono-xs text-[var(--fg-muted)]">
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-[2px] bg-[#4d7c58]" /> Right spot</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-[2px] bg-[#d4a63a]" /> Wrong spot</span>
        <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-[2px] bg-[#5e5d59]" /> Absent</span>
      </div>

      {/* Touch & desktop on-screen keyboard */}
      <div className="w-full flex flex-col gap-1.5 select-none">
        {KB_ROWS.map((row, ri) => (
          <div key={ri} className="flex justify-center gap-1">
            {row.map((k) => {
              const wide = k === "ENTER" || k === "DEL";
              const m = keyMarks[k];
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => pressKey(k)}
                  aria-label={k === "DEL" ? "Delete letter" : k}
                  className={cx(
                    "h-11 sm:h-12 rounded-[6px] border font-semibold text-xs sm:text-sm flex items-center justify-center cursor-pointer active:scale-95 transition-colors",
                    wide ? "px-2.5 sm:px-3.5 text-[11px]" : "flex-1 max-w-[40px]",
                    m ? markClass(m) : "bg-[#e8e6dc] text-[#141413] border-[#c2c0b6] hover:bg-[#dedcd1]"
                  )}
                >
                  {k === "DEL" ? <Delete className="w-4 h-4" /> : k}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {status !== "playing" && (
        <Button variant="primary" onClick={reset}>Play next word</Button>
      )}
    </div>
  );
}
