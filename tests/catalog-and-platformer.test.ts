import { describe, it, expect } from "vitest";
import { CATEGORY_LIST, GAMES_LIST, MULTIPLAYER_GAMES, UPCOMING_GAMES } from "@/games/registry";
import { LEVEL_DEVIL_STAGES } from "@/games/level-devil/levels";
import { generateAutoLevel } from "@/games/level-devil/generator";
import { generateGuestName, isGenericGuestName } from "@/lib/guest-names";

describe("Expanded Catalog & Category Registry", () => {
  it("exposes 11 unique categories and every category has at least 1 playable game", () => {
    expect(CATEGORY_LIST).toHaveLength(11);
    const catIds = new Set(CATEGORY_LIST.map((c) => c.id));
    expect(catIds.size).toBe(11);

    for (const cat of CATEGORY_LIST) {
      const games = GAMES_LIST.filter((g) => g.category === cat.id);
      expect(games.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("has 37 unique playable games with zero duplicates and empty upcoming list", () => {
    expect(GAMES_LIST).toHaveLength(37);
    const slugs = new Set(GAMES_LIST.map((g) => g.slug));
    expect(slugs.size).toBe(37);
    expect(MULTIPLAYER_GAMES).toHaveLength(10);
    expect(UPCOMING_GAMES).toHaveLength(0);
  });

  it("ensures every game belongs to a declared category & subcategory and has controlsHint", () => {
    for (const g of GAMES_LIST) {
      const cat = CATEGORY_LIST.find((c) => c.id === g.category);
      expect(cat).toBeDefined();
      expect(cat!.subcategories).toContain(g.subcategory);
      expect(g.controlsHint.length).toBeGreaterThan(5);
      expect(g.quickSteps.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("Level Bihar Stages & Automatic Level Generator", () => {
  it("defines 16 handcrafted stages with valid spawns, exit doors, and blocks", () => {
    expect(LEVEL_DEVIL_STAGES).toHaveLength(16);
    for (const st of LEVEL_DEVIL_STAGES) {
      expect(st.spawn.x).toBeGreaterThanOrEqual(0);
      expect(st.spawn.x).toBeLessThan(800);
      expect(st.door.x).toBeGreaterThan(st.spawn.x);
      expect(st.door.x + st.door.w).toBeLessThanOrEqual(800);
      expect(st.blocks.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("deterministically generates valid, completable seeded troll stages across all tiers", () => {
    for (const tier of ["spicy", "brutal", "insane"] as const) {
      const a = generateAutoLevel(4821, tier);
      const b = generateAutoLevel(4821, tier);
      expect(a).toEqual(b);
      expect(a.blocks.length).toBeGreaterThanOrEqual(4);
      expect(a.door.x).toBeGreaterThan(600);
      expect(a.door.x + a.door.w).toBeLessThanOrEqual(800);
    }
  });
});

describe("Random Guest Names", () => {
  it("never produces generic Guest Player strings and generates varied names", () => {
    const names = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const name = generateGuestName(`seed-${i}`);
      expect(isGenericGuestName(name)).toBe(false);
      expect(name.length).toBeGreaterThanOrEqual(6);
      names.add(name);
    }
    expect(names.size).toBeGreaterThan(6);
    expect(isGenericGuestName("Guest Player")).toBe(true);
    expect(isGenericGuestName("Guest")).toBe(true);
  });
});
