import React from "react";
import type { GameSlug, UpcomingGameMeta } from "@/games/types";

/**
 * Editorial collage/engraving SVG artwork tiles matching DESIGN.md Pro:
 * Color lives strictly inside game artwork while UI chrome stays monochrome ivory/oat/ink.
 */
export function GameArtwork({
  slug,
  aspect = "square",
  className = "",
}: {
  slug: GameSlug;
  aspect?: "square" | "portrait" | "wide";
  className?: string;
}) {
  const aspectClass =
    aspect === "portrait"
      ? "aspect-[4/5]"
      : aspect === "wide"
        ? "aspect-[16/9]"
        : "aspect-square";

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[4px] bg-[#e8e6dc] border border-[#dedcd1] ${aspectClass} ${className}`}
    >
      <svg
        viewBox="0 0 320 320"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full block"
        aria-hidden="true"
      >
        <defs>
          <pattern id={`grid-${slug}`} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#141413" strokeOpacity="0.06" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="320" height="320" fill="#ebe8dd" />
        <rect width="320" height="320" fill={`url(#grid-${slug})`} />

        {/* === ORIGINAL 10 MULTIPLAYER BOARDS === */}
        {slug === "chess" && (
          <g>
            <rect x="24" y="34" width="180" height="180" fill="#4f604e" opacity="0.22" />
            <g transform="translate(56 56)">
              {Array.from({ length: 6 }).map((_, r) =>
                Array.from({ length: 6 }).map((__, c) => (
                  <rect key={`${r}-${c}`} x={c * 34} y={r * 34} width="34" height="34" fill={(r + c) % 2 === 0 ? "#f5f4ed" : "#495848"} />
                ))
              )}
              <rect x="0" y="0" width="204" height="204" fill="none" stroke="#141413" strokeWidth="1.5" />
            </g>
            <rect x="198" y="28" width="94" height="118" fill="#c47a4c" opacity="0.88" transform="rotate(6 245 87)" />
            <g transform="translate(216 54)" fill="#faf9f5">
              <circle cx="30" cy="18" r="11" />
              <path d="M16 42 L44 42 L49 78 L11 78 Z" />
              <rect x="9" y="80" width="42" height="8" rx="2" />
            </g>
            <g transform="translate(96 154)" fill="#141413">
              <path d="M18 0 L24 0 L24 10 L34 10 L34 16 L24 16 L24 28 L38 28 L32 62 L10 62 L4 28 L18 28 L18 16 L8 16 L8 10 L18 10 Z" />
              <rect x="2" y="64" width="38" height="8" rx="2" />
            </g>
            <circle cx="64" cy="252" r="26" fill="#e4c99a" opacity="0.92" />
          </g>
        )}

        {slug === "ludo" && (
          <g>
            <rect x="34" y="34" width="252" height="252" fill="#f5f4ed" stroke="#141413" strokeWidth="1.5" />
            <rect x="34" y="34" width="96" height="96" fill="#b94a3e" />
            <rect x="190" y="34" width="96" height="96" fill="#4f7c58" />
            <rect x="34" y="190" width="96" height="96" fill="#3d6b99" />
            <rect x="190" y="190" width="96" height="96" fill="#d4a63a" />
            <rect x="52" y="52" width="60" height="60" rx="6" fill="#faf9f5" />
            <rect x="208" y="52" width="60" height="60" rx="6" fill="#faf9f5" />
            <rect x="52" y="208" width="60" height="60" rx="6" fill="#faf9f5" />
            <rect x="208" y="208" width="60" height="60" rx="6" fill="#faf9f5" />
            <polygon points="130,130 190,130 160,160" fill="#4f7c58" />
            <polygon points="190,130 190,190 160,160" fill="#d4a63a" />
            <polygon points="130,190 190,190 160,160" fill="#3d6b99" />
            <polygon points="130,130 130,190 160,160" fill="#b94a3e" />
            <g transform="rotate(-12 160 160)">
              <rect x="138" y="138" width="44" height="44" rx="8" fill="#141413" />
              <circle cx="150" cy="150" r="3.4" fill="#faf9f5" />
              <circle cx="170" cy="150" r="3.4" fill="#faf9f5" />
              <circle cx="160" cy="160" r="3.4" fill="#faf9f5" />
              <circle cx="150" cy="170" r="3.4" fill="#faf9f5" />
              <circle cx="170" cy="170" r="3.4" fill="#faf9f5" />
            </g>
          </g>
        )}

        {slug === "tic-tac-toe" && (
          <g>
            <rect x="26" y="48" width="132" height="170" fill="#e6c77a" opacity="0.85" transform="rotate(-7 92 133)" />
            <g stroke="#141413" strokeWidth="4" strokeLinecap="round">
              <line x1="124" y1="54" x2="124" y2="266" />
              <line x1="196" y1="54" x2="196" y2="266" />
              <line x1="54" y1="124" x2="266" y2="124" />
              <line x1="54" y1="196" x2="266" y2="196" />
            </g>
            <g stroke="#c85a3a" strokeWidth="8" strokeLinecap="round">
              <line x1="72" y1="72" x2="106" y2="106" /><line x1="106" y1="72" x2="72" y2="106" />
              <line x1="143" y1="143" x2="177" y2="177" /><line x1="177" y1="143" x2="143" y2="177" />
              <line x1="214" y1="214" x2="248" y2="248" /><line x1="248" y1="214" x2="214" y2="248" />
            </g>
            <g fill="none" stroke="#2e4a62" strokeWidth="8">
              <circle cx="231" cy="89" r="19" /><circle cx="89" cy="231" r="19" />
            </g>
            <line x1="60" y1="60" x2="260" y2="260" stroke="#141413" strokeWidth="3" strokeDasharray="8 6" />
          </g>
        )}

        {slug === "backgammon" && (
          <g>
            <rect x="28" y="42" width="264" height="236" rx="4" fill="#d9be8c" stroke="#141413" strokeWidth="2" />
            <rect x="150" y="42" width="20" height="236" fill="#5e3e2b" />
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <g key={i}>
                <polygon points={`${32 + i * 19.5},44 ${51.5 + i * 19.5},44 ${41.7 + i * 19.5},136`} fill={i % 2 === 0 ? "#7c4d35" : "#3f5946"} />
                <polygon points={`${172 + i * 19.5},44 ${191.5 + i * 19.5},44 ${181.7 + i * 19.5},136`} fill={i % 2 === 0 ? "#3f5946" : "#7c4d35"} />
                <polygon points={`${32 + i * 19.5},276 ${51.5 + i * 19.5},276 ${41.7 + i * 19.5},184`} fill={i % 2 === 0 ? "#3f5946" : "#7c4d35"} />
                <polygon points={`${172 + i * 19.5},276 ${191.5 + i * 19.5},276 ${181.7 + i * 19.5},184`} fill={i % 2 === 0 ? "#7c4d35" : "#3f5946"} />
              </g>
            ))}
            {[62, 82, 102].map((y) => <circle key={`w-${y}`} cx="182" cy={y} r="9" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />)}
            {[258, 238, 218].map((y) => <circle key={`b-${y}`} cx="120" cy={y} r="9" fill="#141413" stroke="#faf9f5" strokeWidth="1" />)}
          </g>
        )}

        {slug === "checkers" && (
          <g>
            <g transform="translate(52 52)">
              {Array.from({ length: 6 }).map((_, r) =>
                Array.from({ length: 6 }).map((__, c) => (
                  <rect key={`${r}-${c}`} x={c * 36} y={r * 36} width="36" height="36" fill={(r + c) % 2 === 0 ? "#f5f4ed" : "#443d36"} />
                ))
              )}
              <rect width="216" height="216" fill="none" stroke="#141413" strokeWidth="1.5" />
            </g>
            {[
              [106, 70, "#8f3d2e"], [178, 70, "#8f3d2e"], [142, 106, "#8f3d2e"],
              [142, 178, "#1e1e1c"], [214, 178, "#1e1e1c"], [106, 214, "#1e1e1c"],
            ].map(([cx, cy, fill], i) => (
              <circle key={i} cx={cx as number} cy={cy as number} r="14" fill={fill as string} stroke="#faf9f5" strokeWidth="1.5" />
            ))}
            <path d="M142 106 L178 142 L214 178" fill="none" stroke="#e6c77a" strokeWidth="3" strokeDasharray="5 5" />
          </g>
        )}

        {slug === "connect-four" && (
          <g>
            <rect x="28" y="64" width="264" height="212" rx="10" fill="#355e8a" stroke="#141413" strokeWidth="2" />
            {Array.from({ length: 6 }).map((_, r) =>
              Array.from({ length: 7 }).map((__, c) => {
                const key = `${r}-${c}`;
                const red = ["5-2", "4-3", "3-4", "2-5", "5-1", "4-1"].includes(key);
                const gold = ["5-3", "5-4", "4-2", "3-3", "4-4"].includes(key);
                return <circle key={key} cx={54 + c * 35} cy={90 + r * 32} r="12" fill={red ? "#b84339" : gold ? "#d4a63a" : "#faf9f5"} stroke="#141413" strokeWidth="1.4" />;
              })
            )}
            <circle cx="159" cy="36" r="14" fill="#d4a63a" stroke="#141413" strokeWidth="1.5" />
          </g>
        )}

        {slug === "reversi" && (
          <g>
            <rect x="40" y="40" width="240" height="240" fill="#2e5e44" stroke="#141413" strokeWidth="2" />
            {Array.from({ length: 6 }).map((_, i) => (
              <g key={i} stroke="#141413" strokeOpacity="0.4" strokeWidth="1">
                <line x1={40 + i * 40} y1="40" x2={40 + i * 40} y2="280" />
                <line x1="40" y1={40 + i * 40} x2="280" y2={40 + i * 40} />
              </g>
            ))}
            {[
              [140, 140, "#141413"], [180, 140, "#faf9f5"], [140, 180, "#faf9f5"], [180, 180, "#141413"],
              [100, 140, "#141413"], [140, 100, "#faf9f5"], [220, 180, "#141413"], [180, 220, "#faf9f5"],
            ].map(([cx, cy, fill], i) => <circle key={i} cx={cx as number} cy={cy as number} r="15" fill={fill as string} stroke="#141413" strokeWidth="1" />)}
            <ellipse cx="220" cy="140" rx="7" ry="15" fill="#d6b85a" stroke="#141413" strokeWidth="1.2" />
          </g>
        )}

        {slug === "snakes-ladders" && (
          <g>
            <rect x="38" y="38" width="244" height="244" fill="#f5f4ed" stroke="#141413" strokeWidth="2" />
            {Array.from({ length: 5 }).map((_, r) =>
              Array.from({ length: 5 }).map((__, c) => (
                <rect key={`${r}-${c}`} x={38 + c * 48.8} y={38 + r * 48.8} width="48.8" height="48.8" fill={(r + c) % 2 === 0 ? "#ebe8dd" : "#d8b45c"} fillOpacity={(r + c) % 2 === 0 ? 1 : 0.45} stroke="#141413" strokeOpacity="0.2" />
              ))
            )}
            <g stroke="#2e4a62" strokeWidth="5" strokeLinecap="round">
              <line x1="86" y1="252" x2="178" y2="86" />
              <line x1="112" y1="266" x2="204" y2="100" />
            </g>
            <path d="M238 66 C 278 122, 198 148, 224 198 C 244 238, 178 250, 152 260" fill="none" stroke="#4d7c58" strokeWidth="12" strokeLinecap="round" />
            <circle cx="238" cy="66" r="11" fill="#4d7c58" stroke="#141413" strokeWidth="1.5" />
          </g>
        )}

        {slug === "battleship" && (
          <g>
            <rect x="34" y="34" width="252" height="252" fill="#2e4c68" stroke="#141413" strokeWidth="2" />
            {Array.from({ length: 8 }).map((_, i) => (
              <g key={i} stroke="#faf9f5" strokeOpacity="0.18" strokeWidth="1">
                <line x1={34 + i * 31.5} y1="34" x2={34 + i * 31.5} y2="286" />
                <line x1="34" y1={34 + i * 31.5} x2="286" y2={34 + i * 31.5} />
              </g>
            ))}
            <rect x="66" y="104" width="126" height="22" rx="11" fill="#cfd5d8" stroke="#141413" strokeWidth="1.5" />
            <rect x="200" y="162" width="22" height="94" rx="11" fill="#cfd5d8" stroke="#141413" strokeWidth="1.5" />
            <circle cx="113" cy="115" r="8" fill="#a84438" /><circle cx="145" cy="115" r="8" fill="#a84438" />
          </g>
        )}

        {slug === "memory-match" && (
          <g>
            <g transform="rotate(-8 95 100)">
              <rect x="44" y="42" width="102" height="122" rx="8" fill="#6e5c82" stroke="#141413" strokeWidth="1.5" />
              <circle cx="95" cy="103" r="22" fill="none" stroke="#faf9f5" strokeWidth="2.5" />
            </g>
            <g transform="rotate(6 220 116)">
              <rect x="168" y="54" width="102" height="122" rx="8" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
              <polygon points="219,86 244,132 194,132" fill="#c98b44" />
            </g>
            <g transform="rotate(-3 118 220)">
              <rect x="66" y="158" width="102" height="122" rx="8" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
              <polygon points="117,190 142,236 92,236" fill="#c98b44" />
            </g>
          </g>
        )}

        {/* === NEW 16 PLAYABLE GAMES === */}
        {slug === "level-devil" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#e6c77a" />
            <rect x="0" y="218" width="112" height="102" fill="#141413" />
            <rect x="168" y="218" width="152" height="102" fill="#141413" />
            {/* Falling bridge segment */}
            <rect x="116" y="236" width="48" height="18" fill="#b84339" stroke="#141413" strokeWidth="2" transform="rotate(14 140 245)" />
            {/* Pop-up spikes */}
            {[178, 194, 210].map((x) => (
              <polygon key={x} points={`${x},218 ${x + 8},196 ${x + 16},218`} fill="#b84339" stroke="#141413" strokeWidth="1.5" />
            ))}
            {/* Hero character jumping */}
            <g transform="translate(88 158) rotate(-10)">
              <rect x="0" y="0" width="28" height="34" rx="5" fill="#141413" />
              <circle cx="10" cy="12" r="3.5" fill="#faf9f5" />
              <circle cx="20" cy="12" r="3.5" fill="#faf9f5" />
              <rect x="4" y="34" width="7" height="10" fill="#141413" />
              <rect x="17" y="30" width="7" height="10" fill="#141413" />
            </g>
            {/* Exit Door */}
            <rect x="242" y="152" width="42" height="66" rx="4" fill="#faf9f5" stroke="#141413" strokeWidth="3" />
            <circle cx="274" cy="186" r="3.5" fill="#141413" />
            {/* Saw blade */}
            <circle cx="195" cy="96" r="22" fill="#b84339" stroke="#141413" strokeWidth="2" />
            <circle cx="195" cy="96" r="7" fill="#faf9f5" />
          </g>
        )}

        {slug === "minesweeper" && (
          <g>
            <g transform="translate(46 46)">
              {Array.from({ length: 5 }).map((_, r) =>
                Array.from({ length: 5 }).map((__, c) => {
                  const open = (r + c) < 4 || (r === 2 && c === 2);
                  return (
                    <rect key={`${r}-${c}`} x={c * 46} y={r * 46} width="42" height="42" rx="4" fill={open ? "#faf9f5" : "#c2c0b6"} stroke="#141413" strokeWidth="1.2" />
                  );
                })
              )}
              <text x="67" y="74" textAnchor="middle" fontFamily="monospace" fontSize="22" fontWeight="700" fill="#355e8a">1</text>
              <text x="113" y="74" textAnchor="middle" fontFamily="monospace" fontSize="22" fontWeight="700" fill="#4d7c58">2</text>
              <text x="21" y="120" textAnchor="middle" fontFamily="monospace" fontSize="22" fontWeight="700" fill="#b94a3e">3</text>
              {/* Flag */}
              <path d="M159 102 V128 M159 102 L176 110 L159 118" fill="#b94a3e" stroke="#141413" strokeWidth="2" />
              {/* Mine */}
              <circle cx="159" cy="159" r="12" fill="#141413" />
              <line x1="159" y1="142" x2="159" y2="176" stroke="#141413" strokeWidth="3" />
              <line x1="142" y1="159" x2="176" y2="159" stroke="#141413" strokeWidth="3" />
            </g>
          </g>
        )}

        {slug === "sudoku" && (
          <g>
            <rect x="44" y="44" width="232" height="232" fill="#faf9f5" stroke="#141413" strokeWidth="3" />
            {[1, 2].map((i) => (
              <g key={i} stroke="#141413" strokeWidth="2.5">
                <line x1={44 + i * 77.3} y1="44" x2={44 + i * 77.3} y2="276" />
                <line x1="44" y1={44 + i * 77.3} x2="276" y2={44 + i * 77.3} />
              </g>
            ))}
            <rect x="121" y="121" width="77" height="77" fill="#c47a4c" opacity="0.28" />
            <text x="82" y="94" textAnchor="middle" fontFamily="serif" fontSize="34" fontWeight="700" fill="#141413">9</text>
            <text x="160" y="172" textAnchor="middle" fontFamily="serif" fontSize="34" fontWeight="700" fill="#2e4a62">5</text>
            <text x="237" y="94" textAnchor="middle" fontFamily="serif" fontSize="34" fontWeight="700" fill="#141413">4</text>
            <text x="237" y="250" textAnchor="middle" fontFamily="serif" fontSize="34" fontWeight="700" fill="#c47a4c">7</text>
            <text x="82" y="250" textAnchor="middle" fontFamily="serif" fontSize="34" fontWeight="700" fill="#141413">2</text>
          </g>
        )}

        {slug === "2048" && (
          <g>
            <rect x="44" y="44" width="232" height="232" rx="14" fill="#c2c0b6" stroke="#141413" strokeWidth="2" />
            {[
              [58, 58, "#f5f4ed", "#141413", "4"],
              [166, 58, "#e4c99a", "#141413", "64"],
              [58, 166, "#c98b44", "#faf9f5", "512"],
              [166, 166, "#b94a3e", "#faf9f5", "2048"],
            ].map(([x, y, bg, fg, label]) => (
              <g key={label as string}>
                <rect x={x as number} y={y as number} width="96" height="96" rx="10" fill={bg as string} stroke="#141413" strokeWidth="1.5" />
                <text x={(x as number) + 48} y={(y as number) + 57} textAnchor="middle" fontFamily="sans-serif" fontWeight="700" fontSize={label === "2048" ? "26" : "30"} fill={fg as string}>
                  {label}
                </text>
              </g>
            ))}
          </g>
        )}

        {slug === "snake" && (
          <g>
            <rect x="34" y="34" width="252" height="252" rx="12" fill="#141413" />
            <path d="M74 226 H166 V148 H228 V96" fill="none" stroke="#4d7c58" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="228" cy="96" r="14" fill="#65a36e" />
            <circle cx="224" cy="91" r="2.5" fill="#faf9f5" /><circle cx="232" cy="91" r="2.5" fill="#faf9f5" />
            <circle cx="96" cy="96" r="12" fill="#d4a63a" />
          </g>
        )}

        {slug === "brick-breaker" && (
          <g>
            <rect x="28" y="34" width="264" height="252" rx="10" fill="#141413" />
            {[0, 1, 2, 3, 4].map((c) => (
              <g key={c}>
                <rect x={42 + c * 48} y="54" width="42" height="18" rx="3" fill="#b84339" />
                <rect x={42 + c * 48} y="78" width="42" height="18" rx="3" fill="#d4a63a" />
                <rect x={42 + c * 48} y="102" width="42" height="18" rx="3" fill="#355e8a" />
              </g>
            ))}
            <circle cx="176" cy="186" r="10" fill="#faf9f5" />
            <path d="M128 242 L176 186" stroke="#faf9f5" strokeOpacity="0.4" strokeWidth="2" strokeDasharray="4 4" />
            <rect x="116" y="250" width="88" height="14" rx="7" fill="#faf9f5" />
          </g>
        )}

        {slug === "pong-duel" && (
          <g>
            <rect x="28" y="54" width="264" height="212" rx="10" fill="#2e5e44" stroke="#141413" strokeWidth="2" />
            <line x1="160" y1="54" x2="160" y2="266" stroke="#faf9f5" strokeOpacity="0.5" strokeWidth="3" strokeDasharray="8 8" />
            <rect x="46" y="112" width="14" height="68" rx="5" fill="#faf9f5" />
            <rect x="260" y="148" width="14" height="68" rx="5" fill="#c85a3a" />
            <circle cx="160" cy="160" r="11" fill="#e6c77a" stroke="#141413" strokeWidth="1.5" />
          </g>
        )}

        {slug === "penalty-shootout" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#4d7c58" />
            <rect x="44" y="66" width="232" height="114" fill="none" stroke="#faf9f5" strokeWidth="8" />
            {[1, 2, 3, 4].map((i) => <line key={i} x1={44 + i * 46} y1="66" x2={44 + i * 46} y2="180" stroke="#faf9f5" strokeOpacity="0.35" strokeWidth="1.5" />)}
            {[1, 2].map((i) => <line key={i} x1="44" y1={66 + i * 38} x2="276" y2={66 + i * 38} stroke="#faf9f5" strokeOpacity="0.35" strokeWidth="1.5" />)}
            <circle cx="160" cy="244" r="22" fill="#faf9f5" stroke="#141413" strokeWidth="2.5" />
            <polygon points="160,231 169,238 166,249 154,249 151,238" fill="#141413" />
            <circle cx="226" cy="108" r="14" fill="#d4a63a" fillOpacity="0.85" stroke="#faf9f5" strokeWidth="2" />
          </g>
        )}

        {slug === "dots-and-boxes" && (
          <g>
            <rect x="64" y="64" width="96" height="96" fill="#3d6b99" fillOpacity="0.28" />
            <rect x="160" y="160" width="96" height="96" fill="#b94a3e" fillOpacity="0.28" />
            <g stroke="#3d6b99" strokeWidth="6" strokeLinecap="round">
              <line x1="64" y1="64" x2="160" y2="64" /><line x1="160" y1="64" x2="160" y2="160" />
              <line x1="64" y1="160" x2="160" y2="160" /><line x1="64" y1="64" x2="64" y2="160" />
            </g>
            <g stroke="#b94a3e" strokeWidth="6" strokeLinecap="round">
              <line x1="160" y1="160" x2="256" y2="160" /><line x1="256" y1="160" x2="256" y2="256" />
              <line x1="160" y1="256" x2="256" y2="256" /><line x1="160" y1="160" x2="160" y2="256" />
            </g>
            {[64, 160, 256].map((x) => [64, 160, 256].map((y) => <circle key={`${x}-${y}`} cx={x} cy={y} r="9" fill="#141413" />))}
          </g>
        )}

        {slug === "gomoku" && (
          <g>
            <rect x="38" y="38" width="244" height="244" rx="6" fill="#e4c99a" stroke="#141413" strokeWidth="2" />
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i} stroke="#141413" strokeOpacity="0.55" strokeWidth="1.5">
                <line x1={68 + i * 46} y1="54" x2={68 + i * 46} y2="266" />
                <line x1="54" y1={68 + i * 46} x2="266" y2={68 + i * 46} />
              </g>
            ))}
            {[0, 1, 2, 3].map((i) => <circle key={`b-${i}`} cx={68 + i * 46} cy={68 + i * 46} r="14" fill="#141413" />)}
            <circle cx={114} cy={160} r="14" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
            <circle cx={160} cy={114} r="14" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
            <circle cx={206} cy={206} r="14" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
          </g>
        )}

        {slug === "blackjack-21" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#2e5e44" />
            <g transform="rotate(-12 128 156)">
              <rect x="76" y="76" width="104" height="148" rx="10" fill="#faf9f5" stroke="#141413" strokeWidth="2" />
              <text x="94" y="106" fontFamily="serif" fontSize="24" fontWeight="700" fill="#141413">A</text>
              <circle cx="128" cy="150" r="18" fill="#141413" />
            </g>
            <g transform="rotate(10 190 164)">
              <rect x="138" y="84" width="104" height="148" rx="10" fill="#faf9f5" stroke="#141413" strokeWidth="2" />
              <text x="156" y="114" fontFamily="serif" fontSize="24" fontWeight="700" fill="#b94a3e">K</text>
              <path d="M190 144 L206 160 L190 176 L174 160 Z" fill="#b94a3e" />
            </g>
            <circle cx="242" cy="248" r="24" fill="#d4a63a" stroke="#141413" strokeWidth="2" />
            <text x="242" y="254" textAnchor="middle" fontFamily="monospace" fontWeight="700" fontSize="14" fill="#141413">21</text>
          </g>
        )}

        {slug === "solitaire" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#2e5e44" />
            {[
              [44, 56, "#faf9f5", "#141413", "K"],
              [96, 86, "#faf9f5", "#b94a3e", "Q"],
              [148, 116, "#faf9f5", "#141413", "J"],
              [200, 146, "#faf9f5", "#b94a3e", "10"],
            ].map(([x, y, bg, fg, label]) => (
              <g key={label as string}>
                <rect x={x as number} y={y as number} width="78" height="114" rx="8" fill={bg as string} stroke="#141413" strokeWidth="2" />
                <text x={(x as number) + 14} y={(y as number) + 28} fontFamily="serif" fontSize="22" fontWeight="700" fill={fg as string}>{label}</text>
              </g>
            ))}
          </g>
        )}

        {slug === "simon-echo" && (
          <g transform="translate(160 160)">
            <circle r="108" fill="#141413" />
            <path d="M-8,-8 L-8,-94 A94,94 0 0,0 -94,-8 Z" fill="#b94a3e" />
            <path d="M8,-8 L94,-8 A94,94 0 0,0 8,-94 Z" fill="#4d7c58" />
            <path d="M-8,8 L-94,8 A94,94 0 0,0 -8,94 Z" fill="#d4a63a" />
            <path d="M8,8 L8,94 A94,94 0 0,0 94,8 Z" fill="#3d6b99" />
            <circle r="30" fill="#faf9f5" stroke="#141413" strokeWidth="4" />
          </g>
        )}

        {slug === "whack-a-tile" && (
          <g transform="translate(52 52)">
            {Array.from({ length: 3 }).map((_, r) =>
              Array.from({ length: 3 }).map((__, c) => {
                const isHit = r === 1 && c === 1;
                const isGold = r === 0 && c === 2;
                return (
                  <rect key={`${r}-${c}`} x={c * 74} y={r * 74} width="66" height="66" rx="12" fill={isHit ? "#c85a3a" : isGold ? "#d4a63a" : "#dedcd1"} stroke="#141413" strokeWidth="2" />
                );
              })
            )}
            <circle cx="107" cy="107" r="14" fill="#faf9f5" />
          </g>
        )}

        {slug === "word-guess" && (
          <g transform="translate(36 86)">
            {[
              ["P", "#4d7c58", "#faf9f5"],
              ["A", "#dedcd1", "#141413"],
              ["R", "#d4a63a", "#141413"],
              ["L", "#dedcd1", "#141413"],
              ["Y", "#4d7c58", "#faf9f5"],
            ].map(([ch, bg, fg], i) => (
              <g key={i}>
                <rect x={i * 50} y="0" width="44" height="48" rx="6" fill={bg} stroke="#141413" strokeWidth="1.8" />
                <text x={i * 50 + 22} y="32" textAnchor="middle" fontFamily="sans-serif" fontWeight="700" fontSize="22" fill={fg}>{ch}</text>
              </g>
            ))}
            {[
              ["W", "#4d7c58", "#faf9f5"],
              ["O", "#4d7c58", "#faf9f5"],
              ["R", "#4d7c58", "#faf9f5"],
              ["D", "#4d7c58", "#faf9f5"],
              ["S", "#4d7c58", "#faf9f5"],
            ].map(([ch, bg, fg], i) => (
              <g key={`2-${i}`}>
                <rect x={i * 50} y="60" width="44" height="48" rx="6" fill={bg} stroke="#141413" strokeWidth="1.8" />
                <text x={i * 50 + 22} y="92" textAnchor="middle" fontFamily="sans-serif" fontWeight="700" fontSize="22" fill={fg}>{ch}</text>
              </g>
            ))}
          </g>
        )}

        {slug === "quick-math" && (
          <g>
            <rect x="44" y="44" width="232" height="232" rx="16" fill="#355e8a" stroke="#141413" strokeWidth="2" />
            <text x="160" y="138" textAnchor="middle" fontFamily="monospace" fontSize="42" fontWeight="700" fill="#faf9f5">12×7</text>
            <rect x="68" y="176" width="184" height="58" rx="10" fill="#e6c77a" stroke="#141413" strokeWidth="2" />
            <text x="160" y="216" textAnchor="middle" fontFamily="sans-serif" fontSize="34" fontWeight="700" fill="#141413">= 84</text>
          </g>
        )}

        {/* === NEW 11 FORMERLY-UPCOMING & TROLL/RAGEBAIT TITLES === */}
        {slug === "mancala" && (
          <g>
            <rect x="26" y="88" width="268" height="144" rx="34" fill="#9c6b3f" stroke="#141413" strokeWidth="2" />
            {[74, 117, 160, 203, 246].map((cx, i) => (
              <g key={cx}>
                <circle cx={cx} cy="130" r="17" fill="#6b4524" />
                <circle cx={cx} cy="190" r="17" fill="#6b4524" />
                <circle cx={cx - 4} cy="127" r="5" fill="#4d7c58" />
                <circle cx={cx + 5} cy="132" r="5" fill="#d4a63a" />
                <circle cx={cx + (i % 2 === 0 ? -4 : 4)} cy="189" r="5" fill="#355e8a" />
              </g>
            ))}
          </g>
        )}

        {slug === "go-9x9" && (
          <g>
            <rect x="40" y="40" width="240" height="240" rx="6" fill="#dbb978" stroke="#141413" strokeWidth="2" />
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i} stroke="#141413" strokeOpacity="0.6" strokeWidth="1.5">
                <line x1={76 + i * 42} y1="54" x2={76 + i * 42} y2="266" />
                <line x1="54" y1={76 + i * 42} x2="266" y2={76 + i * 42} />
              </g>
            ))}
            <circle cx="118" cy="118" r="14" fill="#141413" />
            <circle cx="160" cy="118" r="14" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
            <circle cx="160" cy="160" r="14" fill="#141413" />
            <circle cx="202" cy="160" r="14" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
            <circle cx="118" cy="202" r="14" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
          </g>
        )}

        {slug === "mahjong-solitaire" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#2e5e44" />
            {[0, 1, 2].map((i) => (
              <rect key={i} x={62 + i * 44} y={54 + i * 32} width="98" height="128" rx="10" fill="#faf9f5" stroke="#141413" strokeWidth="2" />
            ))}
            <text x="199" y="196" textAnchor="middle" fontSize="48" fill="#b94a3e">🀄</text>
          </g>
        )}

        {slug === "micro-circuit" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#4d7c58" />
            <rect x="36" y="54" width="248" height="212" rx="68" fill="none" stroke="#2b2b29" strokeWidth="42" />
            <rect x="36" y="54" width="248" height="212" rx="68" fill="none" stroke="#faf9f5" strokeWidth="2.5" strokeDasharray="10 10" />
            <rect x="136" y="25" width="44" height="22" rx="6" fill="#c85a3a" stroke="#faf9f5" strokeWidth="2" />
          </g>
        )}

        {slug === "poker-practice" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#2c5b41" />
            <g transform="rotate(-8 118 145)">
              <rect x="74" y="76" width="88" height="132" rx="10" fill="#faf9f5" stroke="#141413" strokeWidth="2" />
              <text x="92" y="110" fontFamily="serif" fontSize="26" fontWeight="700" fill="#b94a3e">A♥</text>
            </g>
            <g transform="rotate(8 198 158)">
              <rect x="154" y="88" width="88" height="132" rx="10" fill="#faf9f5" stroke="#141413" strokeWidth="2" />
              <text x="172" y="122" fontFamily="serif" fontSize="26" fontWeight="700" fill="#141413">A♠</text>
            </g>
            <circle cx="160" cy="252" r="24" fill="#d4a63a" stroke="#141413" strokeWidth="2" />
            <circle cx="160" cy="252" r="14" fill="none" stroke="#faf9f5" strokeWidth="2" strokeDasharray="4 3" />
          </g>
        )}

        {slug === "echo-labyrinth" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#141413" />
            <circle cx="160" cy="160" r="98" fill="#ebe7dc" fillOpacity="0.16" />
            <g stroke="#ebe7dc" strokeWidth="6" fill="none" strokeLinecap="square">
              <rect x="52" y="52" width="216" height="216" />
              <path d="M52 120 H188 M120 200 H268 M120 120 V200 M204 52 V140" />
            </g>
            <circle cx="102" cy="86" r="12" fill="#c85a3a" />
            <circle cx="228" cy="232" r="11" fill="#d4a63a" />
          </g>
        )}

        {slug === "dont-trust-ui" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#ebe8dd" />
            <rect x="52" y="88" width="216" height="66" rx="14" fill="#4d7c58" stroke="#141413" strokeWidth="3" />
            <text x="160" y="130" textAnchor="middle" fontFamily="sans-serif" fontWeight="800" fontSize="26" fill="#faf9f5">RED?</text>
            <rect x="64" y="186" width="192" height="52" rx="12" fill="#b94a3e" stroke="#141413" strokeWidth="2.5" />
            <text x="160" y="219" textAnchor="middle" fontFamily="monospace" fontWeight="700" fontSize="18" fill="#faf9f5">DO NOT TAP</text>
            <circle cx="278" cy="52" r="6" fill="#141413" />
          </g>
        )}

        {slug === "rage-flappy" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#e8cf8a" />
            <rect x="172" y="0" width="54" height="118" fill="#6e5c82" stroke="#141413" strokeWidth="2.5" />
            <rect x="172" y="202" width="54" height="118" fill="#6e5c82" stroke="#141413" strokeWidth="2.5" />
            <circle cx="96" cy="148" r="22" fill="#141413" />
            <circle cx="104" cy="142" r="5" fill="#faf9f5" />
            <polygon points="116,144 134,150 116,156" fill="#c85a3a" />
          </g>
        )}

        {slug === "troll-quiz" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#141413" />
            <text x="160" y="152" textAnchor="middle" fontFamily="serif" fontSize="92" fontWeight="700" fill="#e6c77a">?</text>
            <rect x="60" y="206" width="200" height="44" rx="10" fill="#b94a3e" />
            <text x="160" y="234" textAnchor="middle" fontFamily="monospace" fontWeight="700" fontSize="16" fill="#faf9f5">SKIP = TRAP</text>
          </g>
        )}

        {slug === "lying-maze" && (
          <g>
            <rect x="0" y="0" width="320" height="320" fill="#141413" />
            <rect x="40" y="40" width="240" height="240" fill="#ebe7dc" />
            <path d="M40 120 H200 M120 200 H280 M120 120 V200" stroke="#30302e" strokeWidth="18" />
            <circle cx="80" cy="80" r="14" fill="#b94a3e" />
            <rect x="218" y="218" width="42" height="42" rx="6" fill="#4d7c58" />
            <path d="M150 76 H210 L195 62 M210 76 L195 90" stroke="#b94a3e" strokeWidth="5" fill="none" />
          </g>
        )}

        {slug === "rage-snake" && (
          <g>
            <rect x="34" y="34" width="252" height="252" rx="12" fill="#141413" />
            <path d="M74 226 H166 V148 H228 V96" fill="none" stroke="#b94a3e" strokeWidth="26" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="228" cy="96" r="14" fill="#e26d61" />
            <circle cx="96" cy="96" r="13" fill="#6e5c82" />
            <rect x="190" y="190" width="28" height="28" rx="4" fill="#355e8a" />
          </g>
        )}
      </svg>
    </div>
  );
}

/** Cover artwork for Upcoming Games roadmap entries. */
export function UpcomingArtwork({ item }: { item: UpcomingGameMeta }) {
  const [c1, c2, c3] = item.accentPalette;
  return (
    <div className="relative w-full aspect-[16/10] overflow-hidden rounded-[6px] border border-dashed border-[#c2c0b6] bg-[#ebe8dd]">
      <svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" className="w-full h-full block" aria-hidden="true">
        <rect width="320" height="200" fill="#ebe8dd" />
        {item.motif === "stones" && (
          <g>
            <rect x="28" y="54" width="264" height="92" rx="22" fill={c1} stroke="#141413" strokeWidth="1.5" />
            {[74, 118, 162, 206, 250].map((cx, i) => (
              <g key={cx}>
                <circle cx={cx} cy="84" r="16" fill={c2} />
                <circle cx={cx} cy="118" r="16" fill={c2} />
                {i % 2 === 0 && <circle cx={cx - 4} cy="84" r="5" fill={c3} />}
              </g>
            ))}
          </g>
        )}
        {item.motif === "grid" && (
          <g>
            <rect x="64" y="22" width="192" height="156" fill={c1} stroke="#141413" strokeWidth="1.5" />
            {[0, 1, 2, 3, 4].map((i) => (
              <g key={i} stroke="#141413" strokeOpacity="0.45">
                <line x1={88 + i * 36} y1="34" x2={88 + i * 36} y2="166" />
                <line x1="76" y1={42 + i * 28} x2="244" y2={42 + i * 28} />
              </g>
            ))}
            <circle cx="124" cy="98" r="11" fill={c2} />
            <circle cx="160" cy="98" r="11" fill={c3} stroke="#141413" strokeWidth="1" />
            <circle cx="196" cy="70" r="11" fill={c2} />
          </g>
        )}
        {item.motif === "tiles" && (
          <g>
            {[0, 1, 2].map((i) => (
              <rect key={i} x={72 + i * 44} y={48 + i * 16} width="72" height="88" rx="6" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" />
            ))}
            <circle cx="108" cy="92" r="14" fill={c1} />
            <rect x="142" y="96" width="20" height="24" rx="2" fill={c2} />
          </g>
        )}
        {item.motif === "track" && (
          <g>
            <rect x="34" y="34" width="252" height="132" rx="62" fill="none" stroke="#141413" strokeWidth="26" />
            <rect x="34" y="34" width="252" height="132" rx="62" fill="none" stroke="#faf9f5" strokeWidth="2" strokeDasharray="8 8" />
            <rect x="146" y="22" width="28" height="16" rx="4" fill={c2} />
          </g>
        )}
        {item.motif === "cards" && (
          <g>
            <rect x="86" y="42" width="76" height="114" rx="8" fill="#faf9f5" stroke="#141413" strokeWidth="1.5" transform="rotate(-10 124 99)" />
            <rect x="156" y="42" width="76" height="114" rx="8" fill={c2} stroke="#141413" strokeWidth="1.5" transform="rotate(10 194 99)" />
          </g>
        )}
        {item.motif === "maze" && (
          <g stroke="#141413" strokeWidth="6" fill="none" strokeLinecap="square">
            <rect x="64" y="28" width="192" height="144" />
            <path d="M64 78 H180 M120 126 H256 M120 78 V126 M200 28 V90" />
            <circle cx="96" cy="54" r="7" fill={c2} stroke="none" />
          </g>
        )}
      </svg>
    </div>
  );
}
