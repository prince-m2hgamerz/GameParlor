"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { CATEGORY_LIST } from "@/games/registry";
import { cx } from "@/components/design-system";

const FOOTER_SECTIONS: Array<{
  title: string;
  links: Array<{ label: string; href: string }>;
}> = [
  {
    title: "Categories",
    links: CATEGORY_LIST.map((c) => ({
      label: c.shortName,
      href: `/games/category/${c.slug}`,
    })),
  },
  {
    title: "Popular",
    links: [
      { label: "Level Bihar", href: "/games/level-devil/play" },
      { label: "Don't Trust UI", href: "/games/dont-trust-ui/play" },
      { label: "Rage Flappy", href: "/games/rage-flappy/play" },
      { label: "Chess", href: "/games/chess/play" },
      { label: "Ludo", href: "/games/ludo/play" },
      { label: "Mancala", href: "/games/mancala/play" },
      { label: "Go 9×9", href: "/games/go-9x9/play" },
      { label: "Poker Practice", href: "/games/poker-practice/play" },
      { label: "Mahjong", href: "/games/mahjong-solitaire/play" },
    ],
  },
  {
    title: "Platform",
    links: [
      { label: "All games (37)", href: "/games" },
      { label: "Troll & Ragebait", href: "/games/category/troll-ragebait" },
      { label: "Online rooms", href: "/play" },
      { label: "Tournaments", href: "/tournaments" },
      { label: "Create tournament", href: "/tournaments/create" },
      { label: "Rankings", href: "/leaderboards" },
      { label: "Friends", href: "/friends" },
      { label: "Dashboard", href: "/dashboard" },
      { label: "Settings", href: "/settings" },
    ],
  },
  {
    title: "Info & Legal",
    links: [
      { label: "About", href: "/about" },
      { label: "Fair play rules", href: "/rules" },
      { label: "Privacy policy", href: "/privacy" },
      { label: "Terms of service", href: "/terms" },
      { label: "Contact & support", href: "/contact" },
    ],
  },
];

export function Footer() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <footer className="w-full bg-[#141413] text-[#87867f] py-12 sm:py-14 mt-16 pb-24 md:pb-14">
      <div className="editorial-container">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5 flex flex-col justify-between gap-6">
            <div>
              <Link
                href="/"
                className="type-title-sm tracking-[0.22em] uppercase text-[#faf9f5] inline-block"
              >
                PARLOR
              </Link>
              <p className="type-lead-serif text-[#faf9f5] mt-4">
                37 games. 11 categories. One quiet arcade.
              </p>
            </div>
            <p className="type-mono-xs text-[#87867f]">
              FAIR PLAY · VIRTUAL POINTS ONLY · © {new Date().getFullYear()} PARLOR
            </p>
          </div>

          <div className="lg:col-span-7 border-b border-[#3d3d3a]">
            {FOOTER_SECTIONS.map((section, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div key={section.title} className="border-t border-[#3d3d3a]">
                  <button
                    type="button"
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full flex items-center justify-between py-3 min-h-[48px] text-left cursor-pointer text-[#87867f] hover:text-[#faf9f5] transition-colors"
                  >
                    <span className="type-body-sm">{section.title}</span>
                    <ChevronDown
                      className={cx(
                        "w-4 h-4 transition-transform shrink-0",
                        isOpen && "rotate-180 text-[#faf9f5]"
                      )}
                    />
                  </button>
                  <div className="accordion-content" data-open={isOpen}>
                    <div className="accordion-inner">
                      <div className="pb-4 grid grid-cols-2 sm:grid-cols-3 gap-y-2 gap-x-4">
                        {section.links.map((link) => (
                          <Link
                            key={link.href}
                            href={link.href}
                            className="type-caption text-[#b0aea5] hover:text-[#faf9f5] transition-colors"
                          >
                            {link.label}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </footer>
  );
}
