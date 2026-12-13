import type { ReactNode } from "react";
import type { Probe } from "./probes";
import type { Setup } from "./assembly";
import type { Params } from "@primer/kit";

interface Props {
  setup: Setup;
  params: Params;
  highlight: string;
  select: (id: string) => void;
  cut: boolean;
  clamp: boolean;
  probe?: Probe;
  changed: string[];
  motion: boolean;
  labels: boolean;
}
// Functional paths only. Omit the startup circuit and gate-drive detail.
const hitArea: Record<string, number[]> = {
  cmc: [55, 55, 80, 174],
  inlet: [15, 75, 55, 178],
  fuse: [71, 42, 65, 60],
  rectify: [137, 58, 57, 173],
  smooth: [198, 86, 49, 116],
  flyback: [325, 49, 80, 97],
  frequency: [241, 149, 60, 50],
  gan: [302, 126, 37, 79],
  diode: [419, 76, 68, 40],
  snubber: [416, 13, 75, 57],
  reservoir: [491, 92, 43, 115],
  pi: [533, 39, 89, 165],
  scr: [623, 49, 71, 158],
  out: [716, 75, 47, 139],
  "y-cap": [310, 208, 110, 42],
  regulate: [292, 252, 160, 35],
};
export function ChargerDiagram({
  setup: s,
  params: p,
  highlight,
  select,
  cut,
  clamp,
  labels,
  probe,
  changed,
  motion,
}: Props) {
  function part(id: string, name: string, x: number, y: number, children: ReactNode) {
    const [left, top, width, height] = hitArea[id];
    return (
      <g
        className={[
          "ps-symbol",
          id === highlight ? "chosen" : "",
          motion && changed.includes(id) ? "ps-arrive" : "",
        ].join(" ")}
        aria-label={name}
        role="button"
        tabIndex={0}
        onClick={() => select(id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            select(id);
          }
        }}
      >
        <title>{name}</title>
        <rect x={left} y={top} width={width} height={height} fill="transparent" stroke="none" />
        {children}
        {labels && (
          <text x={x} y={y}>
            {name}
          </text>
        )}
      </g>
    );
  }
  const cap = (x: number) => <path d={`M${x} 84v55m-13 0h26m-26 9h26m-13 0v58`} />;
  const dots = (xs: number[], y: number) => (
    <g fill="currentColor" stroke="none">
      {xs.map((x) => (
        <circle key={x} cx={x} cy={y} r={3.6} />
      ))}
    </g>
  );
  const resistor = (x: number, top: number, bottom: number) => {
    const y = (bottom + top) / 2;
    return <path d={`M${x} ${top} V${y - 17}l-6 4 12 6-12 6 12 6-12 6 6 6 V${bottom}`} />;
  };
  const offset = s.cmc ? 78 : 0;
  const width = s.transformer ? (s.usb ? 780 : 675) : s.switching ? 406 : s.reservoir ? 348 : s.bridge ? 305 : 230;
  return (
    <div className="ps-map" data-early={!s.transformer}>
      <svg
        viewBox={`${-offset} 0 ${width + offset} 303`}
        aria-label="Simplified flyback schematic"
        stroke="currentColor"
        strokeWidth="2.3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect
          className="ps-region"
          x={6 - offset}
          y={9}
          width={s.transformer ? 348 + offset : width - 12}
          height={280}
          rx={24}
        />
        <text x={70 - offset} y="36">
          PRIMARY
        </text>
        {s.transformer && (
          <>
            <rect className="ps-region" x={376} y={9} width={width - 382} height={280} rx={24} />
            <path className="ps-gap" d="M365 9V289" strokeDasharray="4 6" />
            <text x={width - 66} y="36">
              ISOLATED
            </text>
          </>
        )}
        <g transform={`translate(${-offset} 0)`}>
          {part(
            "inlet",
            p.line + " AC",
            57,
            246,
            <>
              <path d="M46 124V84H71M46 166V206H139" />
              <circle cx="46" cy="145" r="21" />
              <path d="M32 145q7-18 14 0t14 0" />
            </>,
          )}
          {s.fuse ? (
            part(
              "fuse",
              cut ? "F1 open" : "F1 · Fuse",
              96,
              62,
              <>
                <path d="M71 84H80M112 84H139" />
                <rect x="80" y="76" width="32" height="16" rx="3" />
                <path d={cut ? "M80 84h9m14 0h9" : "M80 84h32"} />
              </>,
            )
          ) : (
            <path d="M71 84H139" />
          )}
        </g>
        {s.cmc &&
          part(
            "cmc",
            "L2",
            100,
            61,
            <>
              <path d="M61 84H73a8 8 0 0 1 16 0a8 8 0 0 1 16 0a8 8 0 0 1 16 0H139M61 206H73a8 8 0 0 0 16 0a8 8 0 0 0 16 0H139" />
              <path d="M73 98H121 M73 103H121 M73 187H121 M73 192H121" />
              <path d="M97 103V187" strokeDasharray="4 6" opacity=".5" />
              <circle cx="68" cy="75" r="2.7" fill="currentColor" />
              <circle cx="68" cy="215" r="2.7" fill="currentColor" />
            </>,
          )}
        {!s.bridge ? (
          <>
            <path d="M139 84H184M139 206H184" />
            {dots([184], 84)}
            {dots([184], 206)}
            <g className={motion && changed.includes("meter") ? "ps-arrive" : ""}>
              {resistor(184, 84, 206)}
              <text x={151} y={141}>
                RT
              </text>
              <text x={151} y={160}>
                {s.dummy}
              </text>
            </g>
          </>
        ) : (
          <>
            {s.half ? (
              <g
                className="ps-symbol chosen"
                role="button"
                aria-label="Half-wave diode"
                tabIndex={0}
                onClick={() => select("rectify")}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") select("rectify");
                }}
              >
                <path d="M139 84h16v-11l22 11-22 11V84M177 73v22M177 84H193M139 206H193" />
                <text x="166" y="119">
                  D1
                </text>
              </g>
            ) : (
              <>
                {part(
                  "rectify",
                  s.half ? "Half" : "Bridge",
                  166,
                  177,
                  <>
                    <rect className="ps-device" x="139" y="64" width="54" height="162" rx="10" />
                    <text x="166" y="89">
                      ∼ +
                    </text>
                    <text x="166" y="211">
                      ∼ −
                    </text>
                    <path d="M148 142l18-18 18 18-18 18Z" />
                  </>,
                )}
              </>
            )}
            {s.reservoir && (
              <>
                {part("smooth", "C1", 208, 131, cap(228))}
                {dots([228], 84)}
                {dots([228], 206)}
              </>
            )}
            {!s.switching ? (
              <>
                <path d={s.reservoir ? "M193 84H299M193 206H299" : "M193 84H250M193 206H250"} />
                <g className={motion && changed.includes("meter") ? "ps-arrive" : ""}>
                  {resistor(s.reservoir ? 299 : 250, 84, 206)}
                </g>
                <text x={s.reservoir ? 299 : 250} y={64}>
                  RT · {s.dummy}
                </text>
              </>
            ) : (
              <>
                <path d="M193 84H330M193 206H330" />
                {!s.transformer ? (
                  <>
                    <g className={motion && changed.includes("meter") ? "ps-arrive" : ""}>{resistor(330, 84, 150)}</g>
                    <text x="330" y="66">
                      RT · {s.dummy}
                    </text>
                  </>
                ) : (
                  <>
                    {part(
                      "flyback",
                      "T1 · " + s.turns + ":1",
                      365,
                      61,
                      <>
                        <path d="M330 84v8a8 8 0 0 1 0 16a8 8 0 0 1 0 16a8 8 0 0 1 0 16v10M400 84v8a8 8 0 0 0 0 16a8 8 0 0 0 0 16a8 8 0 0 0 0 16v66M357 88v56M373 88v56" />
                        <circle cx="345" cy="85" r="2.6" fill="currentColor" />
                        <circle cx="385" cy="146" r="2.6" fill="currentColor" />
                      </>,
                    )}
                  </>
                )}
                {part(
                  "frequency",
                  "PWM",
                  272,
                  179,
                  <>
                    <rect className="ps-device" x="245" y="153" width="54" height="43" rx="9" />
                    <path d="M299 174H314" />
                  </>,
                )}
                {part(
                  "gan",
                  s.gan ? "Q1 · GaN" : "Q1 · Si",
                  276,
                  137,
                  <path d="M330 150v9l-10 0v30h10v17M314 162v24" />,
                )}
              </>
            )}
          </>
        )}
        {s.transformer && (
          <>
            <path d="M400 84H418M488 84H533M400 206H533" />
            {part("diode", "D5", 453, 112, <path d="M418 84h24l0-11 22 11-22 11V84M464 73v22M464 84H488" />)}
            {s.snubber &&
              part(
                "snubber",
                "R3 + C3",
                453,
                30,
                <path d="M418 84V45h9l3-6 6 12 6-12 6 12 3-6h12m0-10v20m7-20v20m0-10h18v39" />,
              )}
            {part("reservoir", "C4", 496, 128, cap(514))}
            {s.usb ? (
              <>
                <path d="M591 84H744M533 206H744" />
                {s.pi ? (
                  part(
                    "pi",
                    "L1 · π filter",
                    562,
                    58,
                    <>
                      <path d="M533 84h5a8 8 0 0 1 16 0a8 8 0 0 1 16 0a8 8 0 0 1 16 0h5" />
                      {cap(610)}
                      {labels && (
                        <text x="590" y="128">
                          C2
                        </text>
                      )}
                    </>,
                  )
                ) : (
                  <path d="M533 84H591" />
                )}
                {s.scr &&
                  part(
                    "scr",
                    clamp ? "SCR on" : "SCR",
                    676,
                    64,
                    <>
                      <path d="M676 84v49h-11l11 22 11-22h-11M663 155h26M676 155v51M676 157l-13 17h-6" />
                      <rect x="621" y="161" width="36" height="26" rx="5" className="ps-device" />
                      <path d="M639 161V84" />
                      {labels && (
                        <text x="639" y="179" style={{ fontSize: 11 }}>
                          OVP
                        </text>
                      )}
                    </>,
                  )}
                {part(
                  "out",
                  "USB",
                  735,
                  149,
                  <>
                    <circle className="ps-device" cx="744" cy="84" r="5" />
                    <circle className="ps-device" cx="744" cy="206" r="5" />
                    <text x="733" y="113">
                      {cut ? "Off" : clamp ? "1 V" : "+5 V"}
                    </text>
                  </>,
                )}
              </>
            ) : (
              <>
                <path d="M533 84H600M533 206H600" />
                <g className={motion && changed.includes("meter") ? "ps-arrive" : ""}>{resistor(600, 84, 206)}</g>
                <text x={600} y={64}>
                  RT · {s.dummy}
                </text>
              </>
            )}
            {s.cy && part("y-cap", "CY", 365, 217, <path d="M312 206v28h48m0-12v24m10-24v24m0-12h48v-28" />)}
            {s.loop &&
              part(
                "regulate",
                "Optical feedback",
                365,
                274,
                <>
                  <path strokeDasharray="4 5" d="M709 84v185H438M291 269H272v-73" />
                  <path d="M264 206l8-10 8 10" />
                </>,
              )}
            {dots(
              [
                ...(s.snubber ? [418, 488] : []),
                514,
                ...(s.pi ? [610] : []),
                ...(s.scr ? [639, 676] : []),
                ...(s.loop ? [709] : []),
              ],
              84,
            )}
            {dots([514, ...(s.pi ? [610] : []), ...(s.scr ? [676] : []), ...(s.cy ? [312, 418] : [])], 206)}
          </>
        )}
        {probe?.spots.map(([pin, x, y], i) => (
          <g key={pin} className="ps-schematic-spot" transform={`translate(${x} ${y})`} pointerEvents="none">
            <circle r="10" strokeWidth="2.4" />
            <text y={5}>
              {probe.spots.length === 2 && ["Voltage", "Reference"].includes(probe.kind)
                ? i
                  ? "−"
                  : "+"
                : probe.kind === "Current"
                  ? "I"
                  : "•"}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
