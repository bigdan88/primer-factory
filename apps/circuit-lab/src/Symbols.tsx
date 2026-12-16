import { type Kind, type Part, isFet, isAmp, isBjt, isP, isTransistor, isSpecialDiode, isDiode, isJfet } from "./model";
import { connectorPins, spec, type Family } from "./connectors";
const ink = "#19283b",
  coral = "#ff7241",
  cream = "#fff1ce",
  mint = "#63c7b8",
  slate = "#516380";

function ChipArt({ k }: { k: Kind }) {
  const label = isAmp(k) ? (k === "opamp" ? "AMP" : "CMP") : k.toUpperCase();
  if (isAmp(k))
    return (
      <g transform="translate(45,28) rotate(-13)">
        {[-1, 1].map((s) =>
          [-19, -6, 7, 20].map((x) => (
            <path key={x} d={`M${x} ${s * 8}v${s * 12}l-3 3h6l3-3v${-s * 12}Z`} fill="#c4d8e5" />
          )),
        )}
        <rect x="-28" y="-11" width="57" height="28" fill="#263b51" rx="4" />
        <rect x="-28" y="-15" width="57" height="27" fill="#4d607a" rx="4" />
        <circle cx="-22" cy="6" r="2" fill={cream} stroke="none" />
        <text textAnchor="middle" y="3" fontSize="13" fill={cream} stroke="none">
          {label}
        </text>
      </g>
    );
  return (
    <g transform="translate(45 24) rotate(9)">
      {[-12, 0, 12].map((x) => (
        <g key={x}>
          <path d={`M${x} 6v15l-4 6`} strokeWidth={5} />
          <path d={`M${x} 6v15l-4 6`} stroke="#ccdbe4" strokeWidth="2" />
        </g>
      ))}
      {isFet(k) && !isJfet(k) && (
        <>
          <rect x="-15" y="-21" width="30" height="20" rx="2" fill="#cedde5" />
          <circle cy="-16" r="3" fill="#eef2d1" />
        </>
      )}
      <path d="M-22-10l6-4h36l6 5v18l-5 6h-43Z" fill="#607b92" />
      <rect x="-22" y="-10" width="43" height="25" rx="3" fill="#25394f" />
      <path d="M-17 9h32" stroke={isP(k) ? coral : mint} strokeWidth="3" />
      <text x="0" y="3" textAnchor="middle" stroke="none" fill={cream} fontSize="11">
        {label}
      </text>
    </g>
  );
}
function ActiveSymbol({ k, rot }: { k: Kind; rot: number }) {
  const isB = isBjt(k),
    p = isP(k),
    j = isJfet(k);
  const label = (x: number, y: number, t: string, outer = false) => (
    <text
      transform={`translate(${x} ${y}) rotate(${-rot * 90})`}
      textAnchor="middle"
      dominantBaseline="central"
      stroke="none"
      fill={outer ? "var(--ink)" : ink}
      fontSize="12"
      fontWeight="bold"
    >
      {t}
    </text>
  );
  return (
    <g stroke={ink} fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {isAmp(k) ? (
        <>
          <path d="M-60-20H-34M-60 20H-34M34 0H60M0-60V-20M0 20V60" stroke="var(--ink)" />
          <path d="M-34-42V42L38 0Z" fill={k === "opamp" ? "#bbe9d9" : "#ffdf9d"} strokeWidth="2.25" />
          <path d="M-28-20h11m-5.5-5v10M-28 20h11" strokeWidth="2.6" />
          {k === "comparator" && <path d="M-12 6h9V-6H7" strokeWidth="2" />}
          {label(-14, -48, "V+", true)}
          {label(-14, 48, "V−", true)}
        </>
      ) : (
        <>
          <path d="M-60 0H-30M60-40H20V-24M60 40H20V24" stroke="var(--ink)" />
          <circle r="33" fill={isB ? (p ? "#ffcfb2" : "#b7dfef") : p ? "#edd0ee" : "#b6edda"} strokeWidth="2" />
          {isB ? (
            <>
              <path d="M-33 0H-9M-9-19V19M-9-8L20-28M-9 8L20 28" />
              <path
                d="M-7-5L7 0L-7 5Z"
                fill={ink}
                transform={`translate(9 20) rotate(${p ? 214 : 34})`}
                strokeWidth="1.5"
              />
              {(k === "dnpn" || k === "dpnp") && <path d="M-18-12V12M-18-6l9-7M-18 6l9 7" strokeWidth="2" />}
            </>
          ) : (
            <>
              <path d={j ? "M-33 0H0" : "M-33 0H-10M-10-16V16"} />
              <path d="M0-18H20V-29M0 18H20V29" />
              <path d="M0-20V20" strokeDasharray={k === "nmos" || k === "pmos" ? "9 6" : undefined} strokeWidth="3.8" />
              {!j && <path d="M0 0H20V18" strokeWidth="2" />}
              <path
                d="M-6-4L6 0L-6 4Z"
                strokeWidth="1.5"
                fill={ink}
                transform={`translate(${j ? -9 : 10} 0) rotate(${j === p ? 180 : 0})`}
              />
            </>
          )}
          {label(-45, -13, isB ? "B" : "G", true)}
          {label(43, -25, isB ? "C" : "D", true)}
          {label(43, 25, isB ? "E" : "S", true)}
        </>
      )}
    </g>
  );
}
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

export function PartArt({ kind: k, family = "header" }: { kind: Kind; family?: Family }) {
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
      {k === "connector" ? (
        <g transform="translate(7 2)">
          {family === "terminal" ? (
            [0, 1, 2].map((i) => (
              <g key={i} transform={"translate(" + i * 23 + " 0)"}>
                <rect x="2" y="15" width="23" height="30" rx="3" fill="#29897b" />
                <path d="M3 16l6-7h22l-6 7" fill="#8dcbb2" />
                <rect x="8" y="28" width="11" height="11" rx="2" fill={ink} />
                <circle cx="14" cy="20" r="5" fill={cream} />
                <path d="M11 23l6-6" />
              </g>
            ))
          ) : (
            <>
              <rect
                x="3"
                y={family === "boxed" ? 10 : 20}
                width="69"
                height={family === "boxed" ? 29 : 17}
                rx="3"
                fill={family === "wire" ? cream : slate}
              />
              {[11, 24, 37, 50, 63].map((x) => (
                <g key={x}>
                  <path d={"M" + x + " 37v9"} strokeWidth="4" />
                  <path d={"M" + x + " 37v9"} strokeWidth="2" stroke="#d8ae56" />
                  {family === "socket" || family === "boxed" ? (
                    <>
                      <rect x={x - 3} y="23" width="6" height="6" fill="#101e2b" stroke={cream} strokeWidth="1" />
                      {family === "boxed" && (
                        <rect x={x - 3} y="14" width="6" height="6" fill="#101e2b" stroke={cream} strokeWidth="1" />
                      )}
                    </>
                  ) : (
                    <rect x={x - 2} y="5" width="4" height="21" rx="1" fill="#ffcd71" strokeWidth="1.4" />
                  )}
                </g>
              ))}
            </>
          )}
        </g>
      ) : isTransistor(k) || isAmp(k) ? (
        <ChipArt k={k} />
      ) : k === "bridge" || k === "triac" || k === "pwm" ? (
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
      ) : k === "r" || (isDiode(k) && k !== "led") || k === "l" ? (
        <g transform="translate(45 27) rotate(-18)">
          <path d="M-40 0h80" strokeWidth="4" />
          <path d="M-40-1h80" stroke="#b2bec6" strokeWidth="1.5" />
          {k === "l" ? (
            Array.from({ length: 7 }, (_, i) => <ellipse key={i} cx={i * 7 - 20} rx="6" ry="14" fill="#ef8753" />)
          ) : (
            <>
              <rect
                x="-25"
                y="-11"
                width="50"
                height="22"
                rx="9"
                fill={
                  k === "r"
                    ? "#ffd089"
                    : k === "signal" || k === "zener"
                      ? "#e47d40"
                      : k === "photo"
                        ? "#467b95"
                        : "#36485b"
                }
              />
              {(k === "r"
                ? ["#a94c20", "#232842", coral, "#c19622"]
                : k === "tvs"
                  ? ["#c0a2e4", "#c0a2e4"]
                  : k === "schottky"
                    ? [mint]
                    : ["#eee3c9"]
              ).map((c, i) => (
                <path key={i} d={`M${k === "r" ? -15 + 10 * i : 14 - i * 28} -9v18`} stroke={c} strokeWidth="5" />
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
            d={
              k === "current"
                ? "M23 28h22m-7-6 7 6-7 6"
                : k === "ac"
                  ? "M22 29q6-12 12 0t12 0"
                  : k === "dc"
                    ? "M24 28h9m-4.5-4.5v9M39 31h8"
                    : "M22 32h6v-9h9v9h9"
            }
            strokeWidth="2.6"
          />
          <circle cx="52" cy="39" r="3" fill={coral} />
        </g>
      )}
    </svg>
  );
}

export function SymbolBody({ p, lit, closed }: { p: Part; lit: boolean; closed?: boolean }) {
  const k = p.k;
  if (k === "connector") {
    const s = spec(p),
      h = s.columns * 10 + 3;
    return (
      <g stroke="var(--wire)" strokeWidth="2.2" fill="none">
        <rect x="-30" y={-h} width="60" height={h * 2} rx="5" fill="var(--sheet)" />
        {connectorPins(s).map(([x, y], i) => {
          const side = Math.sign(x);
          return (
            <g key={i}>
              <path d={"M" + x + " " + y + "H" + side * 21} />
              <rect
                x={side * 19 - 3}
                y={y - 3}
                width="6"
                height="6"
                fill={i ? "var(--sheet)" : "var(--signal)"}
                strokeWidth="1.6"
              />
              <text
                transform={"translate(" + (s.rows === 2 ? side * 8 : 2) + " " + y + ") rotate(" + -90 * p.rot + ")"}
                fill="var(--ink)"
                stroke="none"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={12}
                fontWeight="700"
              >
                {i + 1}
              </text>
            </g>
          );
        })}
      </g>
    );
  }
  if (isAmp(k) || isTransistor(k)) return <ActiveSymbol k={k} rot={p.rot} />;
  const tone =
    (
      {
        c: "#b5e1fc",
        r: "#ffdf9d",
        l: "#ffd2ac",
        sw: "#c9d5f5",
        pwm: "#c9d5f5",
        diode: "#a8e5d9",
        led: "#ffe6a3",
        triac: "#ffcca9",
        lamp: "#ffedb2",
        current: "#bfdafa",
        ac: "#b1e7df",
        dc: "#b1e7df",
        pulse: "#c2d5fc",
        bridge: "#fbdfb8",
      } as Partial<Record<Kind, string>>
    )[k] ?? (isSpecialDiode(k) ? "#c2e8db" : cream);
  return (
    <g stroke={ink} strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {k !== "bridge" && <path d="M-60 0H-23M23 0H60" stroke="var(--ink)" />}
      {!["ac", "dc", "lamp", "pulse", "current", "bridge"].includes(k) && (
        <g>
          <rect x="-30" y="-23" width="60" height="52" rx="12" stroke="none" fill={ink} opacity=".16" />
          <rect x="-30" y="-26" width="60" height="52" rx="12" fill={lit ? "#ffe584" : tone} strokeWidth="1.9" />
          <path d="M-25-15q0-6 6-6h35" stroke="white" opacity=".7" strokeWidth="2" />
          <path d="M-30 0H-23M23 0H30" />
        </g>
      )}
      {k === "bridge" && (
        <>
          <path d="M-60-40h20M-60 40h20M40-40h20M40 40h20" stroke="var(--ink)" />
          <rect x="-42" y="-54" width="84" height="108" rx="12" fill={tone} strokeWidth="2" />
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
              fill={coral}
            />
          ))}
          <g fill={ink} stroke="none" fontSize="18" textAnchor="middle">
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
      {["ac", "dc", "lamp", "pulse", "current"].includes(k) && (
        <>
          {lit && <circle r={34} fill="#ffb733" stroke="none" opacity=".33" />}
          <circle cy="3" r="26" fill={ink} stroke="none" opacity=".16" />
          <circle r="26" fill={lit ? "#ffcb52" : tone} strokeWidth={2} />
          <circle r="21" fill={lit ? "#fff8cd" : cream} strokeWidth="1.3" />
          <path
            transform={`rotate(${k === "current" ? 0 : k === "dc" ? -90 : -p.rot * 90})`}
            d={
              k === "ac"
                ? "M-16 0Q-8-20 0 0T16 0"
                : k === "current"
                  ? "M-16 0H15M5 -9 15 0 5 9"
                  : k === "pulse"
                    ? "M-14 8h7V-8H7V8h8"
                    : k === "lamp"
                      ? "M-16-16L16 16M-16 16L16-16"
                      : "M-5-9H5M0-14v10M-5 10H5"
            }
          />
        </>
      )}
      {k === "r" && <path d="M-23 0h2l3-11 7 22 7-22 8 22 7-22 7 22 3-11h2" />}
      {k === "c" && <path d="M-23 0H-6M-6-21V21M6-21V21M6 0H23" strokeWidth="4" />}
      {k === "l" && (
        <>
          <path d="M-24 0a6 13 0 0 1 12 0a6 13 0 0 1 12 0a6 13 0 0 1 12 0a6 13 0 0 1 12 0" strokeWidth={5} />
          <path
            d="M-24 0a6 13 0 0 1 12 0a6 13 0 0 1 12 0a6 13 0 0 1 12 0a6 13 0 0 1 12 0"
            stroke={coral}
            strokeWidth={2}
          />
          <path d="M-18 6H18M-18 11H18" strokeWidth={2} />
        </>
      )}
      {isDiode(k) && k !== "tvs" && <path d="M-23 0h10m26 0h10M-13-15v30L13 0Z M13-16v32" fill={lit ? coral : mint} />}
      {k === "tvs" && (
        <path d="M-24 0H-17M17 0H24M-17-13V13L0 0ZM17-13V13L0 0ZM-6-17H0V17H6" fill={coral} strokeWidth="2.3" />
      )}
      {k === "zener" && <path d="M13-16H6M13 16h7" />}
      {k === "schottky" && <path d="M13-16h-8v5M13 16h8v-5" strokeWidth="2.5" />}
      {k === "photo" && <path d="M-2-29l-10 10h5m-5 0v-5M10-29L0-19h5m-5 0v-5" strokeWidth="2" />}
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
          <path d={(closed ?? (p.v && k === "sw")) ? "M-24 0h48" : "M-24 0h6l32-18M18 0h6"} />
          <circle cx="-18" r="4" fill={coral} />
          <circle cx="18" r="4" fill={mint} />
          {k === "pwm" && <path d="M-14 18h7V8H6v10h8" strokeWidth="2" />}
        </>
      )}
    </g>
  );
}
