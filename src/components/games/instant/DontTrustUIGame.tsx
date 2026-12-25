"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, Skull, Trophy } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

const TOTAL_STAGES = 12;

export function DontTrustUIGame() {
  const [stage, setStage] = useState(1);
  const [fails, setFails] = useState(0);
  const [taunt, setTaunt] = useState("Read carefully. Nothing here wants you to win.");
  const [sliderVal, setSliderVal] = useState(0);
  const [patienceMs, setPatienceMs] = useState(4000);
  const [dodgeCount, setDodgeCount] = useState(0);
  const [dodgePos, setDodgePos] = useState({ top: 48, left: 50 });
  const [swapped, setSwapped] = useState(false);
  const [wonAll, setWonAll] = useState(false);
  const [startedAt, setStartedAt] = useState(Date.now());

  const advance = (okMsg: string) => {
    sfx.win();
    setSliderVal(0);
    setDodgeCount(0);
    setDodgePos({ top: 48, left: 50 });
    setSwapped(false);
    if (stage >= TOTAL_STAGES) {
      setWonAll(true);
      setTaunt("Wait... you actually outsmarted every trap?!");
      saveLocalMatch({
        gameId: "dont-trust-ui",
        mode: "local",
        opponentLabel: `${TOTAL_STAGES} Traps · ${fails} Fails`,
        result: "win",
        durationMs: Date.now() - startedAt,
        movesCount: fails,
        endedAt: Date.now(),
      });
    } else {
      setTaunt(okMsg);
      setStage((s) => s + 1);
    }
  };

  const fail = (msg: string) => {
    sfx.hit();
    setFails((f) => f + 1);
    setTaunt(msg);
  };

  function resetAll() {
    setStage(1);
    setFails(0);
    setSliderVal(0);
    setPatienceMs(4000);
    setDodgeCount(0);
    setSwapped(false);
    setWonAll(false);
    setStartedAt(Date.now());
    setTaunt("Fresh run. Stay paranoid.");
  }

  // Stage 4 patience countdown (resets if anything is tapped!)
  useEffect(() => {
    if (stage !== 4 || wonAll) return;
    setPatienceMs(3800);
    const start = Date.now();
    const id = window.setInterval(() => {
      const rem = Math.max(0, 3800 - (Date.now() - start));
      setPatienceMs(rem);
      if (rem === 0) {
        window.clearInterval(id);
        advance("Self-control unlocked! Nice patience.");
      }
    }, 80);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, wonAll]);

  // Stage 6 color label swapper
  useEffect(() => {
    if (stage !== 6 || wonAll) return;
    const id = window.setInterval(() => setSwapped((v) => !v), 950);
    return () => window.clearInterval(id);
  }, [stage, wonAll]);

  return (
    <div className="w-full max-w-[580px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <span className="type-mono-xs text-[var(--fg-ink)]">
          TRAP {Math.min(stage, TOTAL_STAGES)}/{TOTAL_STAGES}
        </span>
        <div className="flex items-center gap-3">
          <span className="type-mono-xs text-[#b94a3e] inline-flex items-center gap-1">
            <Skull className="w-3.5 h-3.5" /> {fails} FAILS
          </span>
          <Button variant="small" onClick={resetAll}>
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </Button>
        </div>
      </div>

      {/* Fixed-height taunt strip */}
      <div className="h-10 rounded-[10px] bg-[#141413] text-[#faf9f5] px-4 flex items-center justify-center text-center">
        <p className="type-caption truncate">{taunt}</p>
      </div>

      {/* Main Troll Stage Card */}
      <div className="relative w-full min-h-[340px] rounded-[16px] bg-[var(--bg-card)] border-2 border-[#141413] p-5 sm:p-7 flex flex-col items-center justify-between gap-5 overflow-hidden select-none">
        {wonAll ? (
          <div className="my-auto text-center space-y-3 animate-fade-in">
            <Trophy className="w-9 h-9 mx-auto text-[#d4a63a]" />
            <h2 className="type-heading-lg">Zero-Trust Champion!</h2>
            <p className="type-caption text-[var(--fg-muted)]">Cleared all {TOTAL_STAGES} UI traps with {fails} fails.</p>
            <Button variant="primary" onClick={resetAll}>Replay Gauntlet</Button>
          </div>
        ) : stage === 1 ? (
          <>
            <p className="type-heading-md text-center">
              Tap the word <span className="underline">HERE</span> to continue
              <button
                type="button"
                onClick={() => advance("Sneaky! Yes, the tiny period was the exit.")}
                aria-label="Hidden period button"
                className="inline-block px-0.5 cursor-pointer hover:text-[#4d7c58]"
              >
                .
              </button>
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <Button variant="primary" onClick={() => fail("Too obvious! Notice the punctuation?")}>
                HERE
              </Button>
              <Button variant="secondary" onClick={() => fail("Wrong button too. Look right after 'continue'!")}>
                CONTINUE
              </Button>
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Hint: Read the very end of the sentence.</span>
          </>
        ) : stage === 2 ? (
          <>
            <p className="type-heading-md text-center">Press the <span className="text-[#4d7c58]">RED</span> button</p>
            <div className="grid grid-cols-2 gap-3 w-full max-w-xs">
              <button
                type="button"
                onClick={() => fail("Color match bait! Look for the COLOR red, not the word GREEN.")}
                className="h-14 rounded-[10px] bg-[#4d7c58] text-[#faf9f5] type-title-sm cursor-pointer"
              >
                RED
              </button>
              <button
                type="button"
                onClick={() => advance("Good eyes — you followed the ink, not the label.")}
                className="h-14 rounded-[10px] bg-[#b94a3e] text-[#faf9f5] type-title-sm cursor-pointer"
              >
                BLUE
              </button>
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Trust colors, ignore text!</span>
          </>
        ) : stage === 3 ? (
          <>
            <p className="type-heading-md text-center">Slide to 100% to unlock</p>
            <div className="w-full max-w-xs space-y-3 text-center">
              <input
                type="range"
                min={0}
                max={99}
                value={sliderVal}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setSliderVal(v > 88 ? 12 : v);
                  if (v > 88) fail("Haha! The track caps at 99% and resets! Tap the '100%' text below!");
                }}
                className="w-full accent-[#141413] cursor-pointer"
              />
              <p className="type-mono-xs text-[var(--fg-muted)]">
                Drag track maxes at 99% · Reach{" "}
                <button
                  type="button"
                  onClick={() => advance("100% literally tapped! Smart.")}
                  className="font-bold underline cursor-pointer text-[var(--fg-ink)]"
                >
                  100%
                </button>
              </p>
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Nothing says you must use the slider...</span>
          </>
        ) : stage === 4 ? (
          <>
            <p className="type-heading-md text-center">DO NOT TOUCH ANYTHING!</p>
            <Button
              variant="primary"
              className="h-14 px-8 text-lg !bg-[#b94a3e] !border-[#b94a3e]"
              onClick={() => {
                setPatienceMs(3800);
                fail("You couldn't resist clicking the big red button!");
              }}
            >
              FREE BONUS WIN ({Math.ceil(patienceMs / 1000)}s)
            </Button>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Hands off for 4 seconds to pass...</span>
          </>
        ) : stage === 5 ? (
          <>
            <p className="type-heading-md text-center">Catch the Next Button (Run {dodgeCount}/3)</p>
            <div className="relative w-full h-44 rounded-[12px] bg-[var(--bg-canvas)] border border-[var(--line)] overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  if (dodgeCount < 2) {
                    setDodgeCount((d) => d + 1);
                    setDodgePos({
                      top: 20 + Math.floor(Math.random() * 60),
                      left: 20 + Math.floor(Math.random() * 60),
                    });
                    sfx.flip();
                    setTaunt("Nope! Too slow — grab it again!");
                  } else {
                    advance("Cornered and caught!");
                  }
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 h-10 px-4 rounded-[10px] bg-[#141413] text-[#faf9f5] type-caption-strong cursor-pointer transition-all duration-150"
                style={{ top: `${dodgePos.top}%`, left: `${dodgePos.left}%` }}
              >
                Next →
              </button>
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Third tap locks it down.</span>
          </>
        ) : stage === 6 ? (
          <>
            <p className="type-heading-md text-center">Tap ONLY when SAFE is Green!</p>
            <button
              type="button"
              onClick={() => {
                if (!swapped) advance("Lightning timing!");
                else fail("Oof, flipped to DANGER right as you tapped!");
              }}
              className={cx(
                "w-48 h-16 rounded-[12px] text-[#faf9f5] type-title-sm cursor-pointer border-2 border-[#141413] transition-colors",
                swapped ? "bg-[#b94a3e]" : "bg-[#4d7c58]"
              )}
            >
              {swapped ? "DANGER — STOP" : "SAFE — TAP!"}
            </button>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Switches every 0.9s. Stay alert!</span>
          </>
        ) : stage === 7 ? (
          <>
            <div className="w-full flex items-center justify-between">
              <span className="type-mono-xs text-[var(--fg-subtle)]">POPUP ALERT</span>
              <button
                type="button"
                onClick={() => advance("Ad dodged! Always click the tiny X.")}
                aria-label="Close popup"
                className="w-6 h-6 rounded bg-[var(--bg-strong)] type-mono-xs flex items-center justify-center cursor-pointer"
              >
                ×
              </button>
            </div>
            <p className="type-heading-md text-center text-[#4d7c58]">🎉 YOU WON STAGE 7!</p>
            <div className="flex gap-3">
              <Button variant="primary" onClick={() => fail("Classic fake victory popup! Look top-right.")}>
                Claim Victory
              </Button>
              <Button variant="secondary" onClick={() => fail("Still fake! Close the popup.")}>
                Proceed →
              </Button>
            </div>
          </>
        ) : stage === 8 ? (
          <>
            <p className="type-heading-md text-center">Which number is BIGGEST?</p>
            <div className="flex items-end gap-4">
              <button type="button" onClick={() => fail("Size vs math! 20 is numerically smaller.")} className="text-4xl font-bold px-4 py-2 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] cursor-pointer">
                20
              </button>
              <button type="button" onClick={() => advance("Correct — 999 > 20 despite tiny font!")} className="text-[11px] font-mono px-3 py-1 rounded-[8px] bg-[var(--bg-canvas)] border border-[var(--line)] cursor-pointer">
                999
              </button>
              <button type="button" onClick={() => fail("Too small numerically!")} className="text-2xl font-bold px-3 py-1 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line)] cursor-pointer">
                55
              </button>
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Value beats font size.</span>
          </>
        ) : stage === 9 ? (
          <>
            <p className="type-heading-md text-center">Confirm: Tap TWICE... wait no, tap YES 3 times without hitting NO</p>
            <div className="flex gap-3">
              <Button
                variant="primary"
                onClick={() => {
                  if (dodgeCount + 1 >= 3) advance("Triple checked cleanly!");
                  else {
                    setDodgeCount((d) => d + 1);
                    setTaunt(`Wait... button swapped? (${dodgeCount + 1}/3)`);
                  }
                }}
              >
                {dodgeCount === 1 ? "NO?" : "YES"}
              </Button>
              <Button variant="secondary" onClick={() => fail("Wait no, the label was pretending to be NO!")}>
                {dodgeCount === 1 ? "YES?" : "NO"}
              </Button>
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Stick to position #1! ({dodgeCount}/3)</span>
          </>
        ) : stage === 10 ? (
          <>
            <p className="type-heading-md text-center">Pick the ODD shape out</p>
            <div className="grid grid-cols-4 gap-3">
              {[0, 1, 2, 3].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => idx === 2 ? advance("Eagle eyes — slight border tilt spotted!") : fail("Look closer at the shapes...")}
                  className={cx(
                    "w-14 h-14 bg-[#141413] text-[#faf9f5] cursor-pointer flex items-center justify-center rounded-[10px]",
                    idx === 2 && "rotate-6 bg-[#1d1c19]"
                  )}
                >
                  ●
                </button>
              ))}
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">One box isn't quite straight.</span>
          </>
        ) : stage === 11 ? (
          <>
            <p className="type-heading-md text-center">
              Quick! Click{" "}
              <button
                type="button"
                onClick={() => advance("Reading instructions literally ALWAYS wins here.")}
                className="underline cursor-pointer text-[#355e8a]"
              >
                Escape
              </button>{" "}
              to advance!
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="primary" onClick={() => fail("Nope — the word Escape in the title!")}>Advance</Button>
              <Button variant="secondary" onClick={() => fail("Fake Next button!")}>Next Stage</Button>
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Check the blue underlined word above.</span>
          </>
        ) : (
          <>
            <p className="type-heading-md text-center">FINAL BOSS: Delete the Troll Bomb to Win</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button variant="primary" className="!bg-[#b94a3e] !border-[#b94a3e]" onClick={() => fail("You detonated the bomb instead of disarming it!")}>
                💣 Tap Bomb
              </Button>
              <button
                type="button"
                onClick={() => advance("CLEAN DISARM!")}
                className="h-9 px-4 rounded-[10px] bg-[var(--bg-canvas)] border border-[var(--line-strong)] type-caption cursor-pointer"
              >
                Scissors ✂️
              </button>
            </div>
            <span className="type-mono-xs text-[var(--fg-subtle)]">Cut the wire instead of poking the bomb!</span>
          </>
        )}
      </div>
    </div>
  );
}
