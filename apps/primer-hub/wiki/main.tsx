import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Artwork } from "../../../packages/kit/src/Artwork";
import "../../../packages/kit/src/styles.css";
import { groups, guides, demo } from "./guides";
import { DEMOS } from "../src/demos";
import { Playground, Reference, SDK, components } from "./sdk";
import "./wiki.css";

const index = [
  { slug: "home", title: "Tool wiki", summary: "Browse every lab and primer." },
  {
    slug: "sdk",
    title: "Circuit Lab SDK",
    summary: "Add a Simulate button to your app. Download the starter kit and AI instructions.",
    keywords: "API package PDF extraction snippet agent integration documentation",
  },
  {
    slug: "playground",
    title: "Snippet playground",
    summary: "Run the sample filter or try a missing connection.",
    keywords: "Simulate live RC PWM review AI PDF crop example",
  },
  {
    slug: "reference",
    title: "Component reference",
    summary: "Look up logical pins, units and part numbers.",
    keywords: components.map((c) => [c.kind, c.name, ...c.profiles.map((p) => p.id)].join(" ")).join(" "),
  },
  ...DEMOS.map((d) => ({ ...d, keywords: [d.blurb, ...d.items, ...guides[d.slug].flat()].join(" ") })),
];
const all = [{ title: "Developer tools", ids: ["sdk", "playground", "reference"] }, ...groups];
const find = (slug: string) => index.find((x) => x.slug === slug);
const title = (slug: string) => find(slug)?.title;
function art(slug: string) {
  return (
    <div className="drawing" data-demo={slug} aria-hidden>
      <Artwork slug={slug} fallback={null} />
    </div>
  );
}
function Home() {
  return (
    <>
      <div className="hero-w">
        <div>
          <div className="micro">Primers &nbsp; / &nbsp; Engineering guides</div>
          <h1>Tool wiki</h1>
          <p>
            Pick a question and try it in the lab. Each guide walks through an experiment and explains what to
            look for.
          </p>
          <a className="action" href="#circuit-lab">
            Start with Circuit Lab <b>→</b>
          </a>
        </div>
        {art("learn-power-supplies")}
      </div>
      <a className="feature" href="#sdk">
        <div className="sigil" aria-hidden>
          <svg viewBox="0 0 52 40" fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <path stroke="#92f5cf" d="M3 28H11V9H26V28H41V9H49" />
            <path stroke="#ffad73" d="M3 34H11Q14 14 26 14Q29 34 41 34Q44 14 49 14" />
          </svg>
        </div>
        <div>
          <span className="micro">Circuit Lab SDK &nbsp; / &nbsp; v1.0</span>
          <h3>From a schematic crop to a simulation</h3>
          <p>Run a sample and add the same Simulate button to your site.</p>
        </div>
        <b>→</b>
      </a>
      {groups.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          <div className="guide-list">
            {g.ids.map((id) => (
              <a className="guide-row" key={id} href={"#" + id}>
                {art(id)}
                <div>
                  <strong>{title(id)}</strong>
                  <span>{guides[id][0]}</span>
                </div>
                <b>↗</b>
              </a>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
function Article({ slug }: { slug: string }) {
  const d = demo(slug);
  const [topic, steps, why, check, related] = guides[slug];
  return (
    <>
      <div className="hero-w">
        <div>
          <div className="micro">{d.kind} guide</div>
          <h1>{d.title}</h1>
          <p>{d.summary}</p>
          <a className="action" href={"../" + d.slug + "/index.html"}>
            Open {d.kind.toLowerCase()} <b>↗</b>
          </a>
        </div>
        {art(slug)}
      </div>
      <section>
        <div className="micro">Try it yourself</div>
        <h2>{topic}</h2>
        <ol className="steps">
          {steps.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ol>
      </section>
      <div className="pair">
        <div className="box">
          <h3>What to look for</h3>
          <p>{why}</p>
        </div>
        <div className="box warm">
          <h3>Check your setup</h3>
          <p>{check}</p>
        </div>
      </div>
      <section>
        <h3>Inside {d.title}</h3>
        <p>{d.blurb}</p>
        <div className="topics">
          {d.items.map((i) => (
            <span key={i}>{i}</span>
          ))}
        </div>
        {d.credit && <small>{d.credit}</small>}
      </section>
      <section>
        <h3>Keep exploring</h3>
        <div className="links">
          {related.map((id) => (
            <a className="secondary" key={id} href={"#" + id}>
              {title(id)} →
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
function Wiki() {
  const route = () => location.hash.slice(1) || "home";
  const [slug, go] = useState(route),
    [query, search] = useState(""),
    [menu, toggle] = useState(false);
  const [dark, theme] = useState(() => {
    try {
      return localStorage.getItem("hub-theme") === "dark";
    } catch {
      return false;
    }
  });
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    const handle = () => {
      go(route());
      toggle(false);
      search("");
      window.scrollTo(0, 0);
    };
    const keys = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target instanceof HTMLInputElement) && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        field.current?.focus();
      }
      if (e.key === "Escape") {
        toggle(false);
        search("");
        field.current?.blur();
      }
    };
    window.addEventListener("hashchange", handle);
    window.addEventListener("keydown", keys);
    return () => {
      window.removeEventListener("hashchange", handle);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    document.title = (query ? "Search" : (title(slug) ?? "Guide unavailable")) + " · Primers wiki";
  }, [slug, query]);
  const words = query.trim().toLowerCase().split(/\s+/);
  const hits = index.filter((item) =>
    words.every((w) =>
      [item.title, item.summary, "keywords" in item ? item.keywords : ""].join(" ").toLowerCase().includes(w),
    ),
  );
  const reset = () => {
    search("");
    toggle(false);
    window.scrollTo(0, 0);
  };
  return (
    <>
      <header>
        <div className="bar-w">
          <button
            className="hamburger"
            onClick={() => toggle(!menu)}
            aria-expanded={menu}
            aria-label="Toggle navigation"
          >
            {menu ? "×" : "☰"}
          </button>
          <a className="wordmark" href="#home" onClick={reset}>
            <svg
              viewBox="0 0 44 43"
              width="37"
              aria-hidden
              stroke="#19283b"
              strokeWidth="2.2"
              strokeLinejoin="round"
            >
              {["#21a69c", "#fff1ce", "#ff7144"].map((f, i) => (
                <path
                  key={f}
                  transform={"translate(0 " + (15 - i * 7) + ")"}
                  fill={f}
                  d="M2 11 22 1 42 11v5L22 26 2 16zM2 11l20 10 20-10M22 21v5"
                />
              ))}
            </svg>
            Primers <span>wiki</span>
          </a>
          <label className="lookup">
            <svg width="18" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" fill="none">
              <circle cx="10" cy="10" r="7" />
              <path d="m15 15 7 7" />
            </svg>
            <input
              type="search"
              ref={field}
              placeholder="Search guides, parts, SDK…"
              aria-label="Search wiki"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                toggle(false);
                window.scrollTo(0, 0);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && hits.length) {
                  location.hash = hits[0].slug;
                  reset();
                  field.current?.blur();
                }
              }}
            />
            <kbd>/</kbd>
          </label>
          <a className="gallery" href="../index.html">
            Gallery ↗
          </a>
          <button
            className="mode-w"
            aria-label="Toggle color theme"
            onClick={() => {
              theme(!dark);
              try {
                localStorage.setItem("hub-theme", !dark ? "dark" : "light");
              } catch {}
            }}
          >
            {dark ? "☀" : "☾"}
          </button>
        </div>
      </header>
      <div className="layout-w">
        {menu && <button className="shade" aria-label="Close navigation" onClick={() => toggle(false)} />}
        <nav aria-label="Wiki" className={menu ? "expanded" : ""}>
          <a href="#home" className="home" onClick={reset}>
            ⌂ &nbsp; All guides
          </a>
          <a href="../index.html" className="mobile-gallery">
            Gallery ↗
          </a>
          {all.map((group) => (
            <div key={group.title}>
              <div className="micro">{group.title}</div>
              {group.ids.map((id) => (
                <a
                  key={id}
                  href={"#" + id}
                  onClick={reset}
                  aria-current={id === slug && !query ? "page" : undefined}
                >
                  {title(id)}
                  {id === "sdk" && <small>1.0</small>}
                </a>
              ))}
            </div>
          ))}
        </nav>
        <main key={query.trim() ? "search" : slug}>
          {query.trim() ? (
            <>
              <div className="micro" role="status">
                {hits.length} matching pages
              </div>
              <h1>Search results</h1>
              {hits.map((h) => (
                <a className="hit" key={h.slug} onClick={reset} href={"#" + h.slug}>
                  <strong>{h.title} →</strong>
                  <p>{h.summary}</p>
                </a>
              ))}
              {!hits.length && <p>Try a tool name, part number or term like “ripple”.</p>}
              <button onClick={reset} className="secondary">
                Clear search
              </button>
            </>
          ) : (
            <>
              {slug !== "home" && (
                <div className="crumb">
                  <a href="#home">Tool wiki</a> &nbsp; / &nbsp; {title(slug) ?? "Page missing"}
                </div>
              )}
              {slug === "home" ? (
                <Home />
              ) : slug === "sdk" ? (
                <SDK />
              ) : slug === "playground" ? (
                <Playground />
              ) : slug === "reference" ? (
                <Reference />
              ) : demo(slug) ? (
                <Article slug={slug} />
              ) : (
                <a href="#home">Page unavailable. Browse the wiki →</a>
              )}
            </>
          )}
          <footer>
            <a href="../index.html">← Primers gallery</a>
            <a href="#home" onClick={reset}>
              All guides ↑
            </a>
          </footer>
        </main>
      </div>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Wiki />);
