import { useEffect, useRef, useState } from "react";
import { DEMOS, type Demo } from "./demos";
import { Scope } from "./Scope";
import { Artwork } from "../../../packages/kit/src/Artwork";

const icons = {
  tips: "M3 4h18v13H3z M12 17v3 M8 21h8 M9 8l5 2.5L9 13z",
  moon: "M21 14a9.3 9.3 0 0 1-11-11 9.3 9.3 0 1 0 11 11Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1",
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5",
  close: "M6 6l12 12M6 18L18 6",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M4 5h1m4 0h12M4 12h1m4 0h12M4 19h1m4 0h12",
  open: "M5 19L19 5M6 5h13v13",
  down: "M6 9l6 6 6-6",
  Primer: "M12 6C9 4 6 4 2 5v14q5-1.5 10 1 5-2.5 10-1V5q-6-1.5-10 1v14",
  Lab: "M8 3h8m-6 0v7l-6 9q-1 2 2 2h12q3 0 2-2l-6-9V3M7 15h10",
};
function Icon({ name, size = 20 }: { name: keyof typeof icons; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}

function Header() {
  const tips = useRef<HTMLDialogElement>(null);
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem("hub-theme");
    return saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  });
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const themeLabel = dark ? "Use light mode" : "Use dark mode";
  return (
    <header>
      <nav className="frame">
        <a className="brand" href="#root" aria-label="Primers home">
          <svg
            viewBox="0 0 44 44"
            width="42"
            height="42"
            aria-hidden="true"
            stroke="#19283b"
            strokeLinejoin="round"
            strokeWidth="2.3"
          >
            {(
              [
                ["#229f9a", 15],
                ["#ffedc9", 8],
                ["#ff6a3b", 1],
              ] as const
            ).map(([fill, y]) => (
              <path
                key={fill}
                fill={fill}
                transform={`translate(0 ${y})`}
                fillRule="nonzero"
                d="M2 11L22 1l20 10v5L22 26 2 16z M42 11L22 21 2 11M22 21v5"
              />
            ))}
          </svg>
          Primers
        </a>
        <button
          className="tips"
          aria-label="Presentation tips"
          title="Presentation tips"
          onClick={() => tips.current?.showModal()}
        >
          <Icon name="tips" />
          <span>Presentation tips</span>
        </button>
        <span className="divider" />
        <a
          className="icon-button"
          href="https://github.com/bigdan88/primer-factory"
          aria-label="Source on GitHub"
          title="Source on GitHub"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
            <path d="M12 .8a11.5 11.5 0 0 0-3.64 22.41c.58.11.79-.25.79-.56v-2.16c-3.21.7-3.89-1.36-3.89-1.36-.52-1.34-1.28-1.7-1.28-1.7-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.71 1.26 3.37.96.11-.75.41-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.06 0 0 .97-.31 3.17 1.19a11 11 0 0 1 5.78 0c2.2-1.5 3.16-1.19 3.16-1.19.64 1.6.24 2.77.12 3.06.74.81 1.18 1.84 1.18 3.1 0 4.43-2.7 5.4-5.27 5.69.42.36.79 1.06.79 2.14v3.18c0 .31.21.68.8.56A11.5 11.5 0 0 0 12 .8Z" />
          </svg>
        </a>
        <button
          className="icon-button"
          aria-label={themeLabel}
          title={themeLabel}
          onClick={() => {
            setDark(!dark);
            localStorage.setItem("hub-theme", dark ? "light" : "dark");
          }}
        >
          <Icon name={dark ? "sun" : "moon"} size={22} />
        </button>
      </nav>
      <dialog
        ref={tips}
        aria-labelledby="help-title"
        onClick={(e) => {
          if (e.target === tips.current) tips.current.close();
        }}
      >
        <div className="help">
          <button className="icon-button" aria-label="Close tips" onClick={() => tips.current?.close()}>
            <Icon name="close" />
          </button>
          <h2 id="help-title">Presentation tips</h2>
          <p>Open a primer and use a presentation clicker or your keyboard to move between lessons.</p>
          <div>
            Next lesson <kbd>PgDn</kbd>
          </div>
          <div>
            Previous lesson <kbd>PgUp</kbd>
          </div>
          <div>
            Full screen on Windows <kbd>F11</kbd>
          </div>
          <div>
            Full screen on Mac <kbd>⌃ ⌘ F</kbd>
          </div>
        </div>
      </dialog>
    </header>
  );
}

function Card({ demo: d }: { demo: Demo }) {
  return (
    <article data-demo={d.slug} className={d.slug}>
      <div className="card-art">
        <div className="drawing" aria-hidden="true">
          <Artwork slug={d.slug} fallback={d.logo} />
        </div>
        <span className="kind">
          <Icon name={d.kind} size={14} />
          {d.kind}
        </span>
      </div>
      <div className="card-content">
        <h2>
          <a href={import.meta.env.PROD ? `./${d.slug}/index.html` : d.url}>
            {d.title}
            <Icon name="open" size={21} />
          </a>
        </h2>
        <p>{d.summary ?? d.blurb}</p>
        <details>
          <summary>
            {d.items.length} {d.kind === "Primer" ? "lessons" : "features"} <Icon name="down" size={16} />
          </summary>
          <div className="contents">
            {d.summary && <p>{d.blurb}</p>}
            <ol>
              {d.items.map((it) => (
                <li key={it}>{it}</li>
              ))}
            </ol>
            {d.credit && <small>{d.credit}</small>}
          </div>
        </details>
      </div>
    </article>
  );
}

const filters = ["All demos", "Primers", "Labs"] as const;
type Filter = (typeof filters)[number];
function matches(d: Demo, filter: Filter) {
  return filter === "All demos" || d.kind + "s" === filter;
}

export function Hub() {
  const [filter, setFilter] = useState<Filter>("All demos");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focusSearch(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.metaKey &&
        e.target !== input.current &&
        !document.querySelector("dialog[open]")
      ) {
        e.preventDefault();
        input.current?.focus();
      }
    }
    window.addEventListener("keydown", focusSearch);
    return () => window.removeEventListener("keydown", focusSearch);
  }, []);
  const results = DEMOS.filter((d) => {
    const haystack = [d.title, d.kind, d.summary, d.blurb, ...d.items].join(" ").toLowerCase();
    return query
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((term) => haystack.includes(term));
  });
  const shown = results.filter((d) => matches(d, filter));
  return (
    <>
      <Header />
      <main className="frame">
        <section className="hero">
          <div className="intro">
            <div className="eyebrow">
              <i />
              Interactive demo library
            </div>
            <h1>
              Learn by doing<span>.</span>
            </h1>
            <p>Explore electronics, hardware, and code through illustrated primers and hands-on labs.</p>
            <div className="search">
              <Icon name="search" size={22} />
              <input
                type="search"
                ref={input}
                placeholder="Search demos..."
                aria-label="Search demos"
                aria-keyshortcuts="/"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query ? (
                <button
                  className="icon-button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery("");
                    input.current?.focus();
                  }}
                >
                  <Icon name="close" />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </div>
          </div>
          <div className="workbench">
            <Scope />
          </div>
        </section>
        <section aria-label="Demo library">
          <div className="catalog-bar">
            <div className="filters" role="group" aria-label="Filter by type">
              {filters.map((f) => (
                <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f}>
                  {f}
                  <span>{results.filter((d) => matches(d, f)).length}</span>
                </button>
              ))}
            </div>
            <div className="view" role="group" aria-label="Display">
              {(["grid", "list"] as const).map((v) => (
                <button
                  key={v}
                  title={v === "grid" ? "Grid view" : "List view"}
                  aria-label={v === "grid" ? "Grid view" : "List view"}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                >
                  <Icon name={v} size={18} />
                </button>
              ))}
            </div>
          </div>
          <span className="sr-only" role="status">
            {shown.length} demos shown
          </span>
          <div className={`catalog ${view}`}>
            {shown.map((d) => (
              <Card key={d.slug} demo={d} />
            ))}
            {!shown.length && (
              <div className="empty">
                <h2>No matching demos</h2>
                <button
                  onClick={() => {
                    setFilter("All demos");
                    setQuery("");
                    input.current?.focus();
                  }}
                >
                  Show all demos
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
      <footer className="frame">
        <i /> Primers <a href="#root">Back to top ↑</a>
      </footer>
    </>
  );
}
