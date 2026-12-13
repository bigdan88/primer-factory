import { ids, parts, ports, type Part, type Frame } from "./cycle";

type Props = { frame: Frame; part: Part; select: (id: Part) => void };
const row = (n: number) => Array.from({ length: n }, (_, i) => i);
function interactive(id: Part, { part, select }: Props) {
  return {
    role: "button",
    tabIndex: 0,
    "aria-label": parts[id].name,
    "aria-pressed": id === part,
    onClick: () => select(id),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        select(id);
      }
    },
  };
}
export function Board(props: Props) {
  const { frame, part } = props;
  return (
    <svg className="dw-board" viewBox="0 0 800 425" aria-label="Simulated control board">
      <rect x="46" y="28" width="708" height="378" rx="20" fill="#152f39" opacity=".18" />
      <rect x="46" y="19" width="708" height="378" rx="20" fill="#1b5255" stroke="#153c41" strokeWidth="4" />
      <rect x="56" y="27" width="688" height="360" rx="15" fill="none" stroke="#78b6a0" />
      {row(4).map((i) => (
        <g key={i} transform={`translate(${i % 2 ? 726 : 74} ${i < 2 ? 45 : 372})`}>
          <circle r="13" fill="#ddb876" />
          <circle r="7.5" fill="var(--wash)" stroke="#17363b" strokeWidth="3" />
        </g>
      ))}
      <g fill="#c3eddd" fontSize="13" letterSpacing="1.5">
        <text x={112} y={49}>
          DW–01 / I/O
        </text>
        <text x={685} y={49} textAnchor="end">
          TEACHING MODEL
        </text>
      </g>
      {ports.map((id, i) => {
        const left = i < 3,
          y = 101 + (i % 3) * 107,
          x = left ? 72 : 532,
          pin = left ? 355 : 445;
        const selected = id === part,
          active = frame.active[id],
          color = active ? "#81f8cf" : "#81a8a6";
        const path = `M${left ? 260 : 540} ${y}H${left ? 302 : 498}L${pin} ${209 + ((i % 3) - 1) * 28}`;
        return (
          <g key={id} {...interactive(id, props)}>
            <path d={path} fill="none" stroke="#0c403c" strokeWidth="11" />
            <path d={path} fill="none" stroke={selected ? "#ffbc79" : color} strokeWidth={selected ? 5 : 2.5} />
            <g transform={`translate(${x} ${y - 40})`}>
              <rect
                width={196}
                height="85"
                rx="9"
                fill={selected ? "#2a484c" : "#205f5c"}
                stroke={selected ? "#ffba79" : "#72aba1"}
                strokeWidth={selected ? 3 : 1}
              />
              <text x={98} y="21" textAnchor="middle" fill="white" fontSize={15} fontWeight={650}>
                {parts[id].name}
              </text>
              <g transform={`translate(${left ? 10 : 111} 32)`}>
                <rect width="75" height="41" rx="4" fill="#f4ebd5" />
                <rect x="5" y="4" width="65" height="16" rx="3" fill="#8c877c" />
                {[15, 37, 59].map((cx) => (
                  <circle key={cx} cx={cx} cy={12} r="4.5" fill="#f8d589" stroke="#6e6246" />
                ))}
                <text x="37" y="36" fontWeight="800" fontSize="15" textAnchor="middle" fill="#1d3543">
                  {parts[id].port}
                </text>
              </g>
              <g transform={`translate(${left ? 117 : 10} 30)`}>
                {row(5).map((k) => (
                  <rect key={k} x={6 + k * 13} width="5" height="48" rx="1" fill="#aac0bc" />
                ))}
                <rect width="69" y="6" height="36" rx="4" fill="#0d2636" />
                <text x="34" y="29" fontSize="12" textAnchor="middle" fontFamily="var(--technical)" fill="#c9e4ea">
                  {["DRV", "BLDC", "RELAY", "DRV", "ADC", "ADC"][i]}
                </text>
              </g>
              <circle cx={left ? 101 : 95} cy={52} r="6" fill={active ? color : "#103f3a"} stroke="#143b3c" />
            </g>
          </g>
        );
      })}
      <g transform="translate(400 209)">
        {row(4).map((i) => (
          <g key={i} transform={`rotate(${i * 90})`}>
            {row(11).map((j) => (
              <rect key={j} x={-37 + j * 7} y={-57} width="4" height="18" fill="#bdd1c7" />
            ))}
          </g>
        ))}
        <rect x="-45" y="-45" width="90" height="90" rx="5" fill="#102231" stroke="#4b7474" strokeWidth="3" />
        <circle cx="-34" cy="-34" r="3" fill="#6b9090" />
        <text textAnchor="middle" y="6" fill="#fdf7dc" fontWeight={700} fontSize="20">
          MCU
        </text>
      </g>
      {row(2).map((k) => (
        <g key={k} transform={`translate(343 ${k === 0 ? 72 : 311})`}>
          {row(3).map((i) => (
            <g key={i} transform={`translate(${i * 42} 0)`}>
              <rect width="30" height="38" rx="3" fill="#bbc8b5" />
              <rect y="6" width="30" height="26" rx="2" fill={k ? "#d89e50" : "#1b3243"} />
              <path d="M15 38v13" stroke="#98b6a4" strokeWidth={3} />
            </g>
          ))}
        </g>
      ))}
      <text x="400" y="379" textAnchor="middle" fill="#d1ebd8" fontSize="13">
        {parts[part].port ? parts[part].port + "   /   " + parts[part].driver : "Passive part   /   No electrical port"}
      </text>
    </svg>
  );
}

const coords: Record<Part, [number, number]> = {
  inlet: [111, 114],
  pump: [401, 332],
  heater: [666, 332],
  arms: [666, 114],
  filter: [401, 114],
  drain: [111, 332],
  level: [111, 224],
  temp: [666, 224],
};
export function Plumbing(props: Props) {
  const { frame: f, part } = props;
  return (
    <svg className="dw-map" viewBox="0 0 780 430" aria-label="Water paths and sensor readings">
      <defs>
        {["#859dae", "#1c99d0", "#149d8d", "#e28148"].map((c, i) => (
          <marker
            key={i}
            id={"dir" + i}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="3"
            markerHeight="3"
            orient="auto-start-reverse"
          >
            <path fill={c} d="M0 0L10 5 0 10Z" />
          </marker>
        ))}
      </defs>
      <text x="390" y="36" textAnchor="middle" fill="var(--ink-2)" letterSpacing="2" fontSize="14">
        WATER CIRCUIT / SENSOR TAPS
      </text>
      {(
        [
          ["M207 114H303", f.filling ? 1 : 0],
          ["M401 151V294", f.washing ? 2 : 0],
          ["M497 332H568", f.washing ? 2 : 0],
          ["M620 295V278H548V177H620V152", f.washing ? 2 : 0],
          ["M570 114H499", f.washing ? 2 : 0],
          ["M345 152V256Q345 332 209 332", f.draining ? 3 : 0],
        ] as const
      ).map(([d, i]) => (
        <g key={d}>
          <path
            d={d}
            stroke={["#859dae", "#1c99d0", "#149d8d", "#e28148"][i]}
            strokeWidth="7"
            markerEnd={`url(#dir${i})`}
            fill="none"
            strokeLinejoin="round"
          />
          {!!i && (
            <path
              d={d}
              stroke="white"
              opacity=".8"
              strokeWidth="3"
              strokeDasharray="5 17"
              strokeDashoffset={-f.t * 52}
              fill="none"
            />
          )}
        </g>
      ))}
      <path d="M207 225L312 152M664 262V292" stroke="var(--ink-2)" strokeDasharray="4 5" strokeWidth="2" />
      {ids.map((id) => (
        <g key={id} {...interactive(id, props)} transform={`translate(${coords[id].join(" ")})`} textAnchor="middle">
          <rect
            x="-94"
            y="-36"
            width="188"
            height="72"
            rx="13"
            strokeWidth={part === id ? 3 : 1.5}
            stroke={id === part ? "#f29663" : "var(--line-2)"}
            fill={f.active[id] ? "#1e4056" : "var(--card)"}
          />
          <text fontSize="17" fontWeight="700" y="-4" fill={f.active[id] ? "white" : "var(--ink)"}>
            {parts[id].name}
          </text>
          <text fontSize="15" fontFamily="var(--technical)" y="20" fill={f.active[id] ? "#8ce9d5" : "var(--ink-2)"}>
            {f.readings[id]}
          </text>
        </g>
      ))}
      <text x="390" y="408" textAnchor="middle" fontSize="15" fill="var(--ink-2)">
        Fresh supply → sump · Sump → spray loop or drain
      </text>
    </svg>
  );
}
