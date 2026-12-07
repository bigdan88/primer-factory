import { definePrimer } from "@primer/kit";
import "./extra.css";
import first from "./lessons/01-first-lesson";

/** Brand mark: a simple, bold, single-colour glyph (uses currentColor + var(--accent)). */
const Logo = (
  <svg viewBox="0 0 64 40" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 30 L32 8 L50 30 Z" fill="currentColor" />
    <circle cx="32" cy="24" r="5" fill="var(--accent)" stroke="none" />
  </svg>
);

export const primer = definePrimer({
  id: "__SLUG__",
  title: "__TITLE__",
  tagline: ["Explore", "Understand", "Build"],
  track: "Basics",
  logo: Logo,
  lessons: [first],
  glossary: [{ term: "Primer", def: "A short, hands-on introduction you learn by doing." }],
});
