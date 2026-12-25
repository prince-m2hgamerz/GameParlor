import type { Metadata } from "next";
import { Inter, Source_Serif_4, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { AppProviders } from "@/components/providers/AppProviders";
import { NavBar } from "@/components/layout/NavBar";
import { Footer } from "@/components/layout/Footer";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const sourceSerif = Source_Serif_4({
  subsets: ["latin"],
  variable: "--font-source-serif-4",
  weight: ["400", "500", "600"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["400", "500", "600"],
  display: "swap",
});

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || "https://play.m2hwebsolution.in";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Parlor — Play 37 Classic, Troll & Board Games Online",
    template: "%s | Parlor",
  },
  description:
    "Play 37 classic, strategy, troll & ragebait, puzzle, arcade, platformer, sports, party, card, casual, and word games — including Level Bihar, Don't Trust UI, Chess, Ludo, Go, and Mancala — with real-time multiplayer and player-hosted tournaments.",
  openGraph: {
    title: "Parlor — Play 37 Games Online",
    description:
      "Board classics, troll challenges, Level Bihar with Auto Generator, live multiplayer rooms, and zero-admin player-hosted tournaments.",
    url: SITE_URL,
    siteName: "Parlor",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Parlor — Multi-Game Web Platform",
    description: "37 playable games, live multiplayer, and player-hosted tournaments.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${sourceSerif.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--fg-ink)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:h-10 focus:px-4 focus:inline-flex focus:items-center focus:rounded-[10px] focus:bg-[var(--fg-ink)] focus:text-[var(--bg-canvas)] focus:type-caption-strong"
        >
          Skip to main content
        </a>
        <AppProviders>
          <NavBar />
          <main id="main-content" className="flex-1 pb-20 md:pb-0">
            {children}
          </main>
          <Footer />
          <MobileBottomNav />
        </AppProviders>
      </body>
    </html>
  );
}
