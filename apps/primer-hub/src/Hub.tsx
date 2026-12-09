import { useEffect, useState } from "react";
import { DEMOS } from "./demos";

export function Hub() {
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  return (
    <div className="hub">
      <header className="hub-head">
        <svg className="hub-logo" viewBox="0 0 40 40" aria-hidden>
          <rect x="4" y="4" width="14" height="14" rx="3" fill="var(--ink)" />
          <rect x="22" y="4" width="14" height="14" rx="3" fill="var(--accent)" />
          <rect x="4" y="22" width="14" height="14" rx="3" fill="var(--accent-2)" />
          <rect x="22" y="22" width="14" height="14" rx="3" fill="none" stroke="var(--ink)" strokeWidth="2.5" />
        </svg>
        <div>
          <h1>Primers</h1>
          <p>Interactive, illustrated demos. Each one runs in your browser: click, change and watch.</p>
        </div>
        <button className="hub-theme" onClick={() => setDark(!dark)} title="Light / dark">{dark ? "☀" : "☾"}</button>
      </header>

      <main className="hub-grid">
        {DEMOS.map((d) => (
          <a key={d.slug} className="hub-card" href={d.url}>
            <div className="hub-art"><div className="hub-mark">{d.logo}</div><span className={`hub-kind ${d.kind.toLowerCase()}`}>{d.kind}</span></div>
            <div className="hub-text">
              <h2>{d.title}</h2>
              <p>{d.blurb}</p>
              <ol className="hub-items">{d.items.map((it) => <li key={it}>{it}</li>)}</ol>
              {d.credit && <small className="hub-credit">{d.credit}</small>}
              <span className="hub-open">Open <i>→</i></span>
            </div>
          </a>
        ))}
      </main>

      <footer className="hub-foot">
        Presenting? Every primer works with a clicker: PgDn / PgUp step through the lessons. Press F11 for full screen.
      </footer>
    </div>
  );
}
