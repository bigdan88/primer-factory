import type { ReactNode } from "react";
import type { Setup } from "./board3d";
import type { Params } from "@primer/kit";

interface Props {
  setup: Setup;
  params: Params;
  highlight: string;
  select: (id: string) => void;
  cut: boolean;
  clamp: boolean;
  labels: boolean;
}
// Functional paths only. Omit the startup circuit and gate-drive detail.
const hitArea: Record<string, number[]> = {
  inlet: [15, 75, 55, 178],
  fuse: [71, 42, 65, 60],
  rectify: [137, 58, 57, 173],
  smooth: [198, 86, 49, 116],
  flyback: [325, 49, 80, 97],
  frequency: [241, 149, 60, 50],
  gan: [302, 126, 37, 79],
  diode: [419, 76, 68, 40],
  snubber: [416, 13, 75, 57],
  pi: [496, 39, 126, 165],
  scr: [623, 49, 71, 158],
  out: [716, 75, 47, 139],
  "y-cap": [310, 208, 110, 42],
  regulate: [292, 252, 160, 35],
};
export function ChargerDiagram({ setup: s, params: p, highlight, select, cut, clamp, labels }: Props) {
  function part(id: string, name: string, x: number, y: number, children: ReactNode, off = false) {
    const [left, top, width, height] = hitArea[id];
    return (
      <g
        className={["ps-symbol", id === highlight ? "chosen" : "", off ? "absent" : ""].join(" ")}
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
  return (
    <div className="ps-map">
      <svg
        viewBox="0 0 780 303"
        aria-label="Simplified flyback schematic"
        stroke="currentColor"
        strokeWidth="2.3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect className="ps-region" x={6} y={9} width={348} height={280} rx={24} />
        <rect className="ps-region" x={376} y={9} width={398} height={280} rx={24} />
        <path className="ps-gap" d="M365 9V289" strokeDasharray="4 6" />
        <text x="70" y="36">
          PRIMARY
        </text>
        <text x="713" y="36">
          ISOLATED
        </text>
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
        {part(
          "fuse",
          !s.fuse ? "No F1" : cut ? "F1 open" : "F1 · Fuse",
          96,
          62,
          <>
            <path d="M71 84H80M112 84H139" />
            <rect x="80" y="76" width="32" height="16" rx="3" />
            <path d={cut ? "M80 84h9m14 0h9" : "M80 84h32"} />
          </>,
          !s.fuse,
        )}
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
        <path d="M193 84H330M193 206H330M400 84H418M488 84H533M591 84H744M400 206H744" />
        {part("smooth", "C1", 208, 131, cap(228))}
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
        {part("gan", s.gan ? "Q1 · GaN" : "Q1 · Si", 276, 137, <path d="M330 150v9l-10 0v30h10v17M314 162v24" />)}
        {part("diode", "D5", 453, 112, <path d="M418 84h24l0-11 22 11-22 11V84M464 73v22M464 84H488" />)}
        {part(
          "snubber",
          s.snubber ? "R3 + C3" : "RC off",
          453,
          30,
          <path d="M418 84V45h9l3-6 6 12 6-12 6 12 3-6h12m0-10v20m7-20v20m0-10h18v39" />,
          !s.snubber,
        )}
        {part(
          "pi",
          s.pi ? "L1 · π filter" : "Single C",
          562,
          58,
          <>
            {cap(514)}
            {s.pi ? (
              <>
                <path d="M533 84h5a8 8 0 0 1 16 0a8 8 0 0 1 16 0a8 8 0 0 1 16 0h5" />
                {cap(610)}
                {labels && (
                  <text x="590" y="128">
                    C2
                  </text>
                )}
              </>
            ) : (
              <path d="M533 84H591" />
            )}
          </>,
        )}
        {part(
          "scr",
          s.scr ? (clamp ? "SCR on" : "SCR") : "SCR off",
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
          !s.scr,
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
        {part(
          "y-cap",
          s.cy ? "CY" : "CY off",
          365,
          217,
          <path d="M312 206v28h48m0-12v24m10-24v24m0-12h48v-28" />,
          !s.cy,
        )}
        {part(
          "regulate",
          s.loop ? "Optical feedback" : "Loop open",
          365,
          274,
          <>
            <path strokeDasharray="4 5" d="M709 84v185H438M291 269H272v-73" />
            <path d="M264 206l8-10 8 10" />
          </>,
          !s.loop,
        )}
        {dots([228, 418, 488, 514, ...(s.pi ? [610] : []), ...(s.scr ? [639, 676] : []), ...(s.loop ? [709] : [])], 84)}
        {dots([228, 514, ...(s.pi ? [610] : []), ...(s.scr ? [676] : []), ...(s.cy ? [312, 418] : [])], 206)}
      </svg>
    </div>
  );
}
