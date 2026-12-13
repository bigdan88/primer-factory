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
  // A single projection for the instrument, breadboard, lead entries and LED.
  const pad = (x: number, y: number, z = 0) => [Math.round(183+x-.68*y),Math.round(85+x*.22+y*.46-z)];
  const [lx,ly] = pad(96,44);
  return <g>
    <path d="M28 113l109 26 60-37-115-24Z" fill={ink} stroke="none" opacity=".11"/>
    <path d="M38 44l44-22 112 25-44 22Z" fill="#c7ebde"/>
    <path d="M150 69l44-22v55l-44 22Z" fill="#73aea9"/>
    <g transform="matrix(1 .22 0 1 38 44)">
      <rect width="112" height="58" rx="5" fill={cream}/>
      <rect x="7" y="7" width="68" height="42" rx="4" fill="#17344b"/>
      <path d="M16 8v40m12 0V8m12 0v40m12 0V8m12 0v40M8 19h66M8 29h66M8 39h66" strokeWidth=".65" stroke="#557684"/>
      <path d="M10 33h7l1-13h11l1 13h13l1-13h11l1 13h15" strokeWidth="2" stroke="#80f2c1"/>
      <path d="M10 38q8-8 15 0t15 0t15 0t15 0" strokeWidth="1.5" stroke="#ffc478"/>
      <circle cx="93" cy="18" r="10" fill="#b0ccca"/><path d="M93 18l5-5"/>
      <circle cx="86" cy="41" r="5" fill={orange}/><circle cx="101" cy="41" r="5" fill={teal}/>
      <path d="M11 58v4h13v-4m63 0v4h13v-4" fill={ink}/>
    </g>
    {row(8).map(i=><path key={i} d={`M${83+i*8} ${29+i*1.76}l-22 11`} strokeWidth="2.6"/>)}
    {row(6).map(i=><path key={i} d={`M156 ${75+i*4}l32-16`} strokeWidth="1.55"/>)}
    <path d="M140 143l133 31 68-43-132-29Z" stroke="none" fill={ink} opacity=".12"/>
    <path d="M122 126l145 32v9l-145-32Z" fill="#d5cdb5"/><path d="M267 158l61-41v9l-61 41Z" fill="#b3b9af"/>
    <g transform="matrix(1 .22 -.68 .46 183 85)">
      <rect width="145" height="90" rx="4" fill="#fff9ea" strokeWidth="2.5"/>
      <path d="M8 7h129M8 83h129" stroke={orange} strokeWidth="2"/>
      <path d="M8 45h129" stroke="#d5ccb5" strokeWidth="7"/>
      {[14,21,28,35,55,62,69,76].map(y=><path key={y} d={`M10 ${y}h126`} strokeDasharray="1 6" strokeWidth="2.6"/>)}
      <path d="M38 62V34h42v28" stroke="#6c7272" strokeWidth="4"/>
      <rect x="44" y="24" width="32" height="17" rx="7" fill="#ffcf8c"/>
      <path d="M51 25v15m6-15v15m10-15v15" strokeWidth="3" stroke="#94492e"/>
    </g>
    <Cable d={`M124 104C114 155 165 167 ${pad(38,62)}`} color={orange}/>
    <Cable d={`M139 107C138 202 214 173 ${pad(117,69)}`} color="#45b1ad"/>
    <g transform={`translate(${lx} ${ly})`}>
      <path d="M-7 5v-27H7V-3" strokeWidth="3"/>
      <path d="M-12-16v-18a12 12 0 0 1 24 0v18Z" fill="#fa7144"/>
      <ellipse cy="-16" rx="15" ry="5" fill="#ff9665"/>
      <path d="M-6-34v7" stroke="#fff2da" strokeWidth="4"/>
      <path d="M-23-43l-7-6M-8-54l-3-9M8-54l3-9M23-43l7-6"/>
    </g>
  </g>;
}

function MotorMark() {
  return (
    <g>
      <path d="M88 133l117 34 100-43-126-36Z" fill={ink} stroke="none" opacity=".12" />
      {row(3).map((i) => (
        <g key={i}>
          <Cable
            color={[orange, teal, "#f4bc58"][i]}
            d={`M201 ${64 + 18 * i} Q242 ${39 + 18 * i} 276 ${64 + 18 * i}l18 7`}
          />
          <path transform={`translate(292 ${71 + 18 * i}) rotate(18)`} d="M-5-5H6V-3h14v6H6v2H-5Z" fill="#efbc57" />
        </g>
      ))}
      <g transform="translate(148 96) rotate(-18) scale(.84 1)">
        <path d="M0-71h50a71 71 0 0 1 0 142H0Z" fill="#499c99" />
        {row(4).map((i) => (
          <path key={i} d={`M${9 + i * 10}-71a71 71 0 0 1 0 142`} fill="none" strokeWidth="3" />
        ))}
        <circle r="72" fill="#a5e0ce" />
        <circle r="63" fill="#37495c" />
        {row(6).map((i) => (
          <g key={i} transform={`rotate(${i * 60})`}>
            <rect x="-15" y="-61" width="30" height="23" rx="4" fill="#f69853" />
            {row(4).map((k) => (
              <path key={k} d={`M-14 ${-57 + k * 5}h28`} strokeWidth="1.5" />
            ))}
            <circle cy="-67" r="2.5" fill={cream} />
          </g>
        ))}
        <circle r="36" fill={orange} />
        <path d="M0-36a36 36 0 0 1 0 72Z" fill="#60b9d9" />
        <circle r="19" fill={cream} />
        <path d="M0-12h-46v24H0a12 12 0 0 0 0-24Z" fill="#98abb5" />
        <path d="M-45-7h46" stroke={cream} />
        <circle cx="-46" r="12" fill="#c9d5ce" />
      </g>
    </g>
  );
}
function BatteryMark() {
  return (
    <g>
      <path d="M67 136l150 36 85-38-140-35Z" fill={ink} stroke="none" opacity=".15" />
      {row(2).map((j) =>
        row(3).map((i) => (
          <g key={i + "-" + j} transform={`translate(${144 + 55 * i - 40 * j} ${26 + 10 * i + 25 * j})`}>
            <path d="M-26 0v82a26 11 0 0 0 52 0V0Z" fill="#adb7ae" />
            <path d="M-26 4v70a26 11 0 0 0 52 0V4Z" fill={i === 1 ? "#42bbb1" : "#20918a"} />
            <path d="M-18 16v58" stroke="#a4e3be" strokeWidth="4" />
            {j === 1 && (
              <g transform="translate(-2 48) rotate(9)">
                <rect x="-8" y="-11" width="25" height="26" rx="4" fill={cream} />
                <path d="M8-9L-2 4h7l-2 8L13-2H6Z" fill={orange} strokeWidth="1" />
              </g>
            )}
            <ellipse rx="26" ry="11" fill="#bccbc4" />
            <ellipse rx="18" ry="7" fill={ink} />
            <ellipse cy="-3" rx="11" ry="5" fill={cream} />
          </g>
        )),
      )}
      {row(3).map((i) => (
        <g key={i} transform={`translate(${144 + 55 * i} ${23 + 10 * i})`}>
          <path d="M-7-3l-40 25q-4 4 13 6L6 3Q12-1-7-3Z" fill="#f9bd6f" strokeWidth="1.5" />
          <circle r="2" fill={ink} />
          <circle cx="-40" cy="25" r="2" fill={ink} />
        </g>
      ))}
    </g>
  );
}
function ConverterMark() {
  return (
    <g>
      <path d="M55 111l151 55 107-51-152-47Z" fill={ink} opacity=".16" stroke="none" />
      <path d="M52 94l97-44 161 36v10L205 151 52 105Z" fill="#265163" />
      <path d="M52 94l97-44 161 36-105 55Z" fill="#17867d" />
      <path d="M74 94l71 22 24-12 45 13 61-29m-121 34 16-8 40 11 64-32" stroke="#8ccdad" strokeWidth="1.4" />
      {row(6).map((i) => (
        <path
          key={i}
          transform={`translate(${111 + 10 * i} ${52 + 2.5 * i})`}
          d="M0 27V-26l25-11 6 2v55L6 33 0 31Z M6 33v-57l25-11M6-24l-6-2"
          fill="#627585"
          strokeWidth="1.5"
        />
      ))}
      {[0, 1].map((i) => (
        <g key={i} transform={`translate(${185 + i * 40} ${50 + i * 9})`}>
          <path d="M-17 0v32a17 7 0 0 0 34 0V0Z" fill="#314867" />
          <path d="M-10 6v29" stroke="#8bafb9" strokeWidth="4" />
          <ellipse rx="17" ry="8" fill="#ccdbd9" />
          <path d="M-7-3l14 6m-14 0 14-6" strokeWidth="1.5" />
        </g>
      ))}
      <g transform="translate(159 86)">
        <ellipse cy="8" rx="37" ry="19" stroke={ink} strokeWidth="25" />
        <ellipse rx="37" ry="19" stroke="#dc6b34" strokeWidth="23" />
        {row(20).map((i) => {
          const a = (i * Math.PI) / 10;
          return (
            <path
              key={i}
              d={`M${24 * Math.cos(a)} ${8 * Math.sin(a)}L${49 * Math.cos(a)} ${31 * Math.sin(a)}v${i < 11 ? 8 : 0}`}
              stroke={i % 2 ? ink : "#ffb067"}
              strokeWidth="3"
            />
          );
        })}
      </g>
      {row(2).map((i) => (
        <g key={i} transform={`translate(${245 + i * 18} ${84 - i * 8})`}>
          <path d="M0 0l18-8 20 5v23l-18 9-20-6Z" fill="#4a9ec1" />
          <path d="M0 0l20 5 18-8-20-5Z" fill="#9bd3d9" />
          <path d="M20 5v24M24 10l10-5v11l-10 5Z" fill={ink} />
          <ellipse cx="18" cy="-2" rx="5" ry="2" fill={cream} />
        </g>
      ))}
    </g>
  );
}

function DishwasherMark() {
  return (
    <g transform="translate(5 0)">
      <path fill={ink} opacity=".12" stroke="none" d="M38 140l106-35 177 36-113 36Z" />
      <path fill="#6391a5" d="M118 29l69-17 107 16v106l-65 21-111-20Z" />
      <path fill="#fffefa" d="M118 29l69-17 107 16-65 19Z" />
      <path fill="#d6e8e9" d="M118 29l111 18v108l-111-20Z" />
      <g transform="matrix(1 .17 0 1 118 29)">
        <path fill={ink} d="M6 16h99v85H6Z" />
        <rect x="6" y="4" width="54" height="7" rx="3" fill="#68909c" />
        <rect x="76" y="4" width="16" height="7" rx="2" fill={teal} />
        <circle cx="100" cy="7" r="4" fill={orange} />
        {row(4).map((i) => (
          <g transform={`translate(${10 + i * 22} 24)`} key={i}>
            <circle cx="16" cy="10" r="6" stroke={cream} strokeWidth="3" />
            <path d="M0 1h16l1 17H0Z" fill={[teal, cream, orange, cream][i]} />
            <ellipse cx="8" cy="1" rx="8" ry="3" fill="white" />
          </g>
        ))}
        <path fill="#88a7ba" d="M2 44h107v5H2Z" />
        {row(7).map((i) => (
          <g key={i} transform={`translate(${14 + i * 12} 72) rotate(18)`}>
            <ellipse rx="11" ry="19" fill={i === 4 ? orange : cream} />
            <ellipse rx="6" ry="15" opacity=".5" />
          </g>
        ))}
        <path d="M7 79h98M7 88h98M7 92h98" stroke="#a2d4dc" strokeWidth="3" />
        {row(9).map((i) => (
          <path key={i} d={`M${9 + i * 11} 79v13`} stroke="#a2d4dc" />
        ))}
      </g>
      <path fill="#7494a7" d="M45 150l73-22 111 19v7l-76 21-108-20Z" />
      <path fill="#f8f7ec" d="M45 150l73-22 111 19-76 22Z" />
      <path fill="#b4ced4" d="M69 149l53-15 82 14-53 15Z" />
      <path fill={teal} d="M122 146l17-5 27 5-18 5Z" />
      <path stroke="#437d97" d="M91 56l-14-18m5 33-24-7m20 27-18 6" />
    </g>
  );
}

function PcbDesignMark() {
  return (
    <g>
      <path d="M38 112 154 39 328 92 211 165Z" fill={ink} stroke="none" opacity=".15" />
      <path d="M37 94 151 25 323 74V85L211 155 37 105Z" fill="#286973" />
      <path d="M37 94 151 25 323 74 211 144Z" fill="#238b80" />
      <g transform="matrix(1 .29 -1 .61 151 25)">
        <rect x="8" y="8" width="155" height="97" rx="7" stroke="#b4ebc7" strokeWidth="1.2" />
        <path
          d="M34 31H64L76 43H105M77 52H104L118 38H148M78 66H123L138 81H153M20 78H45L67 56H78"
          stroke="#ffb077"
          strokeWidth="5"
        />
        <path d="M21 93H77L102 68H131M78 40H52L37 55H22M121 16V29L103 47H77" stroke="#89d6ff" strokeWidth="4" />
        <path d="M88 93H127L145 75" stroke="#ffeda7" strokeWidth="2.5" strokeDasharray="5 5" />
        {[
          [16, 16],
          [155, 16],
          [16, 97],
          [155, 97],
          [140, 38],
          [121, 16],
          [88, 93],
          [146, 80],
          [34, 31],
          [37, 55],
          [20, 78],
        ].map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r="5.6" fill="#ffdd8f" />
            <circle cx={x} cy={y} r="1.65" fill={ink} />
          </g>
        ))}
        {row(5).map((i) => (
          <path key={i} d={`M${59 + i * 8} 29v52`} stroke="#dfe7d9" strokeWidth="4" />
        ))}
        <rect x="51" y="35" width="48" height="39" rx="3" fill="#1b3344" />
        <rect x="45" y="29" width="48" height="39" rx="3" fill="#3c5366" />
        <circle cx="52" cy="36" r="2.4" fill={cream} stroke="none" />
        <path d="M60 47h21M60 55h13" stroke="#b0c7d6" />
      </g>
      {[
        [120, 72],
        [215, 55],
      ].map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <path d="M-14 0V23A14 7 0 0 0 14 23V0" fill="#355675" />
          <path d="M6 4V27" stroke="#e7efe6" strokeWidth="4" />
          <ellipse rx="14" ry="7" fill="#ecf4f0" />
          <path d="M-7 -3 7 3M-6 3 6 -3" strokeWidth="1.3" />
        </g>
      ))}
      <path d="M258 108 268 151 277 139 291 158 301 151 286 133 301 130Z" fill={cream} strokeWidth="3.3" />
      <path d="M257 96 254 84M245 102 235 96M269 101 277 93" stroke={cream} strokeWidth="3" />
    </g>
  );
}

function EmcMark() {
  const peaks = [9, 20, 58, 19, 12, 26, 41, 14, 22, 11, 9, 19, 35, 49, 31, 15, 11, 9, 14, 8];
  return (
    <g>
      <ellipse cx="154" cy="150" rx="126" ry="10" fill={ink} stroke="none" opacity=".14" />
      <path fill={ink} d="M60 135h28v15H60zm137 0h28v15h-28z" />
      <rect x="38" y="29" width="208" height="114" rx="11" fill="#acb8d8" />
      <path d="M34 40 44 30q3-3 9-3h181q12 0 12 11v88q0 6-4 9l-10 9L45 53Z" fill="#cbd7ea" />
      <rect x="31" y="36" width="206" height="108" rx="10" fill={cream} />
      <rect x="44" y="48" width="138" height="83" rx="6" fill="#112d43" />
      <g stroke="#45637d" strokeWidth="1">
        {row(10).map((i) => <path key={i} d={`M${59 + 12 * i} 54v70`} />)}
        {row(6).map((i) => <path key={i} d={`M49 ${60 + 12 * i}h128`} />)}
      </g>
      <path d="M50 80h126" stroke="#ff977a" strokeDasharray="4 4" />
      {peaks.map((n, i) => (
        <path key={i} stroke={n > 40 ? "#ff8851" : "#68f4d2"} strokeWidth="3" d={`M${56 + 6 * i} 119v-${n}`} />
      ))}
      <g transform="translate(209 69)">
        <circle r="17" fill="#bac7d9" />
        <circle cx="-2" cy="-2" r="14" fill="#fcfffa" />
        <path d="M1-6l5-7" strokeWidth="3.5" />
      </g>
      {row(3).map((i) => <rect key={i} x={192 + 12 * i} y="94" width="9" height="8" rx="2" fill={i ? teal : orange} />)}
      <circle cx="209" cy="122" r="10" fill="#8299aa" />
      <path d="M209 122c12 40 61 40 71 15q4-10 7-24" stroke={ink} strokeWidth="7" />
      <g transform="translate(308 49) rotate(18)">
        <path fill="#324865" d="M-5 18H5v56H-5z" />
        <rect x="-9" y="35" width="18" height="33" rx="4" fill={teal} />
        <rect x="-9" y="32" width="18" height="9" rx="3" fill={orange} />
        <circle r="21" strokeWidth="8" />
        <circle r="21" stroke="#ff8255" strokeWidth="4" />
      </g>
      <path d="M273 38q-6 9-2 19m-7-25q-8 13-3 29m80-18q3 8-1 17" stroke={teal} strokeWidth="3" />
    </g>
  );
}

const illustrations: Record<string, ReactNode> = {
  "emi-emc-lab": <EmcMark />,
  "pcb-design-lab": <PcbDesignMark />,
  "dishwasher-lab": <DishwasherMark />,
  "motor-lab": <MotorMark />,
  "battery-lab": <BatteryMark />,
  "power-electronics-lab": <ConverterMark />,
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
