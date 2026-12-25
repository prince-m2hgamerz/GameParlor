"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw, SkipForward, Cpu, Users } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";
import { saveLocalMatch } from "@/lib/local-archive";

const N = 9;
const KOMI = 5.5;
type Stone = "B" | "W" | null;

function emptyGrid(): Stone[][] {
  return Array.from({ length: N }, () => Array<Stone>(N).fill(null));
}

function cloneGrid(g: Stone[][]): Stone[][] {
  return g.map((r) => [...r]);
}

function serializeGrid(g: Stone[][]): string {
  return g.map((r) => r.map((c) => c ?? ".").join("")).join("/");
}

function neighbors(r: number, c: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (r > 0) out.push([r - 1, c]);
  if (r < N - 1) out.push([r + 1, c]);
  if (c > 0) out.push([r, c - 1]);
  if (c < N - 1) out.push([r, c + 1]);
  return out;
}

function getGroupAndLiberties(grid: Stone[][], r: number, c: number) {
  const color = grid[r][c];
  if (!color) return { stones: [] as Array<[number, number]>, liberties: 0 };
  const visited = new Set<string>([`${r},${c}`]);
  const libSet = new Set<string>();
  const stack: Array<[number, number]> = [[r, c]];
  const stones: Array<[number, number]> = [];

  while (stack.length > 0) {
    const [cr, cc] = stack.pop()!;
    stones.push([cr, cc]);
    for (const [nr, nc] of neighbors(cr, cc)) {
      const cell = grid[nr][nc];
      if (cell === null) libSet.add(`${nr},${nc}`);
      else if (cell === color && !visited.has(`${nr},${nc}`)) {
        visited.add(`${nr},${nc}`);
        stack.push([nr, nc]);
      }
    }
  }
  return { stones, liberties: libSet.size };
}

function tryPlayMove(
  grid: Stone[][],
  r: number,
  c: number,
  side: "B" | "W",
  koHash: string | null
): { next: Stone[][]; captured: number } | null {
  if (grid[r][c] !== null) return null;
  const opp: "B" | "W" = side === "B" ? "W" : "B";
  const next = cloneGrid(grid);
  next[r][c] = side;
  let captured = 0;

  for (const [nr, nc] of neighbors(r, c)) {
    if (next[nr][nc] === opp) {
      const g = getGroupAndLiberties(next, nr, nc);
      if (g.liberties === 0) {
        for (const [sr, sc] of g.stones) {
          next[sr][sc] = null;
          captured += 1;
        }
      }
    }
  }

  // Suicide check
  const selfGroup = getGroupAndLiberties(next, r, c);
  if (selfGroup.liberties === 0) return null;

  // Ko check
  if (koHash && serializeGrid(next) === koHash) return null;

  return { next, captured };
}

/** Chinese area scoring: stones on board + enclosed single-color territories + 5.5 komi for White */
function scoreArea(grid: Stone[][]): { black: number; white: number } {
  let black = 0;
  let white = KOMI;
  const seen = new Set<string>();

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c] === "B") black += 1;
      else if (grid[r][c] === "W") white += 1;
      else if (!seen.has(`${r},${c}`)) {
        const stack: Array<[number, number]> = [[r, c]];
        const region: Array<[number, number]> = [];
        const borders = new Set<"B" | "W">();
        seen.add(`${r},${c}`);
        while (stack.length > 0) {
          const [cr, cc] = stack.pop()!;
          region.push([cr, cc]);
          for (const [nr, nc] of neighbors(cr, cc)) {
            const v = grid[nr][nc];
            if (v === null && !seen.has(`${nr},${nc}`)) {
              seen.add(`${nr},${nc}`);
              stack.push([nr, nc]);
            } else if (v !== null) {
              borders.add(v);
            }
          }
        }
        if (borders.size === 1) {
          if (borders.has("B")) black += region.length;
          else white += region.length;
        }
      }
    }
  }
  return { black, white };
}

function chooseAiMove(grid: Stone[][], koHash: string | null): [number, number] | "pass" {
  let best: [number, number] | null = null;
  let bestScore = -999;

  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const res = tryPlayMove(grid, r, c, "W", koHash);
      if (!res) continue;
      // Avoid filling our own true 1-point eye unless capturing
      const allOwnAdj = neighbors(r, c).every(([nr, nc]) => grid[nr][nc] === "W");
      if (allOwnAdj && res.captured === 0) continue;

      const centerDist = Math.abs(r - 4) + Math.abs(c - 4);
      let adjOpp = 0;
      let atariBonus = 0;
      for (const [nr, nc] of neighbors(r, c)) {
        if (res.next[nr][nc] === "B") {
          adjOpp += 1;
          if (getGroupAndLiberties(res.next, nr, nc).liberties === 1) atariBonus += 6;
        }
      }
      const selfLibs = getGroupAndLiberties(res.next, r, c).liberties;
      const sc =
        res.captured * 14 +
        atariBonus +
        adjOpp * 1.8 +
        Math.min(selfLibs, 4) * 2 -
        centerDist * 0.55 +
        (Math.random() * 0.4);
      if (sc > bestScore) {
        bestScore = sc;
        best = [r, c];
      }
    }
  }
  return best ?? "pass";
}

export function GoGame() {
  const [mode, setMode] = useState<"ai" | "local">("ai");
  const [grid, setGrid] = useState<Stone[][]>(emptyGrid);
  const [turn, setTurn] = useState<"B" | "W">("B");
  const [captures, setCaptures] = useState<{ B: number; W: number }>({ B: 0, W: 0 });
  const [prevHash, setPrevHash] = useState<string | null>(null);
  const [passes, setPasses] = useState(0);
  const [finished, setFinished] = useState(false);
  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [msg, setMsg] = useState("Black opens on the 9×9 board. 5.5 komi.");
  const [startedAt, setStartedAt] = useState(Date.now());
  const [movesCount, setMovesCount] = useState(0);

  const area = scoreArea(grid);

  function finishGame(finalGrid: Stone[][]) {
    setFinished(true);
    const sc = scoreArea(finalGrid);
    const blackWon = sc.black > sc.white;
    if (blackWon) sfx.win();
    else sfx.lose();
    setMsg(`Game over — Black ${sc.black} vs White ${sc.white.toFixed(1)}`);
    saveLocalMatch({
      gameId: "go-9x9",
      mode,
      opponentLabel: mode === "ai" ? "Go 9×9 AI" : "2P Local",
      result: blackWon ? "win" : "loss",
      durationMs: Date.now() - startedAt,
      movesCount,
      endedAt: Date.now(),
    });
  }

  function reset(nextMode: "ai" | "local" = mode) {
    setMode(nextMode);
    setGrid(emptyGrid());
    setTurn("B");
    setCaptures({ B: 0, W: 0 });
    setPrevHash(null);
    setPasses(0);
    setFinished(false);
    setLastMove(null);
    setMovesCount(0);
    setStartedAt(Date.now());
    setMsg("Black opens on the 9×9 board. 5.5 komi.");
  }

  function handlePlace(r: number, c: number) {
    if (finished) return;
    if (mode === "ai" && turn === "W") return;
    const res = tryPlayMove(grid, r, c, turn, prevHash);
    if (!res) {
      sfx.invalid();
      setMsg("Illegal move (occupied, suicide, or Ko rule).");
      return;
    }
    const oldHash = serializeGrid(grid);
    if (res.captured > 0) sfx.capture();
    else sfx.place();

    setPrevHash(oldHash);
    setGrid(res.next);
    setLastMove([r, c]);
    setPasses(0);
    setMovesCount((m) => m + 1);
    if (res.captured > 0) {
      setCaptures((cp) => ({ ...cp, [turn]: cp[turn] + res.captured }));
    }
    const nextSide: "B" | "W" = turn === "B" ? "W" : "B";
    setTurn(nextSide);
    setMsg(`${nextSide === "B" ? "Black" : "White"} to play`);
  }

  function handlePass() {
    if (finished) return;
    const nextPasses = passes + 1;
    setPasses(nextPasses);
    sfx.flip();
    if (nextPasses >= 2) {
      finishGame(grid);
    } else {
      const nextSide: "B" | "W" = turn === "B" ? "W" : "B";
      setTurn(nextSide);
      setMsg(`${turn === "B" ? "Black" : "White"} passed · ${nextSide === "B" ? "Black" : "White"} turn`);
    }
  }

  useEffect(() => {
    if (mode !== "ai" || turn !== "W" || finished) return;
    const t = window.setTimeout(() => {
      const mv = chooseAiMove(grid, prevHash);
      if (mv === "pass") {
        const np = passes + 1;
        setPasses(np);
        if (np >= 2) finishGame(grid);
        else {
          setTurn("B");
          setMsg("White (AI) passed · Your turn.");
        }
        return;
      }
      const res = tryPlayMove(grid, mv[0], mv[1], "W", prevHash);
      if (!res) return;
      const oldHash = serializeGrid(grid);
      if (res.captured > 0) {
        sfx.capture();
        setCaptures((cp) => ({ ...cp, W: cp.W + res.captured }));
      } else sfx.place();
      setPrevHash(oldHash);
      setGrid(res.next);
      setLastMove(mv);
      setPasses(0);
      setMovesCount((m) => m + 1);
      setTurn("B");
      setMsg("Black to play");
    }, 420);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, turn, finished, grid, prevHash]);

  return (
    <div className="w-full max-w-[540px] mx-auto flex flex-col gap-4 board-lock touch-game">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <Button variant={mode === "ai" ? "primary" : "small"} onClick={() => reset("ai")}>
            <Cpu className="w-3.5 h-3.5" /> vs AI
          </Button>
          <Button variant={mode === "local" ? "primary" : "small"} onClick={() => reset("local")}>
            <Users className="w-3.5 h-3.5" /> 2P Local
          </Button>
        </div>
        <div className="flex gap-2">
          <Button variant="small" disabled={finished} onClick={handlePass}>
            <SkipForward className="w-3.5 h-3.5" /> Pass
          </Button>
          <Button variant="small" onClick={() => reset()}>
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </Button>
        </div>
      </div>

      {/* Fixed-height status & score bar */}
      <div className="h-9 rounded-[10px] bg-[var(--bg-card)] border border-[var(--line)] px-3.5 flex items-center justify-between gap-2">
        <span className="type-caption truncate">{msg}</span>
        <span className="type-mono-xs text-[var(--fg-muted)] shrink-0">
          B {area.black} (cap {captures.B}) · W {area.white.toFixed(1)} (cap {captures.W})
        </span>
      </div>

      {/* 9×9 Kaya Wood Goban */}
      <div
        className="relative w-full aspect-square rounded-[10px] border-[4px] border-[#5b4128] wood-frame p-3 sm:p-5 select-none"
        style={{ background: "linear-gradient(160deg, #ebd29d 0%, #dbb978 65%, #cca65f 100%)" }}
      >
        <div className="relative w-full h-full grid grid-cols-9 grid-rows-9">
          {grid.map((row, r) =>
            row.map((stone, c) => {
              const isStar =
                (r === 2 || r === 6 || r === 4) &&
                (c === 2 || c === 6 || c === 4) &&
                ((r === 4) === (c === 4));
              const isLast = lastMove?.[0] === r && lastMove?.[1] === c;
              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handlePlace(r, c)}
                  aria-label={`Intersection ${r + 1},${c + 1}`}
                  className="relative w-full h-full flex items-center justify-center cursor-pointer touch-game group"
                >
                  {/* Vertical & horizontal grid lines stopping cleanly at edges */}
                  <span
                    className={cx(
                      "absolute bg-[#141413]/65 pointer-events-none w-[1.5px]",
                      r === 0 ? "top-1/2 bottom-0" : r === N - 1 ? "top-0 bottom-1/2" : "inset-y-0"
                    )}
                  />
                  <span
                    className={cx(
                      "absolute bg-[#141413]/65 pointer-events-none h-[1.5px]",
                      c === 0 ? "left-1/2 right-0" : c === N - 1 ? "left-0 right-1/2" : "inset-x-0"
                    )}
                  />
                  {isStar && !stone && (
                    <span className="relative z-10 w-2 h-2 rounded-full bg-[#141413]" />
                  )}
                  {!stone && !finished && !(mode === "ai" && turn === "W") && (
                    <span
                      className={cx(
                        "relative z-10 w-[68%] h-[68%] rounded-full opacity-0 group-hover:opacity-35 transition-opacity pointer-events-none",
                        turn === "B" ? "bg-[#141413]" : "bg-[#faf9f5]"
                      )}
                    />
                  )}
                  {stone && (
                    <span
                      className={cx(
                        "relative z-20 w-[86%] h-[86%] rounded-full border flex items-center justify-center animate-disc-pop",
                        stone === "B"
                          ? "disc-3d-obsidian border-[#3a3936]"
                          : "disc-3d-ivory border-[#b4afa0]"
                      )}
                    >
                      {isLast && (
                        <span
                          className={cx(
                            "w-2.5 h-2.5 rounded-full border",
                            stone === "B" ? "border-[#faf9f5]" : "border-[#141413]"
                          )}
                        />
                      )}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
