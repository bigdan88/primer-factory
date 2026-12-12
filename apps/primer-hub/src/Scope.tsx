import { useState, type PointerEvent } from "react";

const ticks = (count: number) => Array.from({ length: count }, (_, i) => i);
const waves = ["Sine", "Square", "Triangle"] as const;
const ink = "#182538",
  cream = "#fff4d9",
  mint = "#68ffbe";
const shapes = ["M-10 0Q-5-10 0 0T10 0", "M-10 4V-4H0V4H10", "M-10 2L-4-4L4 4L10-2"];

// Double strokes give the test leads an ink contour even where they cross.
function Lead({ d, color }: { d: string; color: string }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={ink} strokeWidth="10" />
      <path d={d} stroke={color} strokeWidth="6" />
      <path d={d} stroke="#fff" strokeOpacity=".36" transform="translate(-.6 -1.6)" strokeWidth="1.4" />
    </g>
  );
}

function Probe({ transform, color }: { transform: string; color: string }) {
  return (
    <g transform={transform} strokeWidth="1.8">
      <path d="M-1-2H24V2H-1Z" fill="#bdc6c5" />
      <path d="M-17-6H0L9-4V4L0 6H-17Z" fill={color} />
      <rect x="-12" y="-9" rx="2" width="4" height="18" fill={color} />
      <path d="M-39-4H-17V4H-39Z" fill={color} />
      <path d="M-35-4v8m5-8v8m5-8v8" strokeWidth="1.2" />
    </g>
  );
}

function Screw({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`} strokeWidth="1.2">
      <circle r="3.5" fill="#adada3" />
      <path d="M-2 1.4L2-1.4" />
    </g>
  );
}

type DialProps = { x: number; value: number; label: string; update: (v: number) => void; units: string };
function Dial({ x, value, label, update, units }: DialProps) {
  const [drag, setDrag] = useState<{ x: number; y: number; value: number }>();
  function adjust(e: PointerEvent<SVGGElement>) {
    if (!drag) return;
    const delta = e.clientX - drag.x + drag.y - e.clientY;
    const amount = Math.abs(delta) < 3 ? 0 : Math.round(delta / 7);
    update(Math.min(9, Math.max(1, drag.value + amount)));
  }
  const orange = x < 270;
  return (
    <g
      transform={`translate(${x} 66)`}
      className="scope-dial"
      tabIndex={0}
      role="slider"
      aria-label={label}
      aria-valuetext={units}
      aria-valuenow={value}
      aria-valuemin={1}
      aria-valuemax={9}
      onKeyDown={(e) => {
        const next: Record<string, number> = {
          ArrowRight: value + 1,
          ArrowUp: value + 1,
          ArrowLeft: value - 1,
          ArrowDown: value - 1,
          Home: 1,
          End: 9,
        };
        if (e.key in next) {
          e.preventDefault();
          update(Math.min(9, Math.max(1, next[e.key])));
        }
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setDrag({ x: e.clientX, y: e.clientY, value });
      }}
      onPointerMove={adjust}
      onPointerUp={(e) => {
        if (drag && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) update((value % 9) + 1);
        setDrag(undefined);
      }}
      onLostPointerCapture={() => setDrag(undefined)}
    >
      <title>
        {label} · {units} · Drag or use arrow keys
      </title>
      <circle className="focus-ring" r="31" stroke="none" fill="transparent" />
      <text y="-36" className="silk">
        {orange ? "FREQ" : "AMP"}
      </text>
      {ticks(25).map((i) => (
        <path
          key={i}
          transform={`rotate(${i * 11 - 132})`}
          d={i % 3 ? "M0 -27v2" : "M0 -29v5"}
          strokeWidth={i % 3 ? 1 : 1.7}
        />
      ))}
      <circle r="22" fill="#b6b3a9" stroke="none" cy="4" />
      <path d="M14-14Q26 0 15 14L10 18L-14-10Z" fill="#293245" />
      <circle r="19.8" fill="#243249" />
      <circle r="19.6" cx="-4" cy="2" fill={orange ? "#fc6c36" : "#566274"} />
      <g transform={`translate(-4 2) rotate(${(value - 5) * 33})`}>
        {ticks(24).map((i) => (
          <path key={i} d="M0 -18v3" transform={`rotate(${15 * i})`} opacity=".55" strokeWidth="1.2" />
        ))}
        <circle r="14.3" fill={orange ? "#ff8049" : "#465366"} strokeWidth="1.4" />
        <path d="M0 -16v10" stroke={cream} strokeWidth="3.3" />
      </g>
    </g>
  );
}

export function Scope() {
  const [wave, setWave] = useState(0),
    [freq, setFreq] = useState(4),
    [amp, setAmp] = useState(6);
  const [on, setOn] = useState(true);
  const cycles = freq * 0.5 + 0.5;
  const trace = ticks(501)
    .map((i) => {
      const phase = (i / 500) * cycles * Math.PI * 2;
      const y = [Math.sin(phase), Math.sign(Math.sin(phase)), (Math.asin(Math.sin(phase)) * 2) / Math.PI][wave];
      return (i ? "L" : "M") + (29 + (154 * i) / 500).toFixed(2) + " " + (82 - y * amp * 4.4).toFixed(2);
    })
    .join("");
  const hz = cycles * 100;
  return (
    <svg
      className="scope"
      viewBox="0 0 624 332"
      role="group"
      aria-label="Interactive oscilloscope. Choose a waveform and adjust the frequency or amplitude."
      stroke={ink}
      strokeLinejoin="round"
      strokeWidth="2.2"
      fill="none"
    >
      <defs>
        <pattern id="slats" width="4" height="4" patternUnits="userSpaceOnUse">
          <path d="M0 4L4 0" opacity=".4" stroke={ink} strokeWidth=".8" />
        </pattern>
        <pattern id="crt" width="15.4" height="15.4" patternUnits="userSpaceOnUse" x="29" y="5">
          <path d="M15.4 0H0V15.4" stroke="#63ddbd" strokeWidth=".85" opacity=".5" />
        </pattern>
        <filter id="phosphor" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="3" />
        </filter>
      </defs>
      <g className="guides" stroke="currentColor" strokeWidth="1">
        <path d="M24 245L222 143M54 259L483 320M362 320L607 195M502 56L605 71M77 61L220 8" strokeDasharray="5 5" />
        <path d="M74 98h12m-6-6v12M561 178h12m-6-6v12M171 277h12m-6-6v12M56 208h12m-6-6v12" />
      </g>
      <path d="M76 250L409 309L570 233L239 181Z" fill={ink} opacity=".12" stroke="none" />
      <path d="M102 247L434 298L544 235L217 194Z" fill="url(#slats)" stroke="none" />
      <g fill="#364353">
        <path d="M116 235v23l40 6 13-7v-20ZM376 270v24l38 6 13-7v-19ZM492 218v27l20 3 13-8v-19Z" />
      </g>
      <path
        d="M103 66L207 15Q214 12 224 14L532 58Q544 60 544 74V209Q544 221 535 227L428 282Z"
        fill="#357e83"
        strokeWidth="3"
      />
      <path d="M103 66L207 15Q214 12 224 14L532 58L428 113Z" fill="#8cd6c8" />
      <path d="M123 65L223 15M408 106L509 55M429 118L539 62" strokeWidth="1.5" />
      <g transform="matrix(1 .143 -1 .49 246 30)">
        {ticks(20).map((i) => (
          <rect key={i} x={i * 7.8} y="0" width="3.8" height="47" rx="1.9" fill="#244453" strokeWidth=".7" />
        ))}
        <rect x="173" y="6" width="56" height="35" rx="3" fill="#afdcd0" strokeWidth="1" />
        {ticks(4).map((i) => (
          <path key={i} d={`M181 ${14 + 6 * i}h${i === 3 ? 20 : 38}`} strokeWidth="1" />
        ))}
      </g>
      <g transform="matrix(1 -.504 0 1 428 114)">
        <rect x="6" y="12" width="105" height="145" rx="7" fill="#54a7a4" strokeWidth="1.7" />
        <rect x="15" y="18" width="88" height="130" rx="4" fill="url(#slats)" strokeWidth="1.4" />
        {ticks(12).map((i) => (
          <rect key={i} x="27" y={32 + i * 8.4} width="63" height="4" rx="2" fill="#20374b" strokeWidth="1" />
        ))}
        <path d="M96 1V169" strokeWidth="1.4" />
        <rect x="22" y="74" width="76" height="27" rx="6" fill="#415266" />
        <rect x="26" y="79" width="65" height="15" rx="4" fill="#79808a" />
        <Screw x={35} y={86} />
        <Screw x={83} y={86} />
      </g>
      <g transform="matrix(1 .143 0 1 96 65)">
        <rect width="339" height="174" rx="14" fill="#69c1bb" strokeWidth="3.2" />
        <rect x="5" y="5" width="327" height="164" rx="10" fill="#f6ebcf" strokeWidth="2" />
        <path d="M10 160h309q7 0 7-8V11" stroke="#c7bfa9" strokeWidth="4" />
        <rect x="16" y="17" width="180" height="119" rx="13" fill="#455465" />
        <rect x="21" y="22" width="170" height="109" rx="11" fill="#101d2c" />
        <rect x="27" y="28" width="158" height="97" rx="9" fill={on ? "#12363c" : "#20303c"} />
        {on && (
          <g pointerEvents="none">
            <rect x="29" y="30" width="154" height="93" rx="8" fill="url(#crt)" stroke="none" />
            <path d="M29 82H183M106 30V123" stroke="#81e1c8" strokeWidth=".8" opacity=".69" />
            <text x="35" y="44" fill={mint} className="crt-label">
              {hz} Hz
            </text>
            <text x="176" y="44" fill={mint} className="crt-label" textAnchor="end">
              {amp} V
            </text>
            <path d={trace} stroke="#31ff99" strokeWidth="5.5" filter="url(#phosphor)" opacity=".75" />
            <path d={trace} stroke={mint} strokeWidth="2.8" />
            <path d={trace} stroke="#e5ffe2" strokeWidth=".9" />
            <circle r="3.2" fill="white" stroke="none" className="trace-dot">
              <animateMotion key={trace} dur="3s" repeatCount="indefinite" path={trace} />
            </circle>
          </g>
        )}
        <path d="M203 18v136m9-54h102" strokeWidth="1.3" stroke="#8a897e" />
        <text className="silk" x="60" y="153">
          PR–01
        </text>
        {ticks(6).map((i) => (
          <path key={i} strokeWidth="1.65" d={`M${111 + 6 * i} 147l-4 8`} />
        ))}
        <g
          className="power"
          role="button"
          aria-label="Scope power"
          aria-pressed={on}
          tabIndex={0}
          transform="translate(175 150)"
          onClick={() => setOn(!on)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setOn(!on);
            }
          }}
        >
          <title>Power</title>
          <rect x="-18" y="-10" width="36" height="20" fill="transparent" stroke="none" className="focus-ring" />
          <rect x="-15" y="-6" width="30" height="12" rx="6" fill="#424b52" />
          <circle cx={on ? 7 : -7} r="5.2" fill={on ? mint : "#dad4bf"} strokeWidth="1.5" />
        </g>
        <Dial x={234} value={freq} label="Frequency" units={hz + " Hz"} update={setFreq} />
        <Dial x={293} value={amp} label="Amplitude" units={amp + " V"} update={setAmp} />
        {waves.map((label, i) => (
          <g
            key={label}
            transform={`translate(${227 + i * 37} 116)`}
            role="button"
            aria-label={label + " wave"}
            aria-pressed={wave === i}
            className="wave-key"
            tabIndex={0}
            onClick={() => {
              setWave(i);
              setOn(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setWave(i);
                setOn(true);
              }
            }}
          >
            <title>{label} wave</title>
            <rect
              className="focus-ring"
              x="-17"
              y="-12"
              width="34"
              height="25"
              rx="4"
              fill="transparent"
              stroke="none"
            />
            <rect x="-14" y="-7" width="29" height="18" rx="3" fill="#a39a83" strokeWidth="1.5" />
            <rect
              x="-15"
              y="-9"
              width="29"
              height="18"
              rx="3"
              fill={wave === i ? "#ff824e" : cream}
              strokeWidth="1.65"
            />
            <path d={shapes[i]} strokeWidth="1.7" />
          </g>
        ))}
        {[
          [14, 13],
          [322, 14],
          [14, 157],
          [319, 156],
        ].map(([x, y]) => (
          <Screw key={x + "-" + y} x={x} y={y} />
        ))}
        {[232, 290].map((x) => (
          <g key={x} transform={`translate(${x} 146)`}>
            <circle r="11" fill="#aaa899" />
            <circle r="8" fill="#374252" />
            <path d="M6-6L-6-2L-8 9L5 6" fill="#ced1c7" strokeWidth="1.5" />
            <rect x="-14" y="-3" width="17" height="15" fill={x === 232 ? "#fc6433" : ink} rx="5" />
          </g>
        ))}
      </g>
      <Lead d="M381 252C360 278 407 324 500 310C567 300 618 270 583 235" color="#4a586c" />
      <Probe transform="translate(556 208) rotate(-135)" color="#697588" />
      <Lead d="M322 248C310 315 124 329 96 287C78 261 158 269 139 299C118 333 22 300 41 239" color="#ff6237" />
      <Probe transform="translate(52 203) rotate(-73)" color="#ff6838" />
      <g pointerEvents="none">
        <path d="M410 149L467 29H490" stroke="#182538" strokeWidth="3.2" />
        <path d="M410 149L467 29H490" stroke="#fff6d8" strokeWidth="1.4" />
        <circle cx="410" cy="149" r="4" fill="#ff6739" strokeWidth="1.4" />
        <text x="498" y="33" className="callout">
          TURN DIALS
        </text>
      </g>
    </svg>
  );
}
