import { spec } from "../../circuit-lab/src/connectors";
import type { Pattern } from "../../circuit-lab/src/footprints";
import type { Part } from "../../circuit-lab/src/model";
import type { Pad } from "../../circuit-lab/src/lands";

export function PadArt({ pad: p, on, spare = false }: { pad: Pad; on: boolean; spare?: boolean }) {
  const { w = 2, h = 2, drill = 0.9 } = p;
  const smd = !drill;
  const active = on && !spare;
  const ring = active ? "#fff0a0" : spare ? "#7b9696" : "#754d29";
  return (
    <>
      {active &&
        (smd ? (
          <rect
            x={-w / 2 - 0.18}
            y={-h / 2 - 0.18}
            width={w + 0.36}
            height={h + 0.36}
            rx=".18"
            fill="#ffdc5f30"
            stroke="#ffe582"
            strokeWidth=".12"
          />
        ) : (
          <circle className="beacon" r={w / 2 + 0.37} stroke="#ffed85" strokeWidth=".18" fill="#ffde7938" />
        ))}
      {smd ? (
        <rect
          x={-w / 2}
          y={-h / 2}
          width={w}
          height={h}
          rx=".07"
          fill={spare ? "#829692" : "url(#gold)"}
          stroke={ring}
          strokeWidth=".075"
        />
      ) : (
        <>
          <circle r={w / 2 + 0.38} fill="transparent" />
          <circle r={w / 2} fill={spare ? "#829692" : "url(#gold)"} stroke={ring} strokeWidth=".1" />
          <circle r={drill / 2} fill="#081e29" />
        </>
      )}
    </>
  );
}

export function PackageView({ part: p, pattern: f }: { part: Part; pattern: Pattern }) {
  const { style, width: w, depth: d, lands } = f;
  const lead = <path d={"M" + lands[0].x + " 0H" + lands[1].x} stroke="url(#steel)" strokeWidth=".56" />;
  const pitch = Math.abs(lands[0].x);
  const block = (fill = "url(#black)", r = 0.25) => (
    <rect x={-w / 2} y={-d / 2} width={w} height={d} rx={r} fill={fill} stroke="#061b2991" strokeWidth=".1" />
  );
  const label = (text: string, color = "#f2f2de", size = 1.2, y = 0.4) => (
    <text
      textAnchor="middle"
      fill={color}
      fontSize={size}
      y={y}
      fontWeight="700"
      textLength={Math.min(w * 0.8, size * 0.68 * text.length)}
      lengthAdjust="spacingAndGlyphs"
    >
      {text}
    </text>
  );
  if (style === "connector") {
    const { type, pitch, rows } = spec(p);
    const wire = type === "wire",
      shroud = wire || type === "boxed",
      terminal = type === "terminal";
    return (
      <g>
        {block(wire ? "#efe9d5" : terminal ? "#228e82" : "url(#black)")}
        {shroud && (
          <>
            <rect
              x={-w / 2 + 0.86}
              y={-d / 2 + 0.86}
              width={w - 1.72}
              height={d - 1.72}
              fill={wire ? "#bcb7a9" : "#111823"}
              stroke="#84929b"
              strokeWidth=".1"
              rx=".27"
            />
            <path d={"M-2 " + (d / 2 - 0.86) + "h4v.86h-4Z"} fill={wire ? "#ddd8c7" : "#111823"} />
          </>
        )}
        {lands.map(({ x, y, number }, i) => {
          const face = rows === 2 ? (i % 2 ? 1 : -1) : p.rot === 2 ? -1 : 1;
          const textY =
            face *
            (rows === 2 ? (shroud ? d / 2 - 1.06 : d / 2 + 0.86) : terminal || wire ? d / 2 - 1 : d / 2 + 0.94);
          return (
            <g key={i}>
              {!shroud && (
                <rect
                  x={x - pitch / 2 + 0.035}
                  y={y - (terminal ? d : pitch) / 2 + 0.035}
                  width={pitch - 0.07}
                  height={(terminal ? d : pitch) - 0.07}
                  rx={terminal ? 0.15 : 0.36}
                  stroke={terminal ? "#8fe2d3" : "#657584"}
                  strokeWidth=".085"
                  fill={type === "socket" ? "#0b1621" : "none"}
                />
              )}
              {terminal && (
                <rect
                  x={x - pitch * 0.34}
                  y={d / 2 - 0.9}
                  width={pitch * 0.68}
                  height=".76"
                  fill="#092a30"
                  rx=".1"
                />
              )}
              <text
                transform={"translate(" + x + " " + textY + ") rotate(" + -p.rot * 90 + ")"}
                fontWeight="750"
                fontSize={pitch >= 2.5 ? 1.23 : 1.04}
                fill={i ? "#f3f9eb" : "#ffda74"}
                paintOrder="stroke"
                strokeWidth=".34"
                stroke="#0b2830"
                textAnchor="middle"
                dominantBaseline="central"
              >
                {number}
              </text>
            </g>
          );
        })}
        <path d={"M" + (-w / 2 - 1.15) + " " + (lands[0].y - 0.58) + "v1.16l.84-.58Z"} fill="#ffda74" />
      </g>
    );
  }
  if (style === "terminal")
    return (
      <>
        {block("url(#plastic)", 0.55)}
        <path d={"M0 " + -d / 2 + "v" + d} stroke="#174669" strokeWidth=".17" />
        {lands.map((l) => (
          <g key={l.number} transform={"translate(" + l.x + " -1.45)"}>
            <circle r="1.65" fill="#173e57" />
            <circle r="1.38" fill="url(#steel)" />
            <path d="M-1.04 1.04 1.04 -1.04" stroke="#26394e" strokeWidth=".34" />
            <rect x="-1.65" y="2.86" width="3.3" height="1.63" rx=".3" fill="#143850" />
            <text y="4.14" fontSize="1.19" fill="white" textAnchor="middle">
              {l.function}
            </text>
          </g>
        ))}
      </>
    );
  if (style === "axis" || style === "cement") {
    const colors = [
      "#151826",
      "#72331b",
      "#be3c2d",
      "#ef8536",
      "#f6d765",
      "#249f61",
      "#3b6fb4",
      "#a66eb2",
      "#aaa",
      "#fff",
    ];
    const exp = Math.floor(Math.log10(p.v)) - 1,
      digits = Math.round(p.v / 10 ** exp);
    return (
      <>
        {lead}
        {block(style === "cement" ? "#f1ecdd" : p.k === "r" ? "url(#resin)" : "url(#black)", 0.54)}
        {style === "cement" ? (
          <>
            <rect
              x={-w / 2 + 0.55}
              y={-d / 2 + 0.55}
              width={w - 1.1}
              height={d - 1.1}
              rx=".45"
              fill="none"
              stroke="#c8bda9"
              strokeWidth=".2"
            />
            {label("5W   " + p.v + "Ω", "#685e51", 2, 0.75)}
          </>
        ) : p.k === "r" ? (
          [Math.floor(digits / 10), digits % 10, exp, 10].map((value, i) => (
            <rect
              key={i}
              x={[-2.25, -1.15, -0.1, 1.92][i]}
              y={-d / 2}
              height={d}
              width=".52"
              fill={colors[value] ?? "#d7a657"}
            />
          ))
        ) : (
          <rect x={w * 0.25} y={-d / 2} width={w * 0.145} height={d} fill="#e7dfcd" />
        )}
        <path d={"M" + -w * 0.4 + " " + -d * 0.31 + "h" + w * 0.8} stroke="#ffffff6b" strokeWidth=".15" />
      </>
    );
  }
  if (style === "chip" || style === "rectifier" || style === "sensor" || style === "shield")
    return (
      <>
        {block(p.k === "c" ? "#d7b380" : "url(#black)", style === "shield" ? 1.6 : 0.1)}
        {style === "rectifier" && p.k !== "tvs" && (
          <rect x={w * 0.14} y={-d / 2} height={d} width=".54" fill="#eceadc" />
        )}
        {style === "sensor" && (
          <rect
            width="3"
            height="3.1"
            x="-1.5"
            y="-1.55"
            rx=".16"
            fill="#474972"
            stroke="#cbad67"
            strokeWidth=".2"
          />
        )}
        {style === "shield" && (
          <>
            <circle r="4.5" fill="none" stroke="#637076" strokeWidth=".15" />
            {label("L", "#c1c9c6", 1.7, 0.5)}
          </>
        )}
      </>
    );
  if (style === "can") {
    const r = w / 2;
    return (
      <>
        <circle r={r} fill="#122643" stroke="#7d96b3" strokeWidth=".16" />
        {lands[0].function === "+" && (
          <path
            d={"M" + r * 0.61 + " " + -r * 0.65 + "a" + r * 0.9 + " " + r * 0.9 + " 0 0 1 0 " + 1.3 * r}
            fill="none"
            stroke="#d9e0d6"
            strokeWidth=".64"
          />
        )}
        <circle r={r * 0.76} fill="url(#steel)" stroke="#eceaea" strokeWidth=".12" />
        {[0, 120, 240].map((a) => (
          <path
            key={a}
            transform={"rotate(" + a + ")"}
            d={"M0 0V" + -r * 0.49}
            stroke="#475468"
            strokeWidth=".12"
          />
        ))}
        {pitch < r && lands[0].function === "+" && (
          <text x={-r * 0.86} y={-r * 0.72} fill="#fff2b3" fontWeight="700" fontSize="1.85">
            +
          </text>
        )}
      </>
    );
  }
  if (style === "coil")
    return (
      <>
        <circle r={w * 0.5} fill="url(#black)" />
        {Array.from({ length: 24 }, (_, i) => (
          <g key={i} transform={"rotate(" + i * 15 + ")"}>
            <path
              d={"M0 " + -w * 0.2 + "L.4 " + -w * 0.46}
              stroke="#cc652a"
              strokeWidth=".61"
              strokeLinecap="round"
            />
            <path d={"M0 " + -w * 0.22 + "L.35 " + -w * 0.43} stroke="#ffca75" strokeWidth=".21" />
          </g>
        ))}
      </>
    );
  if (style === "led")
    return (
      <>
        <path d="M2.45 -1.58A2.9 2.9 0 1 0 2.45 1.58Z" fill={f.color} stroke="#ffe8c4" strokeWidth=".17" />
        <circle r="2.28" fill="#ffffff24" stroke="#ffffff88" strokeWidth=".1" />
        <path
          d="M-1.68 -.91 Q-1.2 -2 0 -1.88"
          fill="none"
          stroke="#fff"
          strokeWidth=".43"
          strokeLinecap="round"
        />
      </>
    );
  if (style === "tact" || style === "switch")
    return (
      <>
        {block("url(#steel)", 0.4)}
        {style === "tact" ? (
          <>
            <circle r="1.97" fill="#121e2c" />
            <circle r="1.7" fill="url(#black)" />
            {lands.map((l) => (
              <circle key={l.number} cx={l.x * 0.62} cy={l.y * 0.91} r=".36" fill="#26303b" />
            ))}
          </>
        ) : (
          <>
            <rect x="-2.5" y="-1" width="5" height="2" fill="#213346" rx=".2" />
            <rect x={p.v ? 0.3 : -2.1} y="-.94" width="1.8" height="1.88" rx=".18" fill="#f5a742" />
          </>
        )}
      </>
    );
  if (style === "to92")
    return (
      <>
        <path
          d="M-2.35 1.45V0A2.35 2.35 0 1 1 2.35 0V1.45Z"
          fill="url(#black)"
          stroke="#93a2ab"
          strokeWidth=".11"
        />
        <path d="M-1.6-1.33Q0-2.61 1.6-1.33" fill="none" stroke="#ffffff57" strokeWidth=".14" />
      </>
    );
  return (
    <>
      {lands.map((l) => (
        <path
          key={l.number}
          d={"M" + l.x + " " + l.y + "H0"}
          stroke="#c0c9c6"
          strokeWidth={Math.min(0.6, l.h * 0.7)}
        />
      ))}
      {block("url(#black)", style === "sot" ? 0.09 : 0.43)}
      {style === "to220" && (
        <rect x={-w / 2 + 0.15} y={-d / 2 + 0.1} height=".89" width={w - 0.3} rx=".11" fill="url(#steel)" />
      )}
      {style === "dfm" &&
        lands.map((l) => (
          <text
            key={l.number}
            x={l.x * 0.48}
            y={l.y + 0.49}
            textAnchor="middle"
            fontSize="1.5"
            fontWeight="700"
            fill="#eee"
          >
            {l.function.startsWith("AC") ? "~" : l.function}
          </text>
        ))}
      {style === "kbl" &&
        lands.map((l) => (
          <text key={l.number} x={l.x} y="-1.4" textAnchor="middle" fontSize="1.65" fill="#fff">
            {l.function.startsWith("AC") ? "~" : l.function}
          </text>
        ))}
      {["dip", "soic", "sot"].includes(style) && (
        <circle cx={-w * 0.33} cy={-d * 0.36} r={Math.min(0.43, w * 0.086)} fill="#fff4c3" />
      )}
      {["dip", "soic"].includes(style) && (
        <g transform="rotate(-90)">
          {label(p.advanced?.preset ?? p.id, "#d5d9d4", style === "dip" ? 1.36 : 0.83, 0.33)}
        </g>
      )}
    </>
  );
}
