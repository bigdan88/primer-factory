import { type Kind, type Part } from "./model";
const ink = "#19283b",
  coral = "#ff7241",
  cream = "#fff1ce",
  mint = "#63c7b8",
  slate = "#516380";

function Package({ kind }: { kind: "bridge" | "triac" | "pwm" }) {
  // Leads start behind the moulding. Their shoulders follow its bottom edge.
  const xs = kind === "triac" ? [11, 23, 35] : [6, 17, 28, 39];
  return (
    <g transform="matrix(1 .14 0 1 18 6)">
      {xs.map((x) => (
        <g key={x}>
          <path d={`M${x} 18v16l-5 6v2`} strokeWidth="5" />
          <path d={`M${x} 18v16l-5 6v2`} stroke="#bdcbd4" strokeWidth="1.8" />
        </g>
      ))}
      {kind === "triac" && (
        <g>
          <path d="M8 15V-6h30v21Z" fill="#cbd5d8" />
          <circle cx="23" cy="-1" r="3" fill={cream} />
        </g>
      )}
      <path d="M0 10l8-6h46v17l-8 6H0Z" fill="#495f74" />
      <path d="M0 10l8-6h46l-8 6Z" fill="#7b8fa1" />
      <rect y="10" width="46" height="17" rx="1" fill="#293a50" />
      {kind === "bridge" ? (
        <path d="M3 18h6m-3-3v6m8-3q1-4 3 0t3 0m5 0q1-4 3 0t3 0m5 0h6" stroke={cream} />
      ) : kind === "triac" ? (
        <path d="M9 17h19M9 21h11" stroke={cream} />
      ) : (
        <path d="M6 21h5v-6h7v6h7v-6h7" stroke={mint} />
      )}
      {kind !== "bridge" && <circle cx="38" cy="19" r="3" fill={coral} stroke="none" />}
    </g>
  );
}

export function PartArt({ kind: k }: { kind: Kind }) {
  return (
    <svg
      viewBox="0 0 90 56"
      fill="none"
      stroke={ink}
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden
    >
      <ellipse cx="45" cy="46" rx="29" ry="4" opacity=".13" fill={ink} stroke="none" />
      {k === "bridge" || k === "triac" || k === "pwm" ? (
        <Package kind={k} />
      ) : k === "c" ? (
        <g>
          <path d="M37 34v10l-5 6M53 34v12l-4 6" strokeWidth="3" />
          <path d="M26 11v25c0 11 38 11 38 0V11Z" fill="#3f87b0" />
          <path d="M30 14v25l7 3V15" fill="#b2e1ea" strokeWidth="1" />
          <path d="M32 23h3m-3 7h3" strokeWidth="1.6" />
          <ellipse cx="45" cy="11" rx="19" ry="8" fill="#dce1d7" />
          <path d="M37 8l15 6m-14 0 14-6" strokeWidth="1.3" />
        </g>
      ) : k === "r" || k === "diode" || k === "l" ? (
        <g transform="translate(45 27) rotate(-18)">
          <path d="M-40 0h80" strokeWidth="4" />
          <path d="M-40-1h80" stroke="#b2bec6" strokeWidth="1.5" />
          {k === "l" ? (
            Array.from({ length: 7 }, (_, i) => <ellipse key={i} cx={i * 7 - 20} rx="6" ry="14" fill="#ef8753" />)
          ) : (
            <>
              <rect x="-25" y="-11" width="50" height="22" rx="9" fill={k === "r" ? "#ffd089" : "#36485b"} />
              {(k === "r" ? ["#a94c20", "#232842", coral, "#c19622"] : ["#eee3c9"]).map((c, i) => (
                <path key={i} d={`M${k === "r" ? -15 + 10 * i : 14} -9v18`} stroke={c} strokeWidth="5" />
              ))}
              <path d="M-20-5h35" stroke="white" opacity=".55" />
            </>
          )}
        </g>
      ) : k === "lamp" || k === "led" ? (
        <g>
          <path d="M38 27v21m14-21v19" strokeWidth="3" />
          {k === "lamp" ? (
            <>
              <path d="M35 30v12q10 8 20 0V30" fill="#9eb3be" />
              <path d="M35 37l20-3m-20 8 20-3" />
              <path d="M35 34C13-1 77-7 55 34Z" fill="#ffda72" />
              <path d="M42 33l-3-12 6 5 6-5-3 12" />
            </>
          ) : (
            <>
              <ellipse cx="45" cy="33" rx="18" ry="7" fill="#e45233" />
              <path d="M30 32V20a15 15 0 0 1 30 0v12q-15 10-30 0Z" fill={coral} />
            </>
          )}
          <path d="M37 14l-1 6" stroke={cream} strokeWidth="4" />
        </g>
      ) : k === "sw" ? (
        <g>
          <path d="M15 26l20-9 39 6v15l-21 9-38-6Z" fill={slate} />
          <path d="M15 26l38 6 21-9-39-6Z" fill={cream} />
          <path d="M53 32v15" />
          <path d="M40 24L29 9q3-8 10-4l10 18q-4 6-9 1Z" fill={coral} />
        </g>
      ) : (
        <g>
          <path d="M16 14L30 7l43 6v27l-14 7-43-6Z" fill={mint} />
          <path d="M16 14l43 6v27l-43-6Z" fill={cream} />
          <path d="M59 20l14-7" />
          <path
            d={k === "ac" ? "M22 29q6-12 12 0t12 0" : k === "dc" ? "M24 28h9m-4.5-4.5v9M39 31h8" : "M22 32h6v-9h9v9h9"}
            strokeWidth="2.6"
          />
          <circle cx="52" cy="39" r="3" fill={coral} />
        </g>
      )}
    </svg>
  );
}

export function SymbolBody({ p, lit }: { p: Part; lit: boolean }) {
  const k = p.k;
  return (
    <g stroke="var(--ink)" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {k !== "bridge" && <path d="M-60 0H-23M23 0H60" />}
      {k === "bridge" && (
        <>
          <path d="M-60-40h20M-60 40h20M40-40h20M40 40h20" />
          <rect x="-42" y="-54" width="84" height="108" rx="9" fill="var(--card)" />
          <path d="M-28 0L0-30 28 0 0 30Z" strokeWidth="2" />
          {[
            [-14, -15, -47],
            [14, -15, -133],
            [-14, 15, -133],
            [14, 15, -47],
          ].map(([x, y, r]) => (
            <path
              key={x + "-" + y}
              transform={`translate(${x} ${y}) rotate(${r})`}
              d="M-6-7V7L6 0Z M6-8v16"
              strokeWidth="2"
              fill="var(--accent)"
            />
          ))}
          <g fill="var(--ink)" stroke="none" fontSize="18" textAnchor="middle">
            <text x="-30" y="-35">
              ~
            </text>
            <text x="-30" y="46">
              ~
            </text>
            <text x="30" y="-35">
              +
            </text>
            <text x="30" y="46">
              −
            </text>
          </g>
        </>
      )}
      {["ac", "dc", "lamp", "pulse"].includes(k) && (
        <>
          <circle r="24" fill={lit ? "#ffcf62" : "var(--card)"} />
          <path
            transform={`rotate(${k === "dc" ? -90 : -p.rot * 90})`}
            d={
              k === "ac"
                ? "M-16 0Q-8-20 0 0T16 0"
                : k === "pulse"
                  ? "M-14 8h7V-8H7V8h8"
                  : k === "lamp"
                    ? "M-16-16L16 16M-16 16L16-16"
                    : "M-5-9H5M0-14v10M-5 10H5"
            }
          />
        </>
      )}
      {k === "r" && <path d="M-23 0l4-10 8 20 8-20 8 20 8-20 8 20 3-10" />}
      {k === "c" && <path d="M-23 0H-6M-6-21V21M6-21V21M6 0H23" strokeWidth="4" />}
      {k === "l" && <path d="M-24 0a6 10 0 0 1 12 0a6 10 0 0 1 12 0a6 10 0 0 1 12 0a6 10 0 0 1 12 0" />}
      {(k === "diode" || k === "led") && (
        <path d="M-23 0h10m26 0h10M-13-15v30L13 0Z M13-16v32" fill={lit ? coral : mint} />
      )}
      {k === "led" && <path d="M-6-19l10-10h-5m5 0v5m2 10 10-10h-5m5 0v5" strokeWidth="2" />}
      {k === "triac" && (
        <>
          <path d="M-24 0h10m28 0h10M-14-19v38M14-19v38M-14-18v18L14-9Z M14 0v18L-14 9Z" fill={coral} />
          <path d="M14 16l6 9v15" />
          <text x="32" y="32" stroke="none" fill="var(--ink)" fontSize="13">
            G
          </text>
        </>
      )}
      {(k === "sw" || k === "pwm") && (
        <>
          <path d={p.v && k === "sw" ? "M-24 0h48" : "M-24 0h6l32-18M18 0h6"} />
          <circle cx="-18" r="4" fill={coral} />
          <circle cx="18" r="4" fill={mint} />
          {k === "pwm" && <path d="M-14 18h7V8H6v10h8" strokeWidth="2" />}
        </>
      )}
    </g>
  );
}
