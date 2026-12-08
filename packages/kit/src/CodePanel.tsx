import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";
import type { Param, Params, SimResult } from "./types";

const KEYWORDS = /\b(void|int|const|float|long|unsigned|bool|byte|char|if|else|for|while|return|true|false|def|import|from|let|var|function|new)\b/;
const CONSTS = /\b(HIGH|LOW|INPUT|OUTPUT|INPUT_PULLUP|LED_BUILTIN|A[0-5]|[A-Z_]{3,})\b/;
const FUNC = /\b([a-zA-Z_]\w*)(?=\()/;
const NUM = /\b\d+(\.\d+)?\b/;
const COMMENT = /(\/\/.*$|#.*$)/;
const STR = /("[^"]*")/;

const C_RULES: [RegExp, string][] = [[COMMENT, "tk-com"], [STR, "tk-str"], [KEYWORDS, "tk-kw"], [FUNC, "tk-fn"], [CONSTS, "tk-const"], [NUM, "tk-num"]];
// shell: the command word, its sub-command, --flags, strings and # comments
const SH_RULES: [RegExp, string][] = [
  [/(^|\s)#.*$/, "tk-com"], [/("[^"]*")/, "tk-str"], [/^\s*(git|echo|cd|ls|cat|mkdir)/, "tk-kw"],
  [/(?<=^\s*git\s+)[a-z-]+/, "tk-fn"], [/(?<=\s)--?[\w-]+/, "tk-const"], [/(HEAD|main|origin)(~\d+)?/, "tk-num"],
];

/** Very small tokenizer: good enough for teaching snippets, not a parser. */
function highlight(src: string, lang: string = "c"): ReactNode[] {
  const rules = (lang === "sh" ? SH_RULES : C_RULES).map(([re, cls]) => [new RegExp(re.source, "g"), cls] as const);
  const out: ReactNode[] = [];
  let pos = 0;
  let k = 0;
  // scan the whole string so ^ and lookbehinds see the full line
  while (pos < src.length) {
    let best: { i: number; len: number; cls: string } | null = null;
    for (const [re, cls] of rules) {
      re.lastIndex = pos;
      const m = re.exec(src);
      if (m && m[0].length && (best === null || m.index < best.i)) best = { i: m.index, len: m[0].length, cls };
    }
    if (!best) { out.push(src.slice(pos)); break; }
    if (best.i > pos) out.push(src.slice(pos, best.i));
    out.push(<span key={k++} className={best.cls}>{src.slice(best.i, best.i + best.len)}</span>);
    pos = best.i + best.len;
  }
  return out;
}

function fmt(p: Param | undefined, v: number | string) {
  return p?.format ? p.format(v) : String(v);
}

export function renderCode(code: string, params: Params, defs: Param[] = []) {
  return code.replace(/\{\{(\w+)\}\}/g, (_, k) => fmt(defs.find((d) => d.key === k), params[k]));
}

interface Props {
  code: string;
  params: Params;
  defs?: Param[];
  cycle: (k: string) => void;
  running: boolean;
  onRun: () => void;
  sim: SimResult;
  lang?: string;
}

export function CodePanel({ code, params, defs = [], cycle, running, onRun, sim, lang }: Props) {
  const [big, setBig] = useState(false);
  const [copied, setCopied] = useState(false);
  const consoleRef = useRef<HTMLDivElement>(null);
  const codeRef = useRef<HTMLDivElement>(null);

  // keep the running line in view (scroll the code box only, never the page)
  useEffect(() => {
    const box = codeRef.current;
    const el = box?.querySelector<HTMLElement>(".code-line.active");
    if (!box || !el) return;
    const top = el.offsetTop; // .code is position: relative, so this is relative to the box
    if (top < box.scrollTop || top + el.offsetHeight > box.scrollTop + box.clientHeight) {
      box.scrollTo({ top: top - box.clientHeight / 3, behavior: "smooth" });
    }
  }, [sim.activeLine]);

  useEffect(() => {
    consoleRef.current?.scrollTo({ top: consoleRef.current.scrollHeight });
  }, [sim.console?.length]);

  const lines = code.split("\n");
  const body = (
    <div className="code" ref={codeRef}>
      {lines.map((ln, i) => {
        const parts: ReactNode[] = [];
        let last = 0;
        const re = /\{\{(\w+)\}\}/g;
        let m: RegExpExecArray | null;
        while ((m = re.exec(ln))) {
          parts.push(...highlight(ln.slice(last, m.index), lang).map((n, j) => <span key={`${i}-${last}-${j}`}>{n}</span>));
          const key = m[1];
          const def = defs.find((d) => d.key === key);
          parts.push(
            <button key={`${i}-t${m.index}-${params[key]}`} className="tk-param flash" title={def?.options ? `Click to change ${def.label}` : def?.label} onClick={() => cycle(key)} disabled={!def?.options}>
              {fmt(def, params[key])}
            </button>,
          );
          last = m.index + m[0].length;
        }
        parts.push(...highlight(ln.slice(last), lang).map((n, j) => <span key={`${i}-e${j}`}>{n}</span>));
        return (
          <div className={`code-line ${sim.activeLine === i ? "active" : ""}`} key={i}>
            <span className="ln">{i + 1}</span>
            <span className="src">{parts.length ? parts : " "}</span>
          </div>
        );
      })}
    </div>
  );

  const copy = async () => {
    try {
      await navigator.clipboard?.writeText(renderCode(code, params, defs));
    } catch {
      return; // clipboard blocked (e.g. inside an iframe without permission)
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const header = (
    <div className="panel-head">
      <h3>Try it yourself</h3>
      <div className="head-actions">
        <button className="icon-btn" title={big ? "Close" : "Expand"} onClick={() => setBig((b) => !b)}><Icon name={big ? "close" : "expand"} size={14} /></button>
        <button className="icon-btn" title="Copy code" onClick={copy}><Icon name={copied ? "check" : "copy"} size={14} /></button>
        <button className={`icon-btn run ${running ? "is-running" : ""}`} title={running ? "Stop" : "Run"} onClick={onRun}><Icon name={running ? "pause" : "play"} size={14} /></button>
      </div>
    </div>
  );

  const footer = (sim.status || sim.console) && (
    <div className="code-foot">
      {sim.status && <div className="status"><span className={`dot ${running ? "live" : ""}`} />{sim.status}</div>}
      {sim.console && (
        <div className="console" ref={consoleRef}>
          {sim.console.length ? sim.console.map((l, i) => <div key={i}>{l}</div>) : <div className="muted">Press ▶ to run…</div>}
        </div>
      )}
    </div>
  );

  return (
    <>
      <section className="panel code-panel">
        {header}
        {body}
        {footer}
      </section>
      {big && (
        <div className="modal" onClick={() => setBig(false)}>
          <section className="panel code-panel big" onClick={(e) => e.stopPropagation()}>
            {header}
            {body}
            {footer}
          </section>
        </div>
      )}
    </>
  );
}
