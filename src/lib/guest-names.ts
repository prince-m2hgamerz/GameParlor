const ADJECTIVES = [
  "Swift",
  "Silver",
  "Bold",
  "Clever",
  "Ember",
  "Cobalt",
  "Velvet",
  "Nimble",
  "Crispy",
  "Lucky",
  "Brass",
  "Sneaky",
  "Amber",
  "Daring",
  "Shadow",
  "Maple",
  "Witty",
  "Quiet",
];

const NOUNS = [
  "Fox",
  "Rook",
  "Otter",
  "Pawn",
  "Owl",
  "Falcon",
  "Knight",
  "Lynx",
  "Badger",
  "Bishop",
  "Finch",
  "Heron",
  "Jackal",
  "Marten",
  "Puffin",
  "Viper",
  "Wolf",
  "Crane",
];

/** Generate a memorable non-generic random guest player name (max 20 chars). */
export function generateGuestName(seedStr?: string): string {
  let aIdx: number;
  let nIdx: number;
  let tag: number;

  if (seedStr) {
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    h >>>= 0;
    aIdx = h % ADJECTIVES.length;
    nIdx = (h >>> 5) % NOUNS.length;
    tag = 100 + ((h >>> 11) % 900);
  } else {
    aIdx = Math.floor(Math.random() * ADJECTIVES.length);
    nIdx = Math.floor(Math.random() * NOUNS.length);
    tag = 100 + Math.floor(Math.random() * 900);
  }

  return `${ADJECTIVES[aIdx]}${NOUNS[nIdx]}_${tag}`;
}

export function isGenericGuestName(name?: string | null): boolean {
  if (!name) return true;
  const trimmed = name.trim().toLowerCase();
  return trimmed === "" || trimmed === "guest" || trimmed === "guest player" || trimmed === "player";
}
