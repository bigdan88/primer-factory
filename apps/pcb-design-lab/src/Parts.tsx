import { isAmp, isTransistor, isSpecialDiode, type Part } from "../../circuit-lab/src/model";
export function PackageArt({ p }: { p: Part }) {
  const k = p.k;
  const lead = <path d="M-5 0H5" stroke="#b0c9d5" strokeWidth=".62" />;
  const colors = [
    "#161e29",
    "#733d28",
    "#b83520",
    "#fb7b2a",
    "#f9d95a",
    "#318d60",
    "#336fbb",
    "#a25aae",
    "#777",
    "#fff",
  ];
  if (isAmp(k))
    return (
      <>
        <rect x="-4.4" y="-3.65" width="8.8" height="7.3" rx=".6" fill="url(#black)" />
        <circle cx="-2.8" cy="-1.9" r=".4" fill="#eee" />
        <text y=".55" fill="white" fontSize="1.6" textAnchor="middle">
          {k === "opamp" ? "AMP" : "CMP"}
        </text>
      </>
    );
  if (k === "r" || k === "diode" || isSpecialDiode(k)) {
    const exp = Math.floor(Math.log10(p.v)) - 1,
      digits = Math.round(p.v / 10 ** exp);
    return (
      <>
        {lead}
        <rect
          x="-3.6"
          y="-1.5"
          width="7.2"
          height="3"
          rx=".72"
          fill={k === "r" ? "url(#resin)" : "url(#black)"}
        />
        {k !== "r" ? (
          <path d="M2.15 -1.5V1.5" stroke="#e4d9b7" strokeWidth=".8" />
        ) : (
          [Math.floor(digits / 10), digits % 10, exp, 10].map((x, i) => (
            <path
              key={i}
              d={`M${[-2.42, -1.24, 0, 2.25][i]} -1.49v2.98`}
              stroke={colors[x] ?? "#f6b85c"}
              strokeWidth=".59"
            />
          ))
        )}
        <path d="M-3.1 -1h6.2" stroke="#ffffff80" strokeWidth=".23" />
      </>
    );
  }
  if (k === "c")
    return (
      <>
        {lead}
        <circle r="3.7" fill="#0e1d2c" stroke="#728898" strokeWidth=".12" />
        <path d="M2.2 -2.7A3.5 3.5 0 0 1 2.2 2.7" fill="none" stroke="#eef2db" strokeWidth=".58" />
        <circle r="2.88" fill="url(#steel)" stroke="#f0fafb" strokeWidth=".15" />
        <path d="M-1.55 -1.55l3.1 3.1M-1.55 1.55l3.1-3.1" stroke="#72849a" strokeWidth=".2" />
      </>
    );
  if (k === "l")
    return (
      <>
        {lead}
        <circle r="2.5" fill="none" stroke="#251e1d" strokeWidth="2.48" />
        {Array.from({ length: 19 }, (_, i) => (
          <g key={i} transform={`rotate(${(i * 360) / 19})`}>
            <path d="M0 -1.45L.25 -3.7" stroke="#ff893d" strokeWidth=".57" strokeLinecap="round" />
            <path d="M.1 -2.06L.17 -3.1" stroke="#ffdc89" strokeWidth=".36" />
          </g>
        ))}
      </>
    );
  if (k === "led" || k === "lamp")
    return (
      <>
        {lead}
        <circle r="3.19" fill={k === "led" ? "#fa603f" : "#ffcf59"} stroke="#ffeabe" strokeWidth=".18" />
        <circle r="2.18" fill="#fce3bf" opacity=".39" />
        <path d="M-2 0q.2-1.7 1.7-2" stroke="white" strokeWidth=".45" fill="none" strokeLinecap="round" />
      </>
    );
  if (k === "bridge")
    return (
      <>
        <rect x="-5.5" y="-4.2" rx="1" width="11" height="8.4" fill="url(#black)" />
        <circle r="1.52" fill="url(#steel)" />
        <circle r=".96" fill="#14202c" />
        <text x="2.5" y="-1.3" fill="white" fontSize="1.8">
          +
        </text>
        <text x="2.5" y="2" fill="white" fontSize="1.8">
          −
        </text>
      </>
    );
  if (["ac", "dc", "current", "pulse"].includes(k))
    return (
      <>
        <rect
          x="-6.3"
          y="-3.25"
          width="12.6"
          height="6.5"
          rx=".74"
          fill="url(#plastic)"
          stroke="#72baca"
          strokeWidth=".15"
        />
        {[-1, 1].map((sign) => (
          <g key={sign} transform={`translate(${2.34 * sign} 0)`}>
            <circle r="1.72" fill="#254763" />
            <circle r="1.44" fill="url(#steel)" />
            <path d="M-.9 .9L.9 -.9" stroke="#35405a" strokeWidth=".31" />
          </g>
        ))}
        <path d="M0 -2.7V2.7" stroke="#275675" strokeWidth=".15" />
      </>
    );
  return (
    <>
      {lead}
      <rect
        x="-4.9"
        y="-2.9"
        width="9.8"
        height="5.8"
        rx=".48"
        fill="url(#black)"
        stroke="#657987"
        strokeWidth=".14"
      />
      <path d="M-4.8 -2.3h9.6" stroke="url(#steel)" strokeWidth="1" />
      <text
        fontSize="1.36"
        textAnchor="middle"
        fill="#f7efe2"
        y=".04"
        transform={k === "triac" || isTransistor(k) ? "translate(0 2)" : ""}
      >
        {k === "pwm" ? "PWM" : k === "sw" ? "SW" : k === "triac" ? "TRIAC" : k.toUpperCase()}
      </text>
    </>
  );
}
export function Defs({ spacing = 2 }: { spacing?: number }) {
  return (
    <defs>
      {Object.entries({
        steel: ["#748798", "#e3f0f8", "#90aab5"],
        black: ["#455261", "#283540", "#101a25"],
        resin: ["#5092ac", "#b6edff", "#5c90ad"],
        plastic: ["#68c3e8", "#368db6", "#25608c"],
        gold: ["#f9d878", "#fff3bc", "#c88b3c"],
        solder: ["#145452", "#104448", "#113839"],
      }).map(([id, stops]) => (
        <linearGradient
          key={id}
          id={id}
          x1="0"
          y1="0"
          x2={id === "steel" || id === "solder" ? ".47" : ".02"}
          y2="1"
        >
          {stops.map((c, i) => (
            <stop key={i} offset={i / 2} stopColor={c} />
          ))}
        </linearGradient>
      ))}
      <pattern
        id="lattice"
        x={-spacing / 2}
        y={-spacing / 2}
        width={spacing}
        height={spacing}
        patternUnits="userSpaceOnUse"
      >
        <circle
          cx={spacing / 2}
          cy={spacing / 2}
          r={Math.min(0.09, spacing * 0.064)}
          fill="#cdffe6"
          opacity=".36"
        />
      </pattern>
      <pattern id="mesh" width="10" height="10" patternUnits="userSpaceOnUse">
        <path d="M0 10V0H10" stroke="#e4ffe6" opacity=".09" fill="none" strokeWidth=".08" />
      </pattern>
    </defs>
  );
}
