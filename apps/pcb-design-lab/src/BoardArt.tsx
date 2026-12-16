import type { Board, Geo } from "./board";
import { colors } from "./stack";
import { halfSize } from "./reshape";
import { drillSize, type Panel } from "./outline";

export function Artwork({
  panel,
  b,
  g,
  show = true,
  highlight = [],
}: {
  panel: Panel;
  b: Board;
  g: Geo;
  show?: boolean;
  highlight?: string[];
}) {
  const { width: w, height: h } = panel;
  const stroke = Math.max(w, h) / 500;
  return (
    <g pointerEvents="none" fillRule="evenodd">
      <path
        d={g.edge.path}
        fill="#081825"
        transform={"translate(0 " + stroke * 5 + ")"}
        stroke="#071723"
        strokeWidth={stroke * 2}
      />
      <path d={g.edge.path} fill="#114b49" stroke="#7be4c8" strokeWidth={stroke * 1.55} />
      <path d={g.edge.path} fill="url(#outline-grid)" />
      {show && (
        <>
          {b.routes.flatMap((r, i) =>
            r.legs.map((l, j) => (
              <polyline
                key={i + "-" + j}
                points={l.points.join(" ")}
                stroke={colors[l.layer]}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={Math.max(stroke * 2, r.width)}
              />
            )),
          )}
          {g.sites.map((s) => {
            const { w, h } = halfSize(s),
              r = s.fit?.pattern.style,
              hot = highlight.includes(s.p.id);
            return (
              <g key={s.p.id} transform={"translate(" + s.x + " " + s.y + ")"}>
                <rect
                  x={-w}
                  y={-h}
                  width={w * 2}
                  height={h * 2}
                  rx={r === "can" || r === "led" || r === "coil" ? w : 0.52}
                  fill={hot ? "#75493e" : "#1a3241"}
                  stroke={hot ? "#ffbd7b" : "#b6dfd4"}
                  strokeWidth={Math.max(stroke, 0.14)}
                />
                <text
                  textAnchor="middle"
                  fontSize={Math.min(3.4, Math.max(1.5, stroke * 9.6))}
                  y={-h - 0.66}
                  fontWeight="650"
                  fill={hot ? "#ffcf91" : "#f2fff6"}
                >
                  {s.p.id}
                </text>
              </g>
            );
          })}
          {[...g.pads, ...g.spares].map((q) =>
            q.drill === 0 ? (
              <rect
                key={q.key}
                x={q.x - q.w! / 2}
                y={q.y - q.h! / 2}
                width={q.w}
                height={q.h}
                fill={q.net < 0 ? "#988870" : "#ffd07d"}
              />
            ) : (
              <g key={q.key}>
                <circle cx={q.x} cy={q.y} r={(q.w ?? 2) / 2} fill="#ffd07d" />
                <circle cx={q.x} cy={q.y} r={(q.drill ?? 0.86) / 2} fill="#142434" />
              </g>
            ),
          )}
        </>
      )}
      {g.holes.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={drillSize(panel) / 2 + 0.55} fill="#b8d6d5" />
          <circle cx={x} cy={y} r={drillSize(panel) / 2} fill="#0d2033" />
        </g>
      ))}
    </g>
  );
}

export function BoardGrid({ width: w, height: h }: Panel) {
  const pitch = Math.max(1, Math.ceil(Math.max(w, h) / 75));
  return (
    <defs>
      <pattern id="outline-grid" width={pitch} height={pitch} patternUnits="userSpaceOnUse">
        <circle fill="#e6fff1" opacity=".27" cx={pitch * 0.5} cy={pitch * 0.5} r={pitch * 0.055} />
      </pattern>
    </defs>
  );
}
export function Dimensions({ width: w, height: h, unit: u }: { width: number; height: number; unit: number }) {
  return (
    <g stroke="#89abbf" strokeWidth={u * 0.78} textAnchor="middle" pointerEvents="none">
      <path
        fill="none"
        d={
          "M0 " +
          -5 * u +
          "v" +
          -19 * u +
          "M" +
          w +
          " " +
          -5 * u +
          "v" +
          -19 * u +
          "M0 " +
          -18 * u +
          "h" +
          w +
          "M" +
          -5 * u +
          " 0h" +
          -19 * u +
          "M" +
          -5 * u +
          " " +
          h +
          "h" +
          -19 * u +
          "M" +
          -18 * u +
          " 0v" +
          h
        }
      />
      {[
        { v: w, transform: "translate(" + w / 2 + " " + -18 * u + ")" },
        { v: h, transform: "translate(" + -18 * u + " " + h / 2 + ") rotate(-90)" },
      ].map(({ v, transform }, i) => (
        <g key={i} transform={transform}>
          <rect
            x={-37 * u}
            y={-10 * u}
            width={74 * u}
            height={20 * u}
            rx={5 * u}
            fill="#132638"
            stroke="none"
          />
          <text fill="#cfebe9" stroke="none" y={3.6 * u} fontSize={11 * u}>
            {v} mm
          </text>
          {v > u * 98 && (
            <path
              d={
                "M" +
                -v / 2 +
                " 0l" +
                5 * u +
                " " +
                -2.3 * u +
                "v" +
                4.6 * u +
                "Z M" +
                v / 2 +
                " 0l" +
                -5 * u +
                " " +
                -2.3 * u +
                "v" +
                4.6 * u +
                "Z"
              }
              fill="#89abbf"
            />
          )}
        </g>
      ))}
    </g>
  );
}
