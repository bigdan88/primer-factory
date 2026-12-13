import { useMemo, useRef, type PointerEvent } from "react";
import { Defs, PackageArt } from "../../pcb-design-lab/src/Parts";
import { type XY, vias } from "../../pcb-design-lab/src/board";
import { type Fixture } from "./fixture";
import { measure, fmt, type Settings, type Scan } from "./model";

type Props = {
  fx: Fixture;
  s: Settings;
  scan: Scan;
  set: (p: Partial<Settings>) => void;
  route: 0 | 1;
  showMap: boolean;
  playing: boolean;
  paused: boolean;
};
const ink = "#1a3044",
  pale = "#d7e6f0",
  white = "#f3faf9",
  orange = "#ff8053",
  aqua = "#55dfc4";
const series = (n: number) => Array.from({ length: n }, (_, i) => i);
function Metal() {
  return (
    <defs>
      <linearGradient id="enamel" x1="0" x2=".23" y1="0" y2="1">
        <stop stopColor="#fafeff" />
        <stop offset="1" stopColor="#d4e0ea" />
      </linearGradient>
      <linearGradient id="meter" x1="0" x2=".7" y1="0" y2="1">
        <stop stopColor="#304e66" />
        <stop offset="1" stopColor="#132737" />
      </linearGradient>
      <linearGradient id="grip">
        <stop stopColor="#28445a" />
        <stop offset=".46" stopColor="#547187" />
        <stop offset="1" stopColor="#24394a" />
      </linearGradient>
      <filter id="lift" height="160%" width="135%" x="-15%" y="-15%">
        <feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#101f36" floodOpacity=".2" />
      </filter>
    </defs>
  );
}
function Screw({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r="4.2" fill="url(#steel)" stroke={ink} strokeWidth="1.1" />
      <path d="M-2 1.6L2-1.6" stroke={ink} strokeWidth="1.3" />
    </g>
  );
}
function Cable({ d, color, flow = 1, dim = false }: { d: string; color: string; flow?: number; dim?: boolean }) {
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={ink} strokeWidth="9" />
      <path d={d} stroke={color} strokeWidth="6.3" />
      <path
        className={flow === 1 ? "travel" : "travel back"}
        d={d}
        stroke="white"
        opacity={dim ? 0.3 : 1}
        strokeWidth="2.5"
        strokeDasharray="8 22"
      />
    </g>
  );
}
function Receiver({ title, value, unit }: { title: string; value: string; unit: string }) {
  return (
    <g transform="translate(36 61)" filter="url(#lift)">
      <rect x="4" y="8" width="190" height="163" rx="15" fill="#91a6b5" stroke={ink} strokeWidth="2" />
      <rect width="190" height="162" rx="15" fill="url(#enamel)" stroke={ink} strokeWidth="2" />
      <rect x="12" y="13" width="166" height="86" rx="9" fill="url(#meter)" stroke="#8b9daf" strokeWidth="2" />
      <text className="silk" x="24" y="35" fill="#bfd0dc">
        {title}
      </text>
      <text x="24" y="69" fontSize="30" letterSpacing="-2" fill={aqua}>
        {value}
      </text>
      <text x="24" y="87" fontSize="12" fill="#cff5ed">
        {unit}
      </text>
      <circle cx="158" cy="31" r="4" fill={aqua} />
      {series(14).map((i) => (
        <path
          key={i}
          d={`M${94 + i * 5} 84v-${4 + Math.abs(Math.sin((i + 0.75) * 1.5)) * 13}`}
          stroke={aqua}
          strokeWidth="2"
        />
      ))}
      <g transform="translate(47 130)">
        <circle r="21" fill="url(#steel)" stroke={ink} strokeWidth="2" />
        <circle r="16" fill="url(#grip)" stroke={ink} strokeWidth="1.3" />
        <path d="M2 -6L6 -15" stroke="white" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <path
        d="M84 115h78M84 121h78M84 127h78M84 133h78M84 139h78M84 145h78"
        stroke="#839bad"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <Screw x={13} y={148} />
      <Screw x={176} y={148} />
    </g>
  );
}
function BoardFace({ fx, s, scan, showMap }: { fx: Fixture; s: Settings; scan: Scan; showMap: boolean }) {
  const { b, g } = fx;
  const near = scan.mode === "Near field";
  const heat = useMemo(() => {
    if (!near || !showMap) return null;
    const step = Math.max(b.width, b.height) / 74;
    const cells = [];
    for (let y = 0; y < b.height; y += step)
      for (let x = 0; x < b.width; x += step) {
        const { level } = measure([x + step / 2, y + step / 2], s, fx);
        const v = Math.min(1, Math.max(0, (level + 28) / 28));
        cells.push(
          <rect
            key={x + "/" + y}
            x={x}
            y={y}
            width={step + 0.05}
            height={step + 0.05}
            fill={`hsla(${195 - 190 * v},100%,55%,${v * 0.74})`}
          />,
        );
      }
    return cells;
  }, [near, showMap, s.probe, s.height, fx, b]);
  return (
    <>
      <rect y="1" width={b.width} height={b.height} rx="2.4" fill="#1d343c" />
      <rect width={b.width} height={b.height} fill="url(#solder)" stroke="#142d3c" strokeWidth=".46" rx="2.3" />
      <rect width={b.width} height={b.height} fill="url(#lattice)" rx="2.3" />
      <rect
        x=".8"
        y=".8"
        width={b.width - 1.6}
        height={b.height - 1.6}
        fill="none"
        stroke="#9bdfca88"
        rx="1.7"
        strokeWidth=".13"
      />
      {g.holes.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="1.9" fill="url(#gold)" />
          <circle cx={x} cy={y} r="1.29" fill={pale} />
        </g>
      ))}
      {b.routes.map((r, i) => (
        <g key={i}>
          {r.legs.map((l, j) => (
            <polyline
              key={j}
              points={l.points.join(" ")}
              stroke={l.layer ? "#6caab9" : "#64c8ab"}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={r.width}
              fill="none"
            />
          ))}
          {vias(r).map(([x, y], j) => (
            <circle key={j} cx={x} cy={y} r=".55" fill="#ffd69b" />
          ))}
        </g>
      ))}
      {!near && (
        <>
          <polygon points={fx.poly.points.join(" ")} fill="#ffc76435" stroke="#ffbd63" strokeWidth=".27" />
          <polygon
            className="travel"
            points={fx.poly.points.join(" ")}
            fill="none"
            stroke="#fff1b2"
            strokeWidth=".65"
            strokeDasharray="2 3"
          />
        </>
      )}
      {g.sites.map(({ p, x, y }) => (
        <g key={p.id} transform={`translate(${x} ${y})`}>
          <g transform={`rotate(${p.rot * 90})`}>
            <rect x="-6.25" y="-3.9" width="12.5" height="7.8" rx=".9" stroke="#bfecd6" strokeWidth=".15" fill="none" />
            <PackageArt p={p} />
          </g>
          <text
            y={p.rot % 2 ? -6.65 : -4.78}
            textAnchor="middle"
            fontSize="2.65"
            fill={white}
            stroke="#153937"
            strokeWidth=".5"
            paintOrder="stroke"
          >
            {p.id}
          </text>
        </g>
      ))}
      {g.pads.map((p) => (
        <g key={p.key}>
          <circle cx={p.x} cy={p.y} r="1" fill="url(#gold)" />
          <circle cx={p.x} cy={p.y} r=".43" fill="#1b3446" />
        </g>
      ))}
      {s.snub && (
        <g transform={`translate(${fx.sites[1][0] + 2} ${fx.sites[1][1] + 4})`}>
          <rect x="-2.5" width="5" height="3.1" rx=".65" fill="#ffb562" />
          <text textAnchor="middle" y="2.36" fill={ink} fontSize="2.4">
            RC
          </text>
        </g>
      )}
      {heat}
    </>
  );
}
function Conducted({ s, route, from, to, scan }: { s: Settings; route: number; from: XY; to: XY; scan: Scan }) {
  const common = route === 1;
  const a = scan.peak;
  return (
    <>
      <path d="M30 271H950" stroke="#8197a6" strokeWidth="3" strokeLinecap="round" />
      {series(70).map((i) => (
        <path d={`M${39 + i * 13} 272l-7 7`} key={i} stroke="#8ea6b9" strokeWidth="1.3" />
      ))}
      <path d="M145 222V271" stroke="var(--ink)" strokeWidth="4" />
      <Cable d={`M216 116H411C418 116 400 ${from[1]} ${from[0]} ${from[1]}`} color={orange} flow={-1} />
      <Cable d={`M216 186H411C418 186 400 ${to[1]} ${to[0]} ${to[1]}`} color="#22a39c" flow={common ? -1 : 1} />
      <Receiver title="LISN · 50 Ω" value={a.value.toFixed(1)} unit="dBµV" />
      {[116, 186].map((y, i) => (
        <g key={i}>
          <rect x="219" y={y - 9} width="19" height="18" rx="4" stroke={ink} strokeWidth="2" fill="url(#grip)" />
          <text x="247" y={y - 13} fontSize="13" fill="var(--ink)">
            {i ? "−" : "+"}
          </text>
          <path
            d={i && !common ? `M252 ${y - 6}l10 6-10 6` : `M262 ${y - 6}l-10 6 10 6`}
            fill="none"
            stroke="var(--ink)"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      ))}
      {s.choke && (
        <g transform="translate(290 151)">
          <rect x="-18" y="-54" width="36" height="108" rx="13" fill="#455b68" stroke={ink} strokeWidth="2.1" />
          <rect x="-7" y="-20" width="14" height="40" rx="6" fill={pale} />
          {[-35, 35].map((y) => (
            <g key={y}>
              {series(5).map((i) => (
                <path
                  key={i}
                  d={`M${-17 + 7 * i} ${y - 13}l5 26`}
                  stroke="#ffba73"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              ))}
            </g>
          ))}
          <text textAnchor="middle" fill="var(--ink)" y="-64" fontSize="13">
            CMC
          </text>
        </g>
      )}
      {s.inputFilter && (
        <g transform="translate(351 151)">
          <rect x="-24" y="-51" width="48" height="101" rx="8" stroke={ink} strokeWidth="2" fill="#d6f3e7" />
          <path
            d="M-24 -35h8q-8-18 0-12q8 0 8 12q0-12 8-12t8 12q0-12 8-12t4 12h4M15 -35V-6M4 -6H23M4 0H23M15 0V35M-24 35H24"
            stroke={ink}
            strokeWidth="2.7"
            fill="none"
          />
          <text x="-5" y="19" textAnchor="middle" fill={ink} fontSize="13">
            LC
          </text>
        </g>
      )}
      <path
        d="M795 94H878V166M856 166H900M856 175H900M878 175V270"
        stroke={common ? "#b06a27" : "#8097a9"}
        strokeWidth="3"
        fill="none"
        strokeDasharray="6 4"
      />
      <text className="note" x="878" y="65" textAnchor="middle">
        Stray C
      </text>
      <text className="note" x="878" y="82" textAnchor="middle">
        {s.coupling} pF
      </text>
      {common && (
        <path
          d="M145 222V271H878V94H795"
          className="travel"
          stroke="#e68e32"
          strokeWidth="3.8"
          strokeDasharray="8 12"
          fill="none"
        />
      )}
      {s.yPair && (
        <g fill="none" stroke="var(--ink)" strokeWidth="2.8">
          {[387, 405].map((x, i) => (
            <path key={i} d={`M${x} ${i ? 186 : 116}${i ? "" : "V179a7 7 0 0 1 0 14"}V219m-7 0h14m-14 6h14m-7 0V271`} />
          ))}
          <text x="396" y="253" textAnchor="middle" fill="var(--ink)" stroke="none" fontSize="12">
            Y
          </text>
        </g>
      )}
      <text x="760" y="296" className="note">
        Chassis return
      </text>
    </>
  );
}
function Radiated({ s, scan, from, to, route }: { s: Settings; route: number; scan: Scan; from: XY; to: XY }) {
  return (
    <>
      <Cable color={orange} d={`M40 190Q29 55 138 98T302 124L${from.join(" ")}`} />
      <Cable color="#329f9c" d={`M58 190Q43 80 138 123T302 148L${to.join(" ")}`} flow={-1} />
      <rect x="19" y="178" width="63" height="69" rx="10" fill="url(#enamel)" stroke={ink} strokeWidth="2" />
      <text fill={ink} x="50" y="218" fontSize="16" textAnchor="middle">
        12 V
      </text>
      {s.ferrite && (
        <g transform="translate(269 145) rotate(-12)">
          <rect x="-20" y="-42" height="84" width="40" rx="9" fill="url(#grip)" stroke={ink} strokeWidth="2" />
          <path d="M-19 0H20" stroke={pale} strokeWidth="2" />
          <text x="-28" y="58" className="note">
            Ferrite
          </text>
        </g>
      )}
      <text x="150" y="242" className="note">
        Cable · {s.cable.toFixed(1)} m
      </text>
      {s.screen && (
        <rect
          x="414"
          y="23"
          width="398"
          height="246"
          rx="14"
          fill="#8daab744"
          stroke={ink}
          strokeWidth="4"
          strokeDasharray="7 4"
        />
      )}
      {series(4).map((i) => (
        <g className="waveband" key={i} style={{ animationDelay: i * 0.25 + "s" }}>
          <path
            opacity={(route === 0 ? 1 : 0.55) * Math.min(1, 10 ** ((scan.peak.a - 48) / 32))}
            d={`M${808 + 17 * i} ${119 - 9 * i}q${18 + 7 * i} ${28 + 9 * i} 0 ${56 + 18 * i}`}
            fill="none"
            stroke="#fc8248"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            opacity={(route === 1 ? 1 : 0.55) * Math.min(1, 10 ** ((scan.peak.b - 48) / 32))}
            d={`M${144 - 9 * i} ${83 - 14 * i}q${27 + 9 * i} -18 ${54 + 18 * i} 0`}
            fill="none"
            stroke="#2d9d9f"
            strokeWidth="3.8"
            strokeLinecap="round"
          />
        </g>
      ))}
      <g transform="translate(931 156)" fill="none" stroke="var(--ink)" strokeWidth="5" strokeLinecap="round">
        <path d="M0 -8V-100M0 8V77M0 70L-18 96M0 70L18 96M0 0H-21" />
        <rect x="-12" y="-11" width="24" height="22" rx="4" fill="url(#enamel)" strokeWidth="2" />
      </g>
      <text className="note" x="906" y="280" textAnchor="middle">
        Antenna
      </text>
    </>
  );
}
function Immunity({ s, scan, playing }: Props) {
  const fail = scan.peak.value > 1;
  const x = s.close ? 371 : 583;
  return (
    <>
      <g filter="url(#lift)">
        <rect x="299" y="53" width="642" height="198" rx="18" fill="url(#solder)" stroke={ink} strokeWidth="3" />
        <path d="M305 183H934V238H305Z" fill="#2c776b" />
        <path d="M299 162H350V212" fill="none" stroke="#7af0d2" strokeWidth="7" />
        <path d="M300 118H802" fill="none" stroke="#ffac72" strokeWidth="8" />
        <rect x="286" y="83" width="54" height="110" rx="7" fill="url(#steel)" stroke={ink} strokeWidth="3" />
        <circle cx="299" cy="118" r="8" fill={ink} />
        <circle cx="299" cy="162" r="8" fill={ink} />
        {[318, 918].flatMap((x) => [71, 233].map((y) => <Screw key={x + "." + y} x={x} y={y} />))}
        <text x="335" y="222" fill={white} fontSize="15">
          Return plane
        </text>
        {s.clamp && (
          <g transform={`translate(${x} 118)`}>
            <path d="M0 0V92" stroke="#7af0d2" strokeWidth="7" />
            <rect x="-22" y="17" width="44" height="49" rx="6" fill="url(#black)" stroke="#9dcfc2" strokeWidth="1.5" />
            <text y="46" fill={white} textAnchor="middle" fontSize="15">
              TVS
            </text>
            <text y="-22" fill={white} textAnchor="middle" fontSize="14">
              Clamp
            </text>
          </g>
        )}
        {s.rc && (
          <g stroke="#c1f8de" strokeWidth="4">
            <rect x="632" y="107" width="48" height="22" rx="6" fill={ink} />
            <path d="M703 118v38m-17 0h34m-34 10h34m-17 0v36" />
            <text x="680" y="89" fill={white} stroke="none" textAnchor="middle" fontSize="15">
              RC filter
            </text>
          </g>
        )}
        {series(8).map((i) => (
          <path key={i} d={`M754 ${104 + i * 14}h141`} stroke="#d0e1dc" strokeWidth="7" />
        ))}
        <rect x="768" y="87" width="112" height="128" rx="8" fill="url(#black)" stroke="#9cb1c0" strokeWidth="2" />
        <text x="824" y="122" fontSize="18" fill={white} textAnchor="middle">
          LOGIC
        </text>
        <circle cx="824" cy="151" r="11" fill={fail ? "#ff765e" : aqua} />
        <text x="824" y="192" fontSize="15" fill={white} textAnchor="middle">
          {fail ? "UPSET" : "STABLE"}
        </text>
      </g>
      <g stroke={ink} strokeWidth="3">
        <path d="M39 104L83 74H173L211 95V141L173 160H124L100 234H55L73 156L39 144Z" fill="url(#grip)" />
        <rect x="48" y="88" width="136" height="60" rx="10" fill="url(#enamel)" />
        <path d="M211 102H234L260 118L234 134H211Z" fill="url(#steel)" />
        <path d="M120 159h25l-16 31h-19" fill={orange} />
      </g>
      <text x="116" y="125" fill={ink} textAnchor="middle" fontSize="18">
        {s.level} kV
      </text>
      <text x="114" y="273" textAnchor="middle" className="note">
        {s.stress === "ESD" ? "Discharge" : "Burst"} source
      </text>
      <path
        d="M261 118l13 -7 -3 12 11 -12 3 10 13 -3"
        className={playing ? "spark" : ""}
        fill="none"
        stroke="#ec8334"
        strokeWidth="4"
      />
      {playing && (
        <path
          className="travel"
          d={`M305 118H${s.clamp ? x : 766}${s.clamp ? "v86" : ""}`}
          stroke="white"
          strokeWidth="5"
          strokeDasharray="10 22"
          fill="none"
        />
      )}
      <text className="note" x="554" y="282" textAnchor="middle">
        {s.clamp
          ? s.close
            ? "Short path to the return plane"
            : "Clamp sits far from the connector"
          : "Unprotected signal trace"}
      </text>
    </>
  );
}
export function Diagram(props: Props) {
  const { fx, s, set, scan } = props;
  const near = scan.mode === "Near field";
  const { b, g } = fx;
  const svg = useRef<SVGSVGElement>(null);
  const scale = Math.min((near ? 454 : 371) / b.width, (near ? 260 : 221) / b.height);
  const x = (near ? 481 : 612) - (scale * b.width) / 2,
    y = 147 - (scale * b.height) / 2;
  const coord = ([a, b]: XY): XY => [x + a * scale, y + b * scale];
  const [px, py] = coord(s.point);
  const probeTilt = Math.asin((72 - py) / 224);
  const socketX = px + 224 * Math.cos(probeTilt);
  const input = (pin: number): XY => {
    const a = g.byKey.get("V1." + pin)!;
    return coord([a.x, a.y]);
  };
  function point(e: PointerEvent) {
    if (!near) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());
    set({
      point: [Math.max(0, Math.min(b.width, (p.x - x) / scale)), Math.max(0, Math.min(b.height, (p.y - y) / scale))],
    });
  }
  return (
    <svg
      className={"scene" + (near ? " scanning" : "") + (props.paused ? " stopped" : "")}
      viewBox="0 0 980 302"
      ref={svg}
      aria-label={near ? "Movable field probe. Use the arrow keys to scan." : scan.mode + " virtual bench"}
      role={near ? "group" : "img"}
      tabIndex={near ? 0 : undefined}
      onPointerDown={(e) => {
        if (near) {
          e.currentTarget.setPointerCapture(e.pointerId);
          point(e);
        }
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
      }}
      onKeyDown={(e) => {
        if (!near || !e.key.startsWith("Arrow")) return;
        e.preventDefault();
        const [u, v] = s.point;
        set({
          point: [
            Math.max(0, Math.min(b.width, u + Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"))),
            Math.max(0, Math.min(b.height, v + Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp"))),
          ],
        });
      }}
    >
      <Defs />
      <Metal />
      {scan.mode === "Immunity" ? (
        <Immunity {...props} />
      ) : (
        <>
          <g transform={`translate(${x} ${y}) scale(${scale})`} filter="url(#lift)">
            <BoardFace {...props} />
          </g>
          {!near && (
            <text x="611" y="22" textAnchor="middle" className="note">
              12 V buck　·　{fmt(fx.poly.area)} mm² loop
            </text>
          )}
          {scan.mode === "Conducted" ? (
            <Conducted {...props} from={input(0)} to={input(1)} />
          ) : scan.mode === "Radiated" ? (
            <Radiated {...props} from={input(0)} to={input(1)} />
          ) : (
            <>
              <Receiver title={s.probe + " PROBE"} value={scan.peak.value.toFixed(1)} unit="dB rel." />
              <path
                d={`M185 210C193 292 20 278 20 193V86Q20 9 102 9H${socketX - 6}C${socketX + 104} 9 ${socketX + 65} ${72 + Math.tan(probeTilt) * 20} ${socketX} 72`}
                fill="none"
                stroke="var(--ink-2)"
                strokeWidth="6"
              />
              <text x="739" y="198" className="note">
                Probe height · {s.height} mm
              </text>
              <text x="739" y="224" className="note">
                X {s.point[0].toFixed(1)}　Y {s.point[1].toFixed(1)} mm
              </text>
              <text x="739" y="262" className="note">
                Drag to scan the PCB
              </text>
              <g transform={`translate(${px} ${py})`} pointerEvents="none">
                <g transform={`rotate(${(probeTilt * 180) / Math.PI})`} filter="url(#lift)">
                  <path d="M17 0H222" stroke={ink} strokeWidth="9" />
                  <rect x="68" y="-12" rx="7" width="156" height="24" fill="url(#grip)" stroke={ink} strokeWidth="2" />
                  <rect x="76" y="-12" width="9" height="24" rx="2" fill={orange} />
                  {series(5).map((i) => (
                    <path key={i} d={`M${182 + 6 * i} -9v18`} stroke={ink} strokeWidth="2.6" />
                  ))}
                  {s.probe === "H" ? (
                    <>
                      <circle r="18" fill="none" stroke={ink} strokeWidth="8" />
                      <circle r="18" fill="none" stroke="#fdca78" strokeWidth="2" />
                    </>
                  ) : (
                    <path d="M4 0H21" stroke="#ffcf70" strokeWidth="8" />
                  )}
                </g>
                <path d="M-8 0H8M0 -8V8" stroke="white" strokeWidth="2" />
              </g>
            </>
          )}
        </>
      )}
    </svg>
  );
}
