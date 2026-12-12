import type { ReactNode } from "react";

const ink = "#19283b",
  cream = "#fff6dd",
  orange = "#ff6739",
  teal = "#148e8e";
const row = (n: number) => Array.from({ length: n }, (_, i) => i);
const line = { stroke: ink, strokeWidth: 2, strokeLinejoin: "round", strokeLinecap: "round" } as const;

// A shared oblique drawing grid. The board graphics use the same projected axes.
function Block({
  x,
  y,
  w,
  h,
  depth = 6,
  top = cream,
  side = "#acb7b8",
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  depth?: number;
  top?: string;
  side?: string;
}) {
  return (
    <g transform={`translate(${x} ${y})`} strokeWidth="1.5">
      <path d={`M0 0v${h}l${depth} ${depth}h${w}v${-h}l${-depth} ${-depth}Z`} fill={side} />
      <rect width={w} height={h} fill={top} rx="1" />
      <path d={`M${w} ${h}l${depth} ${depth}`} />
    </g>
  );
}

function Instrument({ station = false }: { station?: boolean }) {
  return (
    <g transform="translate(81 36)">
      <path d="M-24 94l166 43 95-47L62 59Z" fill={ink} stroke="none" opacity=".13" />
      <g fill={ink}>
        <path d="M8 89v11l19 4V93M123 114v11l18 4v-11M191 84v7l9-5V75" />
      </g>
      <path
        d="M4 11L61-16Q65-18 72-16L209 11Q214 12 214 20V80Q214 85 210 87L152 117Z"
        fill={station ? "#65778d" : "#508389"}
      />
      <path d="M4 11L61-16Q65-18 72-16L209 11L151 41Z" fill={station ? "#b3bac5" : "#83c5be"} />
      {row(13).map((i) => (
        <path key={i} d={`M${49 + i * 7} ${11 + i * 1.4}l28-14`} strokeWidth="2.5" />
      ))}
      <g transform="matrix(1 -.48 0 1 154 40)">
        {row(9).map((i) => (
          <path key={i} d={`M10 ${12 + i * 5.7}h38`} strokeWidth="2.4" />
        ))}
        <path d="M54 0v72M5 0v76" strokeWidth="1.2" />
      </g>
      <g transform="matrix(1 .2 0 1 0 12)">
        <rect width="155" height="77" rx="6" fill="#b8b6a6" />
        <rect width="155" height="77" x="-3" y="2" rx="6" fill={cream} />
        <rect width="83" height="37" x="6" y="10" rx="3" fill="#243847" />
        {station ? (
          <g fill="none" strokeWidth="1.5">
            <path d="M10 29h73M45 15v25" stroke="#516b77" />
            <path d="M10 32h12V21h16v11h17V21h16v11h12" stroke="#5cfbbb" />
          </g>
        ) : (
          <g className="digits" fill="#81fad3" stroke="none" letterSpacing="-.4">
            <text x="12" y="27">
              12.00
            </text>
            <text x="12" y="41" fill="#ff986b">
              0.50
            </text>
            <text x="74" y="26" fontSize="9">
              V
            </text>
            <text x="74" y="41" fontSize="9" fill="#ff986b">
              A
            </text>
          </g>
        )}
        {[108, 135].map((x, i) => (
          <g key={x} transform={`translate(${x} 26)`}>
            <circle r="12" fill="#465564" />
            <circle cx="-3" cy="2" r="11" fill={i ? "#536376" : orange} />
            <path d="M-4 26v-4m-6 5h14M-4 2l-6-7" strokeWidth="1.6" />
            <path d="M-7 2l-4-5" stroke={cream} />
          </g>
        ))}
        <rect x="8" y="56" width="15" height="13" fill={orange} rx="2" />
        {row(5).map((i) => (
          <path key={i} d={`M${32 + i * 5} 57l-2 10`} strokeWidth="1.6" />
        ))}
        {[79, 104, 130].map((x, i) => (
          <g key={x}>
            <circle cx={x} cy="62" r="8" fill="#afb3a7" />
            <circle cx={x - 2} cy="63" r="6" fill={[orange, ink, teal][i]} />
            <circle cx={x - 3} cy="63" r="2" fill={ink} />
          </g>
        ))}
      </g>
      <Cable d="M101 97C92 153-41 128-38 102Q-37 83-4 87" color="#485461" />
      <Cable d="M77 92C62 136-22 115-32 78Q-36 55-5 57" color={orange} />
    </g>
  );
}

function Cable({ d, color }: { d: string; color: string }) {
  return (
    <g fill="none">
      <path d={d} strokeWidth="6" />
      <path d={d} strokeWidth="3" stroke={color} />
    </g>
  );
}

function History() {
  return (
    <g transform="translate(-2 0)">
      <path d="M53 112l129 41 141-65-133-38z" opacity=".08" stroke="none" fill={ink} />
      <g fill="none">
        <Cable d="M55 106L300 64" color="#7b83c1" />
        <Cable d="M104 98C160 88 87 50 160 38L208 30C253 23 208 78 269 69" color={orange} />
        <Cable d="M156 90C190 84 155 138 194 132L229 126C273 118 222 78 267 70" color="#3fb9ae" />
      </g>
      {(
        [
          [56, 105, cream],
          [106, 97, cream],
          [160, 39, orange],
          [205, 31, orange],
          [163, 87, cream],
          [200, 130, "#6ad4c3"],
          [235, 124, "#6ad4c3"],
          [272, 69, "#9294ef"],
        ] as const
      ).map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d="M-14-5v12a14 7 0 0 0 28 0V-5Z" fill={i === 7 ? "#6664c8" : c} />
          <ellipse cy="-5" rx="14" ry="8" fill={c} />
          <ellipse cy="-5" rx="5" ry="2.7" fill={ink} strokeWidth="1" />
        </g>
      ))}
      <g transform="translate(181 78) rotate(-10)">
        <rect x="-26" y="-24" width="52" height="21" rx="4" fill={ink} />
        <path d="M-7-5L-11 3L-16-5" fill={ink} />
        <text x="0" y="-9" textAnchor="middle" className="mini-label" stroke="none" fill={cream}>
          main
        </text>
      </g>
    </g>
  );
}

// The PCB, socket faces and component tops share two axes. Height is
// always vertical in screen space, including at the edges of the board.
function Board({ color = teal }: { color?: string }) {
  const xy = (x: number, y: number, z = 0) => [x * 0.97 + y * 0.94, y * 0.475 - x * 0.46 - z * 1.15];
  const plane = (x: number, y: number, z: number) => `matrix(.97 -.46 .94 .475 ${xy(x, y, z).join(" ")})`;
  const left = (x: number, y: number, z: number) => `matrix(.94 .475 0 1.15 ${xy(x, y, z).join(" ")})`;
  const edge = (x: number, y: number, z: number) => `matrix(.97 -.46 0 1.15 ${xy(x, y, z).join(" ")})`;

  function box(x: number, y: number, w: number, d: number, h: number, top: string, front: string, side: string) {
    return (
      <>
        <rect transform={left(x, y, h)} width={d} height={h} fill={front} />
        <rect transform={edge(x, y + d, h)} width={w} height={h} fill={side} />
        <rect transform={plane(x, y, h)} width={w} height={d} fill={top} />
      </>
    );
  }
  const header = (x: number, y: number, count: number) => (
    <g key={x + "-" + y}>
      {box(x, y, count * 6, 9, 12, "#425468", "#28384b", "#172537")}
      <g transform={plane(x, y, 12)} strokeWidth=".75">
        {row(count).map((i) => (
          <rect key={i} x={1.4 + i * 6} y="2.6" width="3.2" height="3.8" rx=".5" fill="#0f1b29" stroke="#d6b571" />
        ))}
      </g>
    </g>
  );
  const outline = "M0 0H163L172 9V91L163 100H0Z";
  return (
    <g transform="translate(49 104)" strokeWidth="1.7">
      <path transform={plane(0, 0, -11)} d={outline} fill={ink} stroke="none" opacity=".14" />
      <path transform={plane(0, 0, -5)} d={outline} fill="#185469" />
      <rect transform={left(0, 0, 0)} width="100" height="5" fill="#146076" />
      <rect transform={edge(0, 100, 0)} width="163" height="5" fill="#134457" />
      <path transform={plane(0, 0, 0)} d="M163 100l9-9" />
      <g transform={plane(0, 0, 0)}>
        <path d={outline} fill={color} strokeWidth="2.4" />
        <g stroke="#91e1db" strokeWidth="1" opacity=".8">
          {row(9).map((i) => (
            <path key={i} d={`M${54 + i * 7} 9v${8 + i * 1.5}l16 16v20`} />
          ))}
          {row(8).map((i) => (
            <path key={i} d={`M${62 + i * 8} 92v-9l11-11v-6`} />
          ))}
          <path d="M16 38h12l16 16h22m-54 14h8l12-12V19M136 40l14-13h17M111 47l19-19h18l14-14" />
        </g>
        {[
          [9, 7],
          [10, 93],
          [159, 17],
          [161, 81],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="4" fill={ink} stroke={cream} strokeWidth="2.3" />
        ))}
        <g stroke={cream} strokeWidth="1.3">
          <path d="M66 44h83v30H66zM29 20h22v23H29z" />
          {row(14).map((i) => (
            <path key={i} d={`M${73 + i * 5} 42v32`} stroke="#d3dacf" strokeWidth="2.7" />
          ))}
        </g>
        <text x="126" y="34" fill={cream} stroke="none" fontFamily="monospace" fontSize="13" fontWeight="bold">
          UNO
        </text>
      </g>
      {header(39, 3, 10)}
      {header(103, 3, 8)}
      {box(69, 48, 76, 20, 6, "#2b394d", "#475265", "#112234")}
      <circle transform={plane(75, 53, 6)} r="2" fill={cream} stroke="none" />
      {box(32, 23, 16, 16, 4, "#28364b", "#506477", ink)}
      {box(13, 2, 11, 10, 5, orange, cream, "#c2c8c3")}
      {row(3).map((i) => (
        <g key={i}>{box(58 + i * 10, 24, 6, 4, 2, i === 2 ? orange : "#ffd164", cream, ink)}</g>
      ))}
      {box(-12, 14, 31, 24, 19, "#f6f4e7", "#9aaab0", "#bbc8cb")}
      <g transform={left(-12, 14, 19)}>
        <path d="M4 5l2-2h12l2 2v11H4Z" fill="#2f4250" />
        <rect x="7" y="7" width="10" height="5" fill="#eaf0e7" strokeWidth="1" />
      </g>
      {[52, 34].map((x) => (
        <g key={x} transform={`translate(${xy(x, 70).join(" ")})`}>
          <path d="M-10-13V0a10 5 0 0 0 20 0v-13" fill="#344c64" />
          <ellipse cy="-13" rx="10" ry="5" fill="#d4dedc" />
          <path d="M-5-15l10 4m-10 0 10-4" strokeWidth="1" />
        </g>
      ))}
      {box(-6, 62, 28, 21, 17, "#394b60", "#35465b", "#192738")}
      <g transform={left(-6, 62, 17)}>
        <circle cx="10.5" cy="8.5" r="6.5" fill="#0e1826" stroke="#85949f" />
        <circle cx="10.5" cy="8.5" r="2.1" fill="#ecd5a1" stroke="none" />
      </g>
      {header(60, 88, 8)}
      {header(113, 88, 6)}
    </g>
  );
}

function Stack({ fixture = false, device = false }: { fixture?: boolean; device?: boolean }) {
  const colors = device
    ? ["#566677", teal, cream]
    : fixture
      ? ["#b2c1d0", "#efbb5c", teal]
      : ["#19868c", "#d8844f", "#479f90"];
  return (
    <g>
      <path d="M47 126l147 49 124-43-161-36Z" fill={ink} opacity=".14" stroke="none" />
      {colors.map((color, i) => (
        <g key={i} transform={`translate(58 ${120 - 36 * i})`}>
          <path d="M0 0l99-34 150 30v8l-96 40L0 8Z" fill={device && i === 2 ? "#cdbfa5" : "#486172"} />
          <path d="M153 36v8M0 0L98-34 249-4 153 36Z" fill={color} />
          <g transform="matrix(1 .22 -1 .38 98 -34)">
            {device && i === 2 ? (
              <>
                <rect x="18" y="12" width="75" height="64" rx="6" fill="#22364a" strokeWidth="3" />
                <text x="27" y="48" className="digits" stroke="none" fill="#6bffd3">
                  05.0 V
                </text>
                <path d="M27 61h20m4 0h10" stroke="#fb8967" strokeWidth="4" />
                {[0, 1, 2].map((j) => (
                  <circle key={j} cx={107 + 14 * j} cy="75" r="5" fill={j === 0 ? orange : teal} />
                ))}
              </>
            ) : fixture && i === 1 ? (
              row(6).map((j) =>
                row(4).map((k) => <circle key={j + "-" + k} cx={22 + j * 20} cy={15 + k * 20} r="4" fill={ink} />),
              )
            ) : (
              <>
                <g stroke={cream} opacity=".68" fill="none" strokeWidth="1.4">
                  {row(7).map((j) => (
                    <path key={j} d={`M${15 + j * 5} 9v${14 + j * 5}l31 12h30l28 22h14`} />
                  ))}
                  {row(7).map((j) => (
                    <path key={j} d={`M${70 + j * 6} 9v${13 + j * 6}l28 8`} />
                  ))}
                  {row(8).map((j) => (
                    <circle key={j} cx={17 + j * 6} cy="84" r="1.7" />
                  ))}
                </g>
                {(i === 2 || (device && i === 1)) && (
                  <>
                    {row(7).map((j) => (
                      <path key={j} d={`M${51 + j * 5} 23v53`} stroke="#f5d08b" strokeWidth="3" />
                    ))}
                    <Block x={47} y={25} w={35} h={37} depth={6} top="#2f4456" side={ink} />
                    <Block x={106} y={39} w={24} h={23} top={ink} />
                    <Block x={-8} y={22} w={26} h={34} depth={12} top="#ecf2ea" />
                    {row(4).map((j) => (
                      <Block key={j} x={77 + j * 13} y={76} w={7} h={6} depth={2} top={cream} />
                    ))}
                  </>
                )}
              </>
            )}
          </g>
          {device && i === 2 && (
            <g transform="translate(186 6)">
              <path d="M-17 0v-15h34V0c0 13-34 13-34 0Z" fill="#be4932" />
              <ellipse cy="-15" rx="17" ry="9" fill={orange} />
              <path d="M0-15l-10-6" stroke={cream} strokeWidth="3" />
            </g>
          )}
          {[
            [21, 1],
            [99, -27],
            [150, 29],
            [222, -4],
          ].map(([x, y]) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <ellipse rx="5" ry="2.5" fill={ink} stroke={cream} strokeWidth="1.3" />
              {i < 2 && <path d="M0 0v-29" strokeDasharray="4 4" strokeWidth="1.3" />}
              {fixture && (
                <>
                  <path d="M-5-19v18q5 5 10 0v-18" fill={i === 2 ? orange : cream} />
                  <ellipse cy="-19" rx="5" ry="3" fill={cream} />
                </>
              )}
            </g>
          ))}
          {fixture &&
            i === 1 &&
            row(10).map((j) => <path key={j} d={`M${38 + j * 11} ${4 + j * 2.3}v-27`} strokeWidth="4" />)}
        </g>
      ))}
    </g>
  );
}

function Station() {
  return (
    <>
      <g transform="translate(117 -6) scale(.78)">
        <Instrument station />
      </g>
      <g transform="translate(24 77) scale(.59)">
        <Board color="#44967d" />
      </g>
      <Cable color={orange} d="M238 100C294 131 249 164 177 134" />
      <g transform="translate(93 68)">
        <circle r="30" fill={ink} />
        <circle cy="-4" r="30" fill="#60d5ac" />
        <path d="M-14-4l10 10 19-21" fill="none" strokeWidth="6" />
      </g>
    </>
  );
}

function CircuitArt() {
  return (
    <g>
      <g transform="translate(9 24) scale(.83)">
        <Instrument station />
      </g>
      <path d="M151 147l87 22 88-41-88-22Z" fill={ink} stroke="none" opacity=".15" />
      <g transform="matrix(1 .22 -.8 .48 215 82)">
        <Block x={0} y={0} w={101} h={115} depth={10} top="#fff4d5" />
        {row(11).map((i) => (
          <path key={i} d={`M8 ${9 + i * 9}h35m12 0h38`} strokeDasharray="1 6" strokeWidth="2.6" />
        ))}
        <path d="M49 8V106" stroke="#b7ae95" strokeWidth="4" />
        <path d="M27 89V71h54v18" fill="none" />
        <rect x="37" y="64" width="33" height="14" rx="5" fill="#ffae60" />
        <path d="M43 65v12m7-12v12m12-12v12" stroke={ink} strokeWidth="3" />
      </g>
      <Cable d="M159 104Q267 12 250 114" color={orange} />
      <Cable d="M139 102Q103 72 192 132" color="#48b7ad" />
      <g transform="translate(272 116)">
        <path d="M-7 19V0H7V18" />
        <path d="M-13 3V-13a13 13 0 0 1 26 0V3Q0 12-13 3Z" fill={orange} />
        <path d="M-7-12v6" stroke={cream} strokeWidth="4" />
        <path d="M-21-22l-7-7M-7-33l-3-10M7-33l4-10M22-21l9-7" />
      </g>
    </g>
  );
}

const illustrations: Record<string, ReactNode> = {
  "learn-power-supplies": <Instrument />,
  "learn-git": <History />,
  "learn-arduino": <Board color="#128da0" />,
  "board-lab": <Stack />,
  "fixture-lab": <Stack fixture />,
  "test-station": <Station />,
  "device-lab": <Stack device />,
  "circuit-lab": <CircuitArt />,
};

export function Artwork({ slug, fallback }: { slug: string; fallback: ReactNode }) {
  return illustrations[slug] ? (
    <svg className="artwork" viewBox="0 0 360 180" {...line} fill="none">
      {illustrations[slug]}
    </svg>
  ) : (
    <div className="fallback">{fallback}</div>
  );
}
