"use client";

import React, { useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, cx } from "@/components/design-system";
import { sfx } from "@/lib/audio/sfx";

const N = 4; // 4x4 boxes (5x5 dots)
const COLORS = ["#3d6b99", "#b94a3e", "#4d7c58", "#d4a63a"];

type EdgeKey = string; // "h:r,c" or "v:r,c"

function boxEdges(r: number, c: number): EdgeKey[] {
  return [`h:${r},${c}`, `h:${r + 1},${c}`, `v:${r},${c}`, `v:${r},${c + 1}`];
}

export function DotsBoxesGame() {
  const [vsAi, setVsAi] = useState(true);
  const [playerCount, setPlayerCount] = useState(2);
  const [edges, setEdges] = useState<Record<EdgeKey, number>>({});
  const [boxes, setBoxes] = useState<Record<string, number>>({});
  const [turn, setTurn] = useState(0);

  const allEdges: EdgeKey[] = [];
  for (let r = 0; r <= N; r++) for (let c = 0; c < N; c++) allEdges.push(`h:${r},${c}`);
  for (let r = 0; r < N; r++) for (let c = 0; c <= N; c++) allEdges.push(`v:${r},${c}`);

  const totalBoxes = N * N;
  const finished = Object.keys(boxes).length === totalBoxes;
  const scores = Array.from({ length: playerCount }, (_, idx) =>
    Object.values(boxes).filter((b) => b === idx).length
  );

  function reset(nextVsAi = vsAi, nextCount = playerCount) {
    setVsAi(nextVsAi);
    setPlayerCount(nextVsAi ? 2 : nextCount);
    setEdges({});
    setBoxes({});
    setTurn(0);
  }

  function claimEdge(key: EdgeKey) {
    if (finished || edges[key] !== undefined) return;
    const nextEdges = { ...edges, [key]: turn };
    const nextBoxes = { ...boxes };
    let scored = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const bk = `${r},${c}`;
        if (nextBoxes[bk] === undefined && boxEdges(r, c).every((ek) => nextEdges[ek] !== undefined)) {
          nextBoxes[bk] = turn;
          scored++;
        }
      }
    }
    setEdges(nextEdges);
    setBoxes(nextBoxes);
    if (scored > 0) {
      sfx.flip();
    } else {
      sfx.place();
      setTurn((t) => (t + 1) % playerCount);
    }
  }

  // Smart AI picks a completing edge first, else avoids creating a 3-sided gift box
  useEffect(() => {
    if (!vsAi || turn !== 1 || finished) return;
    const open = allEdges.filter((k) => edges[k] === undefined);
    if (open.length === 0) return;

    const timer = window.setTimeout(() => {
      const completers = open.filter((k) => {
        const test = { ...edges, [k]: 1 };
        return Array.from({ length: N * N }).some((_, idx) => {
          const r = Math.floor(idx / N);
          const c = idx % N;
          return boxes[`${r},${c}`] === undefined && boxEdges(r, c).every((ek) => test[ek] !== undefined);
        });
      });
      if (completers.length > 0) {
        claimEdge(completers[0]);
        return;
      }
      const safe = open.filter((k) => {
        const test = { ...edges, [k]: 1 };
        return !Array.from({ length: N * N }).some((_, idx) => {
          const r = Math.floor(idx / N);
          const c = idx % N;
          if (boxes[`${r},${c}`] !== undefined) return false;
          const cnt = boxEdges(r, c).filter((ek) => test[ek] !== undefined).length;
          return cnt === 3;
        });
      });
      const pool = safe.length > 0 ? safe : open;
      claimEdge(pool[Math.floor(Math.random() * pool.length)]);
    }, 340);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, vsAi, finished, edges, boxes]);

  const step = 68;
  const pad = 26;
  const svgW = pad * 2 + N * step;

  return (
    <div className="w-full max-w-[460px] mx-auto flex flex-col gap-4 items-center">
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => reset(true, 2)} className={cx("h-7 px-3 rounded-full type-caption border cursor-pointer", vsAi ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]")}>vs AI</button>
          {[2, 3, 4].map((cnt) => (
            <button key={cnt} type="button" onClick={() => reset(false, cnt)} className={cx("h-7 px-3 rounded-full type-caption border cursor-pointer", !vsAi && playerCount === cnt ? "bg-[#141413] text-[#faf9f5] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]")}>{cnt}P</button>
          ))}
        </div>
        <Button variant="small" onClick={() => reset()}><RotateCcw className="w-3.5 h-3.5" /> Reset</Button>
      </div>

      <div className="w-full flex flex-wrap gap-2 justify-center">
        {scores.map((sc, i) => (
          <div key={i} className={cx("px-3 py-1.5 rounded-[10px] border flex items-center gap-2", !finished && turn === i ? "bg-[var(--bg-strong)] border-[#141413]" : "bg-[var(--bg-card)] border-[var(--line)]")}>
            <span className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i] }} />
            <span className="type-caption-strong">{vsAi && i === 1 ? "AI" : `P${i + 1}`}: {sc}</span>
          </div>
        ))}
      </div>

      <div className="w-full rounded-[14px] bg-[var(--bg-card)] border border-[var(--line)] p-3">
        <svg viewBox={`0 0 ${svgW} ${svgW}`} className="w-full h-auto block">
          {/* Claimed boxes */}
          {Array.from({ length: N }).map((_, r) =>
            Array.from({ length: N }).map((__, c) => {
              const owner = boxes[`${r},${c}`];
              if (owner === undefined) return null;
              return (
                <rect key={`b-${r}-${c}`} x={pad + c * step + 6} y={pad + r * step + 6} width={step - 12} height={step - 12} rx="8" fill={COLORS[owner]} fillOpacity="0.28" className="animate-disc-pop" />
              );
            })
          )}
          {/* Horizontal edges */}
          {Array.from({ length: N + 1 }).map((_, r) =>
            Array.from({ length: N }).map((__, c) => {
              const k = `h:${r},${c}`;
              const owner = edges[k];
              return (
                <g key={k} onClick={() => (!vsAi || turn === 0) && claimEdge(k)} style={{ cursor: owner === undefined ? "pointer" : "default" }}>
                  <line x1={pad + c * step} y1={pad + r * step} x2={pad + (c + 1) * step} y2={pad + r * step} stroke="transparent" strokeWidth="20" />
                  <line
                    x1={pad + c * step + 8}
                    y1={pad + r * step}
                    x2={pad + (c + 1) * step - 8}
                    y2={pad + r * step}
                    stroke={owner !== undefined ? COLORS[owner] : "#c2c0b6"}
                    strokeWidth={owner !== undefined ? 6 : 3}
                    strokeDasharray={owner !== undefined ? undefined : "4 5"}
                    strokeLinecap="round"
                  />
                </g>
              );
            })
          )}
          {/* Vertical edges */}
          {Array.from({ length: N }).map((_, r) =>
            Array.from({ length: N + 1 }).map((__, c) => {
              const k = `v:${r},${c}`;
              const owner = edges[k];
              return (
                <g key={k} onClick={() => (!vsAi || turn === 0) && claimEdge(k)} style={{ cursor: owner === undefined ? "pointer" : "default" }}>
                  <line x1={pad + c * step} y1={pad + r * step} x2={pad + c * step} y2={pad + (r + 1) * step} stroke="transparent" strokeWidth="20" />
                  <line
                    x1={pad + c * step}
                    y1={pad + r * step + 8}
                    x2={pad + c * step}
                    y2={pad + (r + 1) * step - 8}
                    stroke={owner !== undefined ? COLORS[owner] : "#c2c0b6"}
                    strokeWidth={owner !== undefined ? 6 : 3}
                    strokeDasharray={owner !== undefined ? undefined : "4 5"}
                    strokeLinecap="round"
                  />
                </g>
              );
            })
          )}
          {/* Dots */}
          {Array.from({ length: N + 1 }).map((_, r) =>
            Array.from({ length: N + 1 }).map((__, c) => (
              <circle key={`d-${r}-${c}`} cx={pad + c * step} cy={pad + r * step} r="6.5" fill="#141413" />
            ))
          )}
        </svg>
      </div>

      {finished && (
        <Button variant="primary" onClick={() => reset()}>
          Play again
        </Button>
      )}
    </div>
  );
}
