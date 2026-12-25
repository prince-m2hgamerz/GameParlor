"use client";

import React, { useState } from "react";
import { Heart, RotateCcw, FastForward, Trophy } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

interface QuizStage {
  q: string;
  options: Array<{ id: string; label: string; correct?: boolean; quip?: string }>;
  secret?: { label: string; position: "question_num" | "title_word" | "skip_word" };
}

const QUIZ_STAGES: QuizStage[] = [
  {
    q: "How many months in a year have 28 days?",
    options: [
      { id: "a", label: "Just 1 (February)", quip: "February has AT LEAST 28... wait, don't ALL 12?!" },
      { id: "b", label: "All 12", correct: true },
      { id: "c", label: "Every leap year (0)", quip: "Think simpler!" },
      { id: "d", label: "6 months", quip: "Wrong century!" },
    ],
  },
  {
    q: "Tap the answer that matches Q2 -> (Look at the number 2!)",
    options: [
      { id: "a", label: "1", quip: "Incorrect!" },
      { id: "b", label: "4", quip: "Too big!" },
      { id: "c", label: "22", quip: "Double bait!" },
      { id: "d", label: "None of these", quip: "Click the actual 'Q2' badge in the top bar!" },
    ],
    secret: { label: "Q2 badge", position: "question_num" },
  },
  {
    q: "A rooster lays an egg on the peak of a slanted barn roof. Which side rolls?",
    options: [
      { id: "a", label: "Left", quip: "Since when do ROOSTERS lay eggs?!" },
      { id: "b", label: "Right", quip: "Roosters don't lay eggs!" },
      { id: "c", label: "Straight down", quip: "Check the bird's gender!" },
      { id: "d", label: "Roosters don't lay eggs", correct: true },
    ],
  },
  {
    q: "Tap 'SKIP' to bypass this impossible math: 9842 × 7431 ÷ 0 = ?",
    options: [
      { id: "a", label: "0", quip: "Can't divide by 0!" },
      { id: "b", label: "73,135,902", quip: "Forgot the ÷ 0?" },
      { id: "c", label: "SKIP", quip: "Fake option button — use the real Skip word or button!" },
      { id: "d", label: "Infinity", quip: "Not quite." },
    ],
    secret: { label: "SKIP text", position: "skip_word" },
  },
  {
    q: "You overtake 2nd place right before the finish line. What place are you in?",
    options: [
      { id: "a", label: "1st Place", quip: "If you passed 2nd, you took THEIR spot!" },
      { id: "b", label: "2nd Place", correct: true },
      { id: "c", label: "3rd Place", quip: "Wait — you went forwards, not backwards!" },
      { id: "d", label: "Disqualified", quip: "Fair pass!" },
    ],
  },
  {
    q: "Touch the SMALLEST circle",
    options: [
      { id: "a", label: "●", quip: "Too big!" },
      { id: "b", label: "•", quip: "Nope — look at the tiny period in 'Wrong?'." },
      { id: "c", label: "⬤", quip: "Way too chunky." },
      { id: "d", label: "○", quip: "Hollow trap!" },
    ],
    secret: { label: "Secret dot", position: "title_word" },
  },
  {
    q: "Which is heavier: 100 lbs of steel or 100 lbs of feathers?",
    options: [
      { id: "a", label: "Steel obviously", quip: "100 lbs = 100 lbs!" },
      { id: "b", label: "Feathers (volume)", quip: "Weight is identical!" },
      { id: "c", label: "Same weight", correct: true },
      { id: "d", label: "Depends on altitude", quip: "Overthinking!" },
    ],
  },
  {
    q: "What gets wetter the more it dries?",
    options: [
      { id: "a", label: "Sponge", quip: "Close, think bathroom!" },
      { id: "b", label: "Cloud", quip: "Sky trap!" },
      { id: "c", label: "Towel", correct: true },
      { id: "d", label: "Ice cube", quip: "Melts, doesn't dry!" },
    ],
  },
  {
    q: "If 3 cats catch 3 mice in 3 minutes, how many minutes for 100 cats to catch 100 mice?",
    options: [
      { id: "a", label: "100 minutes", quip: "They work in parallel!" },
      { id: "b", label: "3 minutes", correct: true },
      { id: "c", label: "300 minutes", quip: "Each cat takes 3 mins per mouse!" },
      { id: "d", label: "1 minute", quip: "Speedy cats, but no." },
    ],
  },
  {
    q: "FINAL TROLL: Do NOT press Finish!",
    options: [
      { id: "a", label: "Finish", quip: "Literally asked you NOT to press Finish!" },
      { id: "b", label: "Win Quiz", quip: "Bait!" },
      { id: "c", label: "Give Up", correct: true },
      { id: "d", label: "Claim Score", quip: "Trap!" },
    ],
  },
];

export function TrollQuizGame() {
  const [idx, setIdx] = useState(0);
  const [lives, setLives] = useState(3);
  const [skips, setSkips] = useState(2);
  const [feedback, setFeedback] = useState("Expect dirty tricks. Read every character.");
  const [done, setDone] = useState<"playing" | "won" | "lost">("playing");
  const [startedAt, setStartedAt] = useState(Date.now());

  const q = QUIZ_STAGES[idx];

  function winStep(msg: string) {
    sfx.win();
    if (idx + 1 >= QUIZ_STAGES.length) {
      setDone("won");
      setFeedback("You beat the Troll IQ Test!");
      saveLocalMatch({
        gameId: "troll-quiz",
        mode: "local",
        opponentLabel: `${lives} Hearts Left`,
        result: "win",
        durationMs: Date.now() - startedAt,
        movesCount: QUIZ_STAGES.length,
        endedAt: Date.now(),
      });
    } else {
      setFeedback(msg);
      setIdx((i) => i + 1);
    }
  }

  function wrong(quip: string) {
    sfx.hit();
    const nl = lives - 1;
    setLives(nl);
    setFeedback(quip);
    if (nl <= 0) {
      setDone("lost");
      saveLocalMatch({
        gameId: "troll-quiz",
        mode: "local",
        opponentLabel: `Reached Q${idx + 1}`,
        result: "loss",
        durationMs: Date.now() - startedAt,
        movesCount: idx + 1,
        endedAt: Date.now(),
      });
    }
  }

  function reset() {
    setIdx(0);
    setLives(3);
    setSkips(2);
    setDone("playing");
    setStartedAt(Date.now());
    setFeedback("Back for more punishment!");
  }

  return (
    <div className="w-full max-w-[580px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            if (done === "playing" && q.secret?.position === "question_num") {
              winStep("Found the secret Q2 trigger!");
            }
          }}
          className={cx(
            "type-mono-xs px-2 py-0.5 rounded-[5px]",
            q.secret?.position === "question_num" ? "bg-[var(--bg-strong)] cursor-pointer hover:ring-1 hover:ring-[#141413]" : "cursor-default"
          )}
        >
          Q{idx + 1}/{QUIZ_STAGES.length}
        </button>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1" aria-label={`${lives} lives left`}>
            {[0, 1, 2].map((h) => (
              <Heart
                key={h}
                className={cx("w-4 h-4", h < lives ? "text-[#b94a3e] fill-[#b94a3e]" : "text-[var(--line-strong)]")}
              />
            ))}
          </div>
          {done === "playing" && skips > 0 && (
            <Button
              variant="small"
              onClick={() => {
                setSkips((s) => s - 1);
                winStep("Used a real Skip token!");
              }}
            >
              <FastForward className="w-3 h-3" /> {skips}
            </Button>
          )}
        </div>
      </div>

      <div className="h-9 rounded-[10px] bg-[#141413] text-[#faf9f5] px-4 flex items-center justify-center text-center">
        <p className="type-caption truncate">{feedback}</p>
      </div>

      <div className="min-h-[300px] rounded-[16px] bg-[var(--bg-card)] border-2 border-[#141413] p-5 sm:p-7 flex flex-col justify-between gap-5">
        {done !== "playing" ? (
          <div className="my-auto text-center space-y-3 animate-fade-in">
            {done === "won" && <Trophy className="w-9 h-9 mx-auto text-[#d4a63a]" />}
            <h2 className="type-heading-lg">{done === "won" ? "Troll Master!" : "Bamboozled — 0 Hearts"}</h2>
            <p className="type-caption text-[var(--fg-muted)]">
              {done === "won" ? `Survived all ${QUIZ_STAGES.length} questions.` : `Failed at Question ${idx + 1}.`}
            </p>
            <Button variant="primary" onClick={reset}>
              <RotateCcw className="w-3.5 h-3.5" /> Play again
            </Button>
          </div>
        ) : (
          <>
            <h2 className="type-heading-md text-center leading-snug">
              {q.secret?.position === "skip_word" ? (
                <>
                  Tap &apos;
                  <button type="button" onClick={() => winStep("Sneaky word tap!")} className="underline cursor-pointer">
                    SKIP
                  </button>
                  &apos; to bypass this impossible math: 9842 × 7431 ÷ 0 = ?
                </>
              ) : q.secret?.position === "title_word" ? (
                <>
                  Touch the SMALLEST circle
                  <button
                    type="button"
                    onClick={() => winStep("Microscopic precision!")}
                    aria-label="Smallest hidden circle"
                    className="inline-block w-2.5 h-2.5 rounded-full bg-[#141413] ml-1.5 align-middle cursor-pointer"
                  />
                </>
              ) : (
                q.q
              )}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {q.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    opt.correct ? winStep("Clean answer!") : wrong(opt.quip || "Nope! Tricked.")
                  }
                  className="min-h-[52px] px-4 py-3 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] hover:border-[#141413] hover:bg-[var(--bg-strong)] type-title-sm cursor-pointer transition-all active:scale-95"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
