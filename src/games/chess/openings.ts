export interface OpeningLesson {
  id: string;
  name: string;
  eco: string;
  moves: string[];
  fen: string;
  summary: string;
  keyIdeas: string[];
}

export const CHESS_OPENINGS: OpeningLesson[] = [
  {
    id: "italian",
    name: "Italian Game",
    eco: "C50",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bc4"],
    fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
    summary: "Rapid piece development targeting Black's f7 square while preparing kingside castling.",
    keyIdeas: ["Develop Bc4 quickly before c3 and d4.", "Contest the center without neglecting King safety."],
  },
  {
    id: "ruy-lopez",
    name: "Ruy Lopez",
    eco: "C60",
    moves: ["e4", "e5", "Nf3", "Nc6", "Bb5"],
    fen: "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
    summary: "One of the oldest classical openings, exerting long-term pressure on the defender of e5.",
    keyIdeas: ["Build a strong pawn center with c3 and d4.", "Understand tactical pins along the a4–e8 diagonal."],
  },
  {
    id: "sicilian",
    name: "Sicilian Defense",
    eco: "B20",
    moves: ["e4", "c5", "Nf3"],
    fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2",
    summary: "Black's most combative reply to 1.e4, immediately unbalancing the center for counterplay.",
    keyIdeas: ["Fight for d4 with the c-pawn.", "Active queenside play via the half-open c-file."],
  },
  {
    id: "queens-gambit",
    name: "Queen's Gambit",
    eco: "D06",
    moves: ["d4", "d5", "c4"],
    fen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq c3 0 2",
    summary: "White offers a wing pawn to deflect Black's central d5 pawn and seize space.",
    keyIdeas: ["If Black takes dxc4, White regains it easily.", "Develop knights toward the center before pushing e4."],
  },
  {
    id: "london",
    name: "London System",
    eco: "D02",
    moves: ["d4", "d5", "Nf3", "Nf6", "Bf4"],
    fen: "rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R b KQkq - 3 3",
    summary: "A solid, flexible setup built around a dark-squared bishop outside the pawn chain.",
    keyIdeas: ["Pyramid pawn structure: c3–d4–e3.", "Place the knight on e5 when Black allows it."],
  },
  {
    id: "caro-kann",
    name: "Caro-Kann Defense",
    eco: "B10",
    moves: ["e4", "c6", "d4", "d5"],
    fen: "rnbqkbnr/pp2pppp/2p5/3p4/3PP3/8/PPP2PPP/RNBQKBNR w KQkq d6 0 3",
    summary: "Reliable structure supporting ...d5 while keeping the light-squared bishop free to develop.",
    keyIdeas: ["Trade into favorable endgames.", "Keep the king pawn structure intact."],
  },
];
