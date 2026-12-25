"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Play, RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

type Diff = "easy" | "medium" | "hard";

interface Problem {
  text: string;
  answer: number;
  choices: number[];
}

function randInt(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function makeProblem(diff: Diff): Problem {
  const ops = diff === "easy" ? ["+", "-"] : diff === "medium" ? ["+", "-", "×"] : ["+", "-", "×", "÷"];
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a = 1;
  let b = 1;
  let answer = 2;

  if (op === "+") {
    const cap = diff === "easy" ? 20 : diff === "medium" ? 60 : 120;
    a = randInt(2, cap);
    b = randInt(2, cap);
    answer = a + b;
  } else if (op === "-") {
    const cap = diff === "easy" ? 25 : diff === "medium" ? 75 : 150;
    a = randInt(8, cap);
    b = randInt(2, a - 1);
    answer = a - b;
  } else if (op === "×") {
    a = randInt(2, diff === "hard" ? 14 : 11);
    b = randInt(2, diff === "hard" ? 12 : 9);
    answer = a * b;
  } else {
    b = randInt(2, 12);
    answer = randInt(2, 12);
    a = b * answer;
  }

  const choiceSet = new Set<number>([answer]);
  while (choiceSet.size < 4) {
    const spread = op === "×" ? randInt(1, 10) : randInt(1, 8);
    const delta = Math.random() < 0.5 ? spread : -spread;
    const cand = answer + delta;
    if (cand >= 0 && cand !== answer) choiceSet.add(cand);
  }
  const choices = Array.from(choiceSet).sort(() => Math.random() - 0.5);
  return { text: `${a} ${op} ${b}`, answer, choices };
}

const SPRINT_SEC = 60;

export function QuickMathGame() {
  const [diff, setDiff] = useState<Diff>("easy");
  const [phase, setPhase] = useState<"idle" | "playing" | "gameover">("idle");
  const [problem, setProblem] = useState<Problem>(() => makeProblem("easy"));
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(SPRINT_SEC);
  const [flash, setFlash] = useState<"right" | "wrong" | null>(null);
  const scoreRef = useRef(0);
  const correctRef = useRef(0);
  const totalRef = useRef(0);
  const startedAtRef = useRef(0);

  const start = useCallback((nextDiff: Diff = diff) => {
    setDiff(nextDiff);
    setProblem(makeProblem(nextDiff));
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    setTotalCount(0);
    setTimeLeft(SPRINT_SEC);
    setFlash(null);
    scoreRef.current = 0;
    correctRef.current = 0;
    totalRef.current = 0;
    startedAtRef.current = Date.now();
    setPhase("playing");
  }, [diff]);

  useEffect(() => {
    if (phase !== "playing") return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          setPhase("gameover");
          sfx.win();
          saveLocalMatch({
            gameId: "quick-math",
            mode: "local",
            opponentLabel: `${diff} · ${correctRef.current}/${totalRef.current}`,
            result: scoreRef.current >= 10 ? "win" : "draw",
            durationMs: Date.now() - startedAtRef.current,
            movesCount: totalRef.current,
            endedAt: Date.now(),
          });
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, diff]);

  const answer = useCallback(
    (choice: number) => {
      if (phase !== "playing") return;
      totalRef.current += 1;
      setTotalCount(totalRef.current);

      if (choice === problem.answer) {
        correctRef.current += 1;
        setCorrectCount(correctRef.current);
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        const pts = 1 + Math.floor(nextStreak / 4);
        scoreRef.current += pts;
        setScore(scoreRef.current);
        setFlash("right");
        sfx.flip();
      } else {
        setStreak(0);
        setFlash("wrong");
        sfx.invalid();
      }
      setProblem(makeProblem(diff));
      window.setTimeout(() => setFlash(null), 180);
    },
    [phase, problem.answer, streak, diff]
  );

  useEffect(() => {
    if (phase !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      const idx = ["1", "2", "3", "4"].indexOf(e.key);
      if (idx >= 0 && problem.choices[idx] !== undefined) answer(problem.choices[idx]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, problem.choices, answer]);

  const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 100;

  return (
    <div className="w-full max-w-[440px] mx-auto flex flex-col items-center gap-5">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {(["easy", "medium", "hard"] as Diff[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => (phase === "playing" ? start(d) : setDiff(d))}
              className={cx(
                "h-7 px-3 rounded-full type-caption capitalize cursor-pointer border",
                diff === d ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]"
              )}
            >
              {d}
            </button>
          ))}
        </div>
        {phase === "playing" && (
          <Button variant="small" onClick={() => start(diff)}>
            <RotateCcw className="w-3.5 h-3.5" /> Restart
          </Button>
        )}
      </div>

      <div className="w-full grid grid-cols-3 gap-2">
        <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 py-2 text-center">
          <div className="type-mono-xs text-[var(--fg-subtle)]">SCORE</div>
          <div className="type-title-sm">{score}</div>
        </div>
        <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 py-2 text-center">
          <div className="type-mono-xs text-[var(--fg-subtle)]">TIME</div>
          <div className={cx("type-title-sm", timeLeft <= 10 && phase === "playing" && "text-[#b94a3e]")}>{timeLeft}s</div>
        </div>
        <div className="rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3 py-2 text-center">
          <div className="type-mono-xs text-[var(--fg-subtle)]">STREAK</div>
          <div className="type-title-sm">{streak}</div>
        </div>
      </div>

      {phase === "idle" && (
        <div className="w-full rounded-[16px] bg-[#355e8a] text-[#faf9f5] border-2 border-[#141413] p-8 text-center flex flex-col items-center gap-4">
          <div className="font-mono text-4xl font-bold tracking-tight">12 × 7 = ?</div>
          <p className="type-caption text-[#e8e6dc]">
            Solve as many equations as possible in 60 seconds. Tap answers or press keys 1–4.
          </p>
          <Button variant="light" onClick={() => start(diff)}>
            <Play className="w-4 h-4 fill-current" /> Start sprint
          </Button>
        </div>
      )}

      {phase === "playing" && (
        <div className="w-full flex flex-col gap-4">
          <div
            className={cx(
              "w-full rounded-[16px] border-2 border-[#141413] py-10 px-6 text-center transition-colors duration-150",
              flash === "right" ? "bg-[#4d7c58] text-[#faf9f5]" : flash === "wrong" ? "bg-[#b94a3e] text-[#faf9f5]" : "bg-[#355e8a] text-[#faf9f5]"
            )}
          >
            <div className="type-mono-xs opacity-75 mb-1">SOLVE</div>
            <div className="font-mono text-4xl sm:text-5xl font-bold tracking-tight">{problem.text}</div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {problem.choices.map((c, idx) => (
              <button
                key={`${problem.text}-${idx}`}
                type="button"
                onClick={() => answer(c)}
                className="relative h-16 rounded-[12px] bg-[var(--bg-card)] border-2 border-[#141413] hover:bg-[#e6c77a] hover:text-[#141413] active:scale-[0.98] font-mono text-2xl font-bold cursor-pointer transition-colors"
              >
                <span className="absolute top-1.5 left-2.5 type-mono-xs text-[var(--fg-subtle)]">{idx + 1}</span>
                {c}
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === "gameover" && (
        <div className="w-full rounded-[16px] bg-[var(--bg-card)] border-2 border-[#141413] p-8 text-center flex flex-col items-center gap-4">
          <div className="type-mono-xs text-[var(--fg-subtle)]">TIME UP</div>
          <h3 className="type-display-sans">{score} pts</h3>
          <p className="type-caption text-[var(--fg-muted)]">
            {correctCount}/{totalCount} right · {accuracy}% accuracy ({diff})
          </p>
          <Button variant="primary" onClick={() => start(diff)}>
            <RotateCcw className="w-4 h-4" /> Play again
          </Button>
        </div>
      )}
    </div>
  );
}
